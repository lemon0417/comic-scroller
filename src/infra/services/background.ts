import type {
  BackgroundCheckResponse,
  BackgroundSummary,
} from "@domain/developerTools";
import type {
  BackgroundRefreshCandidate,
  SeriesCheckFailureKind,
} from "@domain/library";
import { buildSeriesKey, validateChapterGroups } from "@domain/library";
import {
  EXTENSION_RELEASE_CHECK_INTERVAL_MINUTES,
  reconcileStoredExtensionReleaseState,
  refreshStoredExtensionReleaseState,
} from "@infra/services/extensionRelease";
import {
  applyBackgroundSeriesRefresh,
  getUpdateCount,
  listBackgroundRefreshCandidates,
  markSubscriptionCheckedByKey,
  moveSeries,
  resetLibrary,
  setLibraryVersion,
  withBatchedLibrarySignals,
} from "@infra/services/library/background";
import {
  SeriesMovedError,
  SeriesUnavailableError,
  SiteRequestError,
} from "@sites/errors";
import {
  buildReaderPageSearch,
  matchReaderRoute,
  READER_PAGE_PATH,
} from "@sites/readerRoute";
import { getSiteChapterFetcher } from "@sites/registry";
import type { SiteChapterFetcher, SiteChapterSnapshot } from "@sites/types";
import { devLog } from "@utils/devLog";
import { firstValueFrom, timeout, TimeoutError } from "rxjs";

const UPDATE_NOTIFICATION_ID = "Comics Scroller Update";
const BACKGROUND_UPDATE_BATCH_SIZE = 20;
const BACKGROUND_UPDATE_CONCURRENCY = 4;
const BACKGROUND_UPDATE_SITE_CONCURRENCY = 2;
const BACKGROUND_FETCH_TIMEOUT_MS = 15000;
// Chrome stops a service worker after 30 seconds without extension API calls.
const KEEP_ALIVE_INTERVAL_MS = 20_000;
const RELEASE_AVAILABLE_NOTIFICATION_TITLE = "Comic Scroller 有新版本";
export const LIBRARY_REFRESH_ALARM_NAME = "comcisScroller";
export const EXTENSION_RELEASE_ALARM_NAME = "comicScrollerReleaseCheck";

type BackgroundAlarmDeps = {
  createAlarm: (
    name: string,
    alarmInfo: { when: number; periodInMinutes: number },
  ) => Promise<void> | void;
  getAlarm: (name: string) => Promise<chrome.alarms.Alarm | undefined>;
};

type BackgroundServiceDeps = {
  applyBackgroundSeriesRefresh: typeof applyBackgroundSeriesRefresh;
  clearNotification: (id: string) => void;
  createNotification: (
    id: string,
    options: chrome.notifications.NotificationOptions,
  ) => void;
  getFetchChapters: (site: string) => SiteChapterFetcher | undefined;
  getManifestVersion: () => string;
  getRuntimeUrl: (path: string) => string;
  getUpdateCount: typeof getUpdateCount;
  isOnline: () => boolean;
  keepAlive: () => void;
  listBackgroundRefreshCandidates: typeof listBackgroundRefreshCandidates;
  markSubscriptionCheckedByKey: typeof markSubscriptionCheckedByKey;
  moveSeries: typeof moveSeries;
  openTab: (options: { url: string }) => void;
  reconcileExtensionReleaseState: typeof reconcileStoredExtensionReleaseState;
  refreshExtensionReleaseState: typeof refreshStoredExtensionReleaseState;
  resetLibrary: typeof resetLibrary;
  setBadge: (count: number) => void;
  setLibraryVersion: typeof setLibraryVersion;
  withBatchedLibrarySignals: typeof withBatchedLibrarySignals;
};

type BackgroundUpdateOptions = {
  batchSize?: number;
  concurrency?: number;
  timeoutMs?: number;
  now?: () => number;
  /** Also check series that are not due yet. */
  force?: boolean;
};

type BackgroundReleaseSummary = {
  updateAvailable: boolean;
  latestVersion: string;
  notified: boolean;
};

let backgroundUpdateInFlight: Promise<BackgroundSummary> | null = null;

function getDefaultAlarmDeps(): BackgroundAlarmDeps {
  return {
    createAlarm: (name, alarmInfo) => chrome.alarms.create(name, alarmInfo),
    getAlarm: (name) => chrome.alarms.get(name),
  };
}

export async function ensureBackgroundAlarms(
  deps: BackgroundAlarmDeps = getDefaultAlarmDeps(),
  now: () => number = () => Date.now(),
) {
  const alarmConfigs = [
    {
      name: LIBRARY_REFRESH_ALARM_NAME,
      periodInMinutes: 10,
    },
    {
      name: EXTENSION_RELEASE_ALARM_NAME,
      periodInMinutes: EXTENSION_RELEASE_CHECK_INTERVAL_MINUTES,
    },
  ];

  await Promise.all(
    alarmConfigs.map(async ({ name, periodInMinutes }) => {
      const existingAlarm = await deps.getAlarm(name);
      if (existingAlarm?.periodInMinutes === periodInMinutes) return;
      // Recreate alarms whose period changed between versions, keeping the
      // pending run unless it is later than the new period allows.
      await deps.createAlarm(name, {
        when: existingAlarm
          ? Math.min(
              existingAlarm.scheduledTime,
              now() + periodInMinutes * 60_000,
            )
          : now(),
        periodInMinutes,
      });
    }),
  );
}

function getDefaultDeps(): BackgroundServiceDeps {
  return {
    applyBackgroundSeriesRefresh,
    clearNotification: (id) => chrome.notifications.clear(id),
    createNotification: (id, options) =>
      chrome.notifications.create(id, options),
    getFetchChapters: getSiteChapterFetcher,
    getManifestVersion: () => chrome.runtime.getManifest().version,
    getRuntimeUrl: (path) => chrome.runtime.getURL(path),
    getUpdateCount,
    isOnline: () => navigator.onLine,
    keepAlive: () => void chrome.runtime.getPlatformInfo(),
    listBackgroundRefreshCandidates,
    markSubscriptionCheckedByKey,
    moveSeries,
    openTab: (options) => chrome.tabs.create(options),
    reconcileExtensionReleaseState: reconcileStoredExtensionReleaseState,
    refreshExtensionReleaseState: refreshStoredExtensionReleaseState,
    resetLibrary,
    setBadge: setExtensionBadge,
    setLibraryVersion,
    withBatchedLibrarySignals,
  };
}

function fetchLatestChapterSnapshot(
  site: string,
  url: string,
  getFetchChapters: BackgroundServiceDeps["getFetchChapters"],
  timeoutMs: number,
): Promise<SiteChapterSnapshot> {
  const fetchChapters = getFetchChapters(site);
  if (!fetchChapters) {
    return Promise.reject(new Error(`No chapter adapter for site ${site}.`));
  }

  return firstValueFrom(fetchChapters(url).pipe(timeout({ first: timeoutMs })));
}

function validateBackgroundChapterSnapshot(snapshot: SiteChapterSnapshot) {
  if (
    !Array.isArray(snapshot.chapterList) ||
    snapshot.chapterList.length === 0
  ) {
    throw new Error("Background metadata did not include any chapters.");
  }

  const seenChapterIDs = new Set<string>();
  for (const chapterID of snapshot.chapterList) {
    if (
      typeof chapterID !== "string" ||
      !chapterID.trim() ||
      chapterID !== chapterID.trim() ||
      seenChapterIDs.has(chapterID)
    ) {
      throw new Error("Background metadata included an invalid chapter ID.");
    }
    seenChapterIDs.add(chapterID);

    const chapter = snapshot.chapters?.[chapterID];
    if (!chapter || typeof chapter.href !== "string" || !chapter.href.trim()) {
      throw new Error(
        `Background metadata did not include a usable chapter for ${chapterID}.`,
      );
    }
  }

  if (snapshot.chapterGroups !== undefined) {
    validateChapterGroups(snapshot.chapterList, snapshot.chapterGroups);
  }
  return snapshot;
}

/**
 * Runs the oldest candidates first, with a total limit and a lower one for each
 * site. A busy site does not hold back the candidates of other sites.
 */
async function runBySite<T extends { site: string }, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const waiting = [...items];
  const running = new Map<Promise<void>, string>();
  const results: R[] = [];
  const hasRoom = ({ site }: T) =>
    Array.from(running.values()).filter((value) => value === site).length <
    BACKGROUND_UPDATE_SITE_CONCURRENCY;

  while (waiting.length > 0 || running.size > 0) {
    const index = running.size < concurrency ? waiting.findIndex(hasRoom) : -1;
    if (index < 0) {
      await Promise.race(running.keys());
      continue;
    }
    const [item] = waiting.splice(index, 1);
    const task = worker(item).then((result) => {
      results.push(result);
      running.delete(task);
    });
    running.set(task, item.site);
  }

  return results;
}

function classifyCheckFailure(error: unknown): SeriesCheckFailureKind {
  if (error instanceof SeriesUnavailableError) return "unavailable";
  if (error instanceof SeriesMovedError) return "moved";
  if (error instanceof TimeoutError) return "network";
  if (!(error instanceof SiteRequestError)) return "unreadable";
  switch (error.status) {
    case 404:
    case 410:
      return "unavailable";
    case 401:
    case 403:
    case 429:
      return "blocked";
    default:
      return "network";
  }
}

async function checkSubscribedSeries(
  candidate: BackgroundRefreshCandidate,
  deps: BackgroundServiceDeps,
  options: Required<BackgroundUpdateOptions>,
) {
  let shouldCountChecked = false;
  let outcome: "success" | SeriesCheckFailureKind | undefined;
  const { site, url } = candidate;
  let { seriesKey, comicsID } = candidate;

  try {
    if (!site || !comicsID || !url) {
      return { checked: 0, updated: 0, errors: 0 };
    }

    shouldCountChecked = true;

    const fetchSnapshot = async (seriesURL: string) =>
      validateBackgroundChapterSnapshot(
        await fetchLatestChapterSnapshot(
          site,
          seriesURL,
          deps.getFetchChapters,
          options.timeoutMs,
        ),
      );
    let snapshot: SiteChapterSnapshot;
    let moved: SeriesMovedError | undefined;
    try {
      snapshot = await fetchSnapshot(url).catch((error: unknown) => {
        if (!(error instanceof SeriesMovedError)) throw error;
        moved = error;
        return fetchSnapshot(error.url);
      });
    } catch (error) {
      outcome = classifyCheckFailure(error);
      throw error;
    }
    if (moved) {
      if (!(await deps.moveSeries(seriesKey, moved, snapshot.chapterList))) {
        outcome = "moved";
        throw moved;
      }
      comicsID = moved.comicsID;
      seriesKey = buildSeriesKey(site, comicsID);
    }
    const { addedCount, updatesCount } =
      await deps.applyBackgroundSeriesRefresh(site, comicsID, snapshot);
    outcome = "success";
    // Do not hold new reminders back until the slowest site has answered.
    if (addedCount > 0) deps.setBadge(updatesCount);

    return {
      checked: 1,
      updated: addedCount > 0 ? 1 : 0,
      errors: 0,
    };
  } catch (error) {
    devLog("background:check-failed", { seriesKey, outcome, error });
    return { checked: shouldCountChecked ? 1 : 0, updated: 0, errors: 1 };
  } finally {
    try {
      await deps.markSubscriptionCheckedByKey(
        seriesKey,
        options.now(),
        outcome,
      );
    } catch {
      // Scheduling metadata must not break the whole background refresh batch.
    }
  }
}

function setExtensionBadge(count: number) {
  chrome.action.setBadgeText({ text: `${count > 0 ? count : ""}` });
}

async function executeBackgroundUpdateSummary(
  deps: BackgroundServiceDeps = getDefaultDeps(),
  options: BackgroundUpdateOptions = {},
): Promise<BackgroundSummary> {
  const normalizedOptions = {
    batchSize: Math.max(
      1,
      Math.floor(options.batchSize || BACKGROUND_UPDATE_BATCH_SIZE),
    ),
    concurrency: Math.max(
      1,
      Math.floor(options.concurrency || BACKGROUND_UPDATE_CONCURRENCY),
    ),
    timeoutMs: Math.max(
      1,
      Math.floor(options.timeoutMs || BACKGROUND_FETCH_TIMEOUT_MS),
    ),
    now: options.now || (() => Date.now()),
    force: options.force === true,
  };

  const [candidates, beforeCount] = await Promise.all([
    // Offline, every site would look broken.
    deps.isOnline()
      ? deps.listBackgroundRefreshCandidates(
          normalizedOptions.batchSize,
          normalizedOptions.force ? undefined : normalizedOptions.now(),
        )
      : [],
    deps.getUpdateCount(),
  ]);
  const results = await deps.withBatchedLibrarySignals(() =>
    runBySite(candidates, normalizedOptions.concurrency, (candidate) =>
      checkSubscribedSeries(candidate, deps, normalizedOptions),
    ),
  );

  const checked = results.reduce((sum, result) => sum + result.checked, 0);
  const updated = results.reduce((sum, result) => sum + result.updated, 0);
  const errors = results.reduce((sum, result) => sum + result.errors, 0);

  const afterCount = await deps.getUpdateCount();
  deps.setBadge(afterCount);

  return {
    checked,
    updated,
    errors,
    diff: {
      before: beforeCount,
      after: afterCount,
      added: Math.max(0, afterCount - beforeCount),
    },
  };
}

export function runBackgroundUpdateSummary(
  deps: BackgroundServiceDeps = getDefaultDeps(),
  options: BackgroundUpdateOptions = {},
): Promise<BackgroundSummary> {
  if (backgroundUpdateInFlight) {
    return backgroundUpdateInFlight;
  }

  const keepAliveTimer = setInterval(deps.keepAlive, KEEP_ALIVE_INTERVAL_MS);
  const trackedPromise = executeBackgroundUpdateSummary(deps, options).finally(
    () => {
      clearInterval(keepAliveTimer);
      if (backgroundUpdateInFlight === trackedPromise) {
        backgroundUpdateInFlight = null;
      }
    },
  );
  backgroundUpdateInFlight = trackedPromise;
  return trackedPromise;
}

export async function handleExtensionInstalled(
  details: { reason?: string },
  deps: BackgroundServiceDeps = getDefaultDeps(),
) {
  if (details.reason === "update") {
    const version = deps.getManifestVersion();
    await deps.setLibraryVersion(version);
    await deps.reconcileExtensionReleaseState(version);
    deps.createNotification(UPDATE_NOTIFICATION_ID, {
      type: "basic",
      iconUrl: deps.getRuntimeUrl("imgs/comics-128.png"),
      title: UPDATE_NOTIFICATION_ID,
      message: `Comic Scroller 版本 ${version} 更新`,
    });
    return;
  }

  if (details.reason === "install") {
    await deps.resetLibrary();
  }
}

export async function runBackgroundReleaseCheck(
  deps: BackgroundServiceDeps = getDefaultDeps(),
  options: Pick<BackgroundUpdateOptions, "now"> = {},
): Promise<BackgroundReleaseSummary> {
  try {
    const result = await deps.refreshExtensionReleaseState({
      currentVersion: deps.getManifestVersion(),
      ...(options.now ? { now: options.now } : {}),
    });

    if (result.shouldNotify && result.notice) {
      deps.createNotification(result.notice.releaseUrl, {
        type: "basic",
        iconUrl: deps.getRuntimeUrl("imgs/comics-128.png"),
        title: RELEASE_AVAILABLE_NOTIFICATION_TITLE,
        message: `已發布 ${result.notice.latestVersion} 版，請手動更新。`,
      });
    }

    return {
      updateAvailable: Boolean(result.notice),
      latestVersion: result.latest?.version || "",
      notified: result.shouldNotify,
    };
  } catch {
    return {
      updateAvailable: false,
      latestVersion: "",
      notified: false,
    };
  }
}

export function handleNotificationClick(
  id: string,
  deps: Pick<
    BackgroundServiceDeps,
    "openTab" | "clearNotification"
  > = getDefaultDeps(),
) {
  if (id !== UPDATE_NOTIFICATION_ID) {
    deps.openTab({ url: id });
  }
  deps.clearNotification(id);
}

export function handlePingBackgroundMessage(
  message: { msg?: string } | null | undefined,
  sendResponse: (value: BackgroundCheckResponse) => void,
  options: {
    isDev: boolean;
    now?: () => number;
    runBackgroundUpdateSummary?: typeof runBackgroundUpdateSummary;
  },
) {
  if (!message || message.msg !== "PING_BACKGROUND") {
    return false;
  }

  if (!options.isDev) {
    sendResponse({ ok: false, reason: "disabled" });
    return false;
  }

  const now = options.now || (() => Date.now());
  const runSummary =
    options.runBackgroundUpdateSummary || runBackgroundUpdateSummary;
  runSummary(undefined, { force: true })
    .then((summary) => {
      sendResponse({ ok: true, at: now(), summary });
    })
    .catch(() => {
      sendResponse({ ok: false, reason: "update-check-failed" });
    });
  return true;
}

export function resolveReaderRedirect(
  url: string,
  getRuntimeUrl = (path: string) => chrome.runtime.getURL(path),
) {
  const route = matchReaderRoute(url);
  if (!route) return "";
  return `${getRuntimeUrl(READER_PAGE_PATH)}?${buildReaderPageSearch(route)}`;
}

/**
 * Sends chapter tabs that opened before the navigation listener was ready to
 * the reader. Unloaded tabs are skipped: they navigate when they are activated.
 */
export async function redirectOpenChapterTabs(
  query: Parameters<typeof chrome.tabs.query>[0] = {},
) {
  const tabs = await chrome.tabs.query(query);
  await Promise.allSettled(
    tabs.map(async (tab) => {
      if (tab.id === undefined || tab.status === "unloaded") return;
      const url = resolveReaderRedirect(tab.pendingUrl || tab.url || "");
      if (url) await chrome.tabs.update(tab.id, { url });
    }),
  );
}
