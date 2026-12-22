import type { SiteKey } from "@domain/library";
import { EXTENSION_RELEASE_CHECK_INTERVAL_MINUTES } from "@infra/services/extensionRelease";
import {
  SeriesMovedError,
  SeriesUnavailableError,
  SiteRequestError,
} from "@sites/errors";
import { devLog } from "@utils/devLog";
import { defer, NEVER, of, throwError } from "rxjs";

import {
  ensureBackgroundAlarms,
  EXTENSION_RELEASE_ALARM_NAME,
  handleExtensionInstalled,
  handleNotificationClick,
  handlePingBackgroundMessage,
  LIBRARY_REFRESH_ALARM_NAME,
  resolveReaderRedirect,
  runBackgroundReleaseCheck,
  runBackgroundUpdateSummary,
} from "./background";

jest.mock("@utils/devLog", () => ({ devLog: jest.fn() }));

const UPDATE_NOTIFICATION_ID = "Comics Scroller Update";

function createRefreshCandidate(seriesKey: string, url: string) {
  const [site, ...comicsIDParts] = seriesKey.split(":");
  return {
    seriesKey,
    site: site as SiteKey,
    comicsID: comicsIDParts.join(":"),
    url,
  };
}

type TestBackgroundDeps = NonNullable<
  Parameters<typeof runBackgroundUpdateSummary>[0]
>;

function createBackgroundDeps(
  overrides: Partial<TestBackgroundDeps> = {},
): TestBackgroundDeps {
  return {
    applyBackgroundSeriesRefresh: jest
      .fn()
      .mockResolvedValue({ updatesCount: 0, addedCount: 0 }),
    clearNotification: jest.fn(),
    createNotification: jest.fn(),
    getFetchChapters: jest.fn(),
    getManifestVersion: jest.fn(() => "4.0.99"),
    getRuntimeUrl: jest.fn((path: string) => `chrome-extension:///${path}`),
    getUpdateCount: jest.fn().mockResolvedValue(0),
    isOnline: () => true,
    keepAlive: jest.fn(),
    listBackgroundRefreshCandidates: jest.fn().mockResolvedValue([]),
    markSubscriptionCheckedByKey: jest.fn(),
    moveSeries: jest.fn(),
    openTab: jest.fn(),
    reconcileExtensionReleaseState: jest.fn(),
    refreshExtensionReleaseState: jest.fn(),
    resetLibrary: jest.fn(),
    setBadge: jest.fn(),
    setLibraryVersion: jest.fn(),
    withBatchedLibrarySignals: async (run) => run(),
    ...overrides,
  };
}

describe("background service", () => {
  function groupedSnapshot(groups: Array<[string, string[]]>) {
    const chapterList = groups.flatMap(([, ids]) => ids);
    return {
      chapterList,
      chapters: Object.fromEntries(
        chapterList.map((id) => [
          id,
          {
            title: id,
            href: `https://www.manhuagui.com/comic/49169/${id}.html`,
          },
        ]),
      ),
      chapterGroups: groups.map(([id, ids]) => ({ id, chapterList: ids })),
    };
  }

  it.each([
    [
      { id: "a", chapterList: ["v1"] },
      { id: "a", chapterList: ["c1"] },
    ],
    [
      { id: "a", chapterList: ["v1", "c1"] },
      { id: "b", chapterList: ["c1"] },
    ],
    [{ id: "a", chapterList: ["v1"] }],
    [{ id: "a", chapterList: ["c1", "v1"] }],
    [{ id: "a", chapterList: [] }],
  ])(
    "rejects inconsistent chapter groups before persisting them (%#)",
    async (...groups) => {
      const snapshot = {
        ...groupedSnapshot([
          ["a", ["v1"]],
          ["b", ["c1"]],
        ]),
        chapterGroups: groups,
      };
      const applyBackgroundSeriesRefresh = jest.fn();
      const summary = await runBackgroundUpdateSummary(
        createBackgroundDeps({
          applyBackgroundSeriesRefresh,
          listBackgroundRefreshCandidates: jest
            .fn()
            .mockResolvedValue([
              createRefreshCandidate(
                "manhuagui:49169",
                "https://www.manhuagui.com/comic/49169/",
              ),
            ]),
          getFetchChapters: jest.fn(() => () => of(snapshot)),
        }),
      );
      expect(summary.errors).toBe(1);
      expect(applyBackgroundSeriesRefresh).not.toHaveBeenCalled();
    },
  );

  it("redirects only supported Manhuagui chapter URLs and respects the native bypass", () => {
    const getURL = (path: string) => `chrome-extension://test/${path}`;
    const redirect = resolveReaderRedirect(
      "https://www.manhuagui.com/comic/49169/910633.html#p=2",
      getURL,
    );
    const params = new URL(redirect).searchParams;
    expect(params.get("site")).toBe("manhuagui");
    expect(params.get("chapter")).toBe("comic/49169/910633.html");
    for (const url of [
      "https://www.manhuagui.com/comic/49169/",
      "https://www.manhuagui.com/comic/49169/910633.html?cs_open_native=1",
      "https://www.manhuagui.com.evil.test/comic/49169/910633.html",
      "http://www.manhuagui.com/comic/49169/910633.html",
    ])
      expect(resolveReaderRedirect(url, getURL)).toBe("");
  });

  const ALARM_PERIODS: Record<string, number> = {
    [LIBRARY_REFRESH_ALARM_NAME]: 10,
    [EXTENSION_RELEASE_ALARM_NAME]: EXTENSION_RELEASE_CHECK_INTERVAL_MINUTES,
  };

  it("preserves existing background alarm schedules", async () => {
    const createAlarm = jest.fn();
    const getAlarm = jest.fn(
      async (name: string) =>
        ({
          name,
          scheduledTime: 999,
          periodInMinutes: ALARM_PERIODS[name],
        }) as chrome.alarms.Alarm,
    );

    await ensureBackgroundAlarms({ createAlarm, getAlarm }, () => 123);

    expect(getAlarm).toHaveBeenCalledWith(LIBRARY_REFRESH_ALARM_NAME);
    expect(getAlarm).toHaveBeenCalledWith(EXTENSION_RELEASE_ALARM_NAME);
    expect(createAlarm).not.toHaveBeenCalled();
  });

  it("recreates an alarm whose period changed while keeping its pending run", async () => {
    const createAlarm = jest.fn();
    const getAlarm = jest.fn(
      async (name: string) =>
        ({
          name,
          scheduledTime: 5_000,
          periodInMinutes:
            name === LIBRARY_REFRESH_ALARM_NAME ? 30 : ALARM_PERIODS[name],
        }) as chrome.alarms.Alarm,
    );

    await ensureBackgroundAlarms({ createAlarm, getAlarm }, () => 1_000);

    expect(createAlarm).toHaveBeenCalledTimes(1);
    expect(createAlarm).toHaveBeenCalledWith(LIBRARY_REFRESH_ALARM_NAME, {
      when: 5_000,
      periodInMinutes: 10,
    });
  });

  it("pulls a pending run forward when the new period is shorter", async () => {
    const createAlarm = jest.fn();
    const getAlarm = jest.fn(
      async (name: string) =>
        ({
          name,
          scheduledTime: 10_000_000,
          periodInMinutes:
            name === LIBRARY_REFRESH_ALARM_NAME ? 600 : ALARM_PERIODS[name],
        }) as chrome.alarms.Alarm,
    );

    await ensureBackgroundAlarms({ createAlarm, getAlarm }, () => 1_000);

    expect(createAlarm).toHaveBeenCalledWith(LIBRARY_REFRESH_ALARM_NAME, {
      when: 1_000 + 10 * 60_000,
      periodInMinutes: 10,
    });
  });

  it("creates only missing background alarms", async () => {
    const createAlarm = jest.fn();
    const getAlarm = jest.fn(async (name: string) =>
      name === EXTENSION_RELEASE_ALARM_NAME
        ? ({
            name,
            scheduledTime: 999,
            periodInMinutes: ALARM_PERIODS[name],
          } as chrome.alarms.Alarm)
        : undefined,
    );

    await ensureBackgroundAlarms({ createAlarm, getAlarm }, () => 123);

    expect(createAlarm).toHaveBeenCalledTimes(1);
    expect(createAlarm).toHaveBeenCalledWith(LIBRARY_REFRESH_ALARM_NAME, {
      when: 123,
      periodInMinutes: 10,
    });
  });

  it("shares an active background update across concurrent callers", async () => {
    let resolveCandidates: (
      candidates: ReturnType<typeof createRefreshCandidate>[],
    ) => void = () => undefined;
    const candidatesPromise = new Promise<
      ReturnType<typeof createRefreshCandidate>[]
    >((resolve) => {
      resolveCandidates = resolve;
    });
    const listBackgroundRefreshCandidates = jest.fn(() => candidatesPromise);
    const deps = createBackgroundDeps({
      listBackgroundRefreshCandidates,
    });

    const firstRun = runBackgroundUpdateSummary(deps);
    const overlappingRun = runBackgroundUpdateSummary(deps);

    expect(overlappingRun).toBe(firstRun);
    expect(listBackgroundRefreshCandidates).toHaveBeenCalledTimes(1);

    resolveCandidates([]);
    await expect(Promise.all([firstRun, overlappingRun])).resolves.toEqual([
      {
        checked: 0,
        updated: 0,
        errors: 0,
        diff: { before: 0, after: 0, added: 0 },
      },
      {
        checked: 0,
        updated: 0,
        errors: 0,
        diff: { before: 0, after: 0, added: 0 },
      },
    ]);
  });

  it("allows a background update retry after the active run fails", async () => {
    const listBackgroundRefreshCandidates = jest
      .fn()
      .mockRejectedValueOnce(new Error("temporary failure"))
      .mockResolvedValueOnce([]);
    const deps = createBackgroundDeps({
      listBackgroundRefreshCandidates,
    });

    await expect(runBackgroundUpdateSummary(deps)).rejects.toThrow(
      "temporary failure",
    );
    await expect(runBackgroundUpdateSummary(deps)).resolves.toEqual({
      checked: 0,
      updated: 0,
      errors: 0,
      diff: { before: 0, after: 0, added: 0 },
    });
    expect(listBackgroundRefreshCandidates).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["an empty chapter list", { chapterList: [], chapters: {} }],
    [
      "duplicate chapter IDs",
      {
        chapterList: ["m1", "m1"],
        chapters: {
          m1: { title: "Ch 1", href: "https://www.dm5.com/m1/" },
        },
      },
    ],
    ["a missing chapter record", { chapterList: ["m1"], chapters: {} }],
    [
      "a chapter without an href",
      {
        chapterList: ["m1"],
        chapters: { m1: { title: "Ch 1", href: "" } },
      },
    ],
  ])("reports %s as invalid background metadata", async (_label, meta) => {
    const applyBackgroundSeriesRefresh = jest.fn();
    const markSubscriptionCheckedByKey = jest.fn();
    const summary = await runBackgroundUpdateSummary(
      createBackgroundDeps({
        applyBackgroundSeriesRefresh,
        getFetchChapters: jest.fn(() => () => of(meta as any)),
        listBackgroundRefreshCandidates: jest
          .fn()
          .mockResolvedValue([
            createRefreshCandidate("dm5:m123", "https://www.dm5.com/m123/"),
          ]),
        markSubscriptionCheckedByKey,
      }),
      { now: () => 456 },
    );

    expect(summary).toEqual({
      checked: 1,
      updated: 0,
      errors: 1,
      diff: { before: 0, after: 0, added: 0 },
    });
    expect(applyBackgroundSeriesRefresh).not.toHaveBeenCalled();
    expect(markSubscriptionCheckedByKey).toHaveBeenCalledWith(
      "dm5:m123",
      456,
      "unreadable",
    );
  });

  it("summarizes background updates and refreshes badge", async () => {
    const setBadge = jest.fn();
    const withBatchedLibrarySignals = jest.fn(async (run) => run());
    const markSubscriptionCheckedByKey = jest.fn().mockResolvedValue(undefined);
    const applyBackgroundSeriesRefresh = jest.fn().mockResolvedValue({
      updatesCount: 3,
      addedCount: 2,
    });
    const fetchChapters = jest.fn(() =>
      of({
        chapterList: ["m2", "m1"],
        chapters: {
          m1: { title: "Ch 1", href: "https://www.dm5.com/m123//1" },
          m2: { title: "Ch 2", href: "https://www.dm5.com/m123//2" },
        },
      }),
    );

    const summary = await runBackgroundUpdateSummary(
      createBackgroundDeps({
        applyBackgroundSeriesRefresh,
        getFetchChapters: jest.fn(() => fetchChapters),
        getUpdateCount: jest
          .fn()
          .mockResolvedValueOnce(1)
          .mockResolvedValueOnce(3),
        listBackgroundRefreshCandidates: jest
          .fn()
          .mockResolvedValue([
            createRefreshCandidate("dm5:m123", "https://www.dm5.com/m123/"),
          ]),
        markSubscriptionCheckedByKey,
        setBadge,
        withBatchedLibrarySignals,
      }),
      {
        batchSize: 12,
        concurrency: 2,
        timeoutMs: 3000,
        now: () => 12345,
      },
    );

    // `updated` counts series with new reminders, not chapters.
    expect(summary).toEqual({
      checked: 1,
      updated: 1,
      errors: 0,
      diff: {
        before: 1,
        after: 3,
        added: 2,
      },
    });
    expect(applyBackgroundSeriesRefresh).toHaveBeenCalledWith("dm5", "m123", {
      chapterList: ["m2", "m1"],
      chapters: expect.any(Object),
    });
    expect(setBadge).toHaveBeenCalledWith(3);
    expect(withBatchedLibrarySignals).toHaveBeenCalledTimes(1);
    expect(fetchChapters).toHaveBeenCalledWith("https://www.dm5.com/m123/");
    expect(markSubscriptionCheckedByKey).toHaveBeenCalledWith(
      "dm5:m123",
      12345,
      "success",
    );
  });

  it("does not count a checked series as updated when no reminder was added", async () => {
    const summary = await runBackgroundUpdateSummary(
      createBackgroundDeps({
        getFetchChapters: jest.fn(
          () => () =>
            of({
              chapterList: ["m2", "m1"],
              chapters: {
                m1: { title: "Ch 1", href: "https://www.dm5.com/m1/" },
                m2: { title: "Ch 2", href: "https://www.dm5.com/m2/" },
              },
            }),
        ),
        listBackgroundRefreshCandidates: jest
          .fn()
          .mockResolvedValue([
            createRefreshCandidate("dm5:m123", "https://www.dm5.com/m123/"),
          ]),
      }),
    );

    expect(summary).toMatchObject({ checked: 1, updated: 0, errors: 0 });
  });

  it("times out a stalled subscription fetch and keeps processing the batch", async () => {
    const markSubscriptionCheckedByKey = jest.fn().mockResolvedValue(undefined);
    const fetchChapters = jest.fn((url: string) =>
      url.includes("m-stuck")
        ? NEVER
        : of({
            chapterList: ["m2", "m1"],
            chapters: {
              m1: { title: "Ch 1", href: "https://www.dm5.com/m-ok/1" },
              m2: { title: "Ch 2", href: "https://www.dm5.com/m-ok/2" },
            },
          }),
    );
    const applyBackgroundSeriesRefresh = jest.fn().mockResolvedValue({
      updatesCount: 1,
      addedCount: 1,
    });

    const summary = await runBackgroundUpdateSummary(
      createBackgroundDeps({
        applyBackgroundSeriesRefresh,
        getFetchChapters: jest.fn(() => fetchChapters),
        getUpdateCount: jest
          .fn()
          .mockResolvedValueOnce(0)
          .mockResolvedValueOnce(1),
        listBackgroundRefreshCandidates: jest
          .fn()
          .mockResolvedValue([
            createRefreshCandidate(
              "dm5:m-stuck",
              "https://www.dm5.com/m-stuck/",
            ),
            createRefreshCandidate("dm5:m-ok", "https://www.dm5.com/m-ok/"),
          ]),
        markSubscriptionCheckedByKey,
      }),
      {
        batchSize: 10,
        concurrency: 2,
        timeoutMs: 1,
        now: () => 999,
      },
    );

    expect(summary).toEqual({
      checked: 2,
      updated: 1,
      errors: 1,
      diff: {
        before: 0,
        after: 1,
        added: 1,
      },
    });
    expect(applyBackgroundSeriesRefresh).toHaveBeenCalledWith(
      "dm5",
      "m-ok",
      expect.objectContaining({ chapterList: ["m2", "m1"] }),
    );
    expect(markSubscriptionCheckedByKey).toHaveBeenCalledWith(
      "dm5:m-stuck",
      999,
      "network",
    );
    expect(markSubscriptionCheckedByKey).toHaveBeenCalledWith(
      "dm5:m-ok",
      999,
      "success",
    );
  });

  it.each([
    [new SeriesUnavailableError("gone"), "unavailable"],
    [new SiteRequestError("404", 404), "unavailable"],
    [new SiteRequestError("403", 403), "blocked"],
    [new SiteRequestError("503", 503), "network"],
    [new SiteRequestError("Failed to fetch"), "network"],
    [new TypeError("bad parser"), "unreadable"],
  ])("records %s as %s", async (error, outcome) => {
    const deps = createBackgroundDeps({
      getFetchChapters: () => () => throwError(() => error),
      listBackgroundRefreshCandidates: jest
        .fn()
        .mockResolvedValue([
          createRefreshCandidate("dm5:m1", "https://www.dm5.com/m1/"),
        ]),
    });
    await runBackgroundUpdateSummary(deps, { now: () => 7 });
    expect(deps.markSubscriptionCheckedByKey).toHaveBeenCalledWith(
      "dm5:m1",
      7,
      outcome,
    );
    expect(devLog).toHaveBeenLastCalledWith("background:check-failed", {
      seriesKey: "dm5:m1",
      outcome,
      error,
    });
  });

  it("limits each site without holding back the others", async () => {
    const started: string[] = [];
    const active: Record<string, number> = {};
    const peak: Record<string, number> = {};
    const deps = createBackgroundDeps({
      getFetchChapters: (site) => () =>
        defer(async () => {
          started.push(site);
          for (const key of [site, "total"]) {
            active[key] = (active[key] || 0) + 1;
            peak[key] = Math.max(peak[key] || 0, active[key]);
          }
          await new Promise((resolve) => setTimeout(resolve, 5));
          active[site] -= 1;
          active.total -= 1;
          return {
            chapterList: ["1"],
            chapters: { 1: { title: "1", href: "https://example.com/1" } },
          };
        }),
      listBackgroundRefreshCandidates: jest
        .fn()
        .mockResolvedValue(
          [
            "dm5:1",
            "dm5:2",
            "dm5:3",
            "dm5:4",
            "dm5:5",
            "8comic:1",
            "8comic:2",
            "8comic:3",
            "mycomic:1",
          ].map((key) => createRefreshCandidate(key, "https://example.com/")),
        ),
    });

    await expect(runBackgroundUpdateSummary(deps)).resolves.toMatchObject({
      checked: 9,
      errors: 0,
    });
    expect(peak).toEqual({ dm5: 2, "8comic": 2, mycomic: 1, total: 4 });
    expect(started.slice(0, 4)).toEqual(["dm5", "dm5", "8comic", "8comic"]);
  });

  it.each([
    [true, "dm5:manhua-new", "success", 0],
    [false, "dm5:manhua-old", "moved", 1],
  ])(
    "follows a renamed series (same series: %s)",
    async (isSameSeries, checkedKey, outcome, errors) => {
      const newURL = "https://www.dm5.com/manhua-new/";
      const snapshot = {
        chapterList: ["m1"],
        chapters: { m1: { title: "1", href: "https://www.dm5.com/m1/" } },
      };
      const moved = new SeriesMovedError("manhua-new", newURL);
      const deps = createBackgroundDeps({
        getFetchChapters: () => (url) =>
          url === newURL ? of(snapshot) : throwError(() => moved),
        listBackgroundRefreshCandidates: jest.fn().mockResolvedValue([
          {
            seriesKey: "dm5:manhua-old",
            site: "dm5",
            comicsID: "manhua-old",
            url: "https://www.dm5.com/manhua-old/",
          },
        ]),
        moveSeries: jest.fn().mockResolvedValue(isSameSeries),
      });

      const summary = await runBackgroundUpdateSummary(deps, { now: () => 7 });

      expect(summary.errors).toBe(errors);
      expect(deps.moveSeries).toHaveBeenCalledWith("dm5:manhua-old", moved, [
        "m1",
      ]);
      expect(deps.markSubscriptionCheckedByKey).toHaveBeenCalledWith(
        checkedKey,
        7,
        outcome,
      );
      expect(deps.applyBackgroundSeriesRefresh).toHaveBeenCalledTimes(
        isSameSeries ? 1 : 0,
      );
    },
  );

  it("does not blame the site when saving a snapshot fails", async () => {
    const deps = createBackgroundDeps({
      applyBackgroundSeriesRefresh: jest
        .fn()
        .mockRejectedValue(new Error("db")),
      getFetchChapters: () => () =>
        of({
          chapterList: ["m1"],
          chapters: { m1: { title: "1", href: "https://www.dm5.com/m1/" } },
        }),
      listBackgroundRefreshCandidates: jest
        .fn()
        .mockResolvedValue([
          createRefreshCandidate("dm5:m1", "https://www.dm5.com/m1/"),
        ]),
    });
    const summary = await runBackgroundUpdateSummary(deps, { now: () => 7 });
    expect(summary.errors).toBe(1);
    expect(deps.markSubscriptionCheckedByKey).toHaveBeenCalledWith(
      "dm5:m1",
      7,
      undefined,
    );
  });

  it("shows new reminders and stays alive while another site is stalled", async () => {
    jest.useFakeTimers();
    try {
      const deps = createBackgroundDeps({
        applyBackgroundSeriesRefresh: jest
          .fn()
          .mockResolvedValue({ updatesCount: 4, addedCount: 1 }),
        getFetchChapters: () => (url) =>
          url.includes("m-stuck")
            ? NEVER
            : of({
                chapterList: ["m1"],
                chapters: {
                  m1: { title: "1", href: "https://www.dm5.com/m1/" },
                },
              }),
        listBackgroundRefreshCandidates: jest
          .fn()
          .mockResolvedValue([
            createRefreshCandidate(
              "dm5:m-stuck",
              "https://www.dm5.com/m-stuck/",
            ),
            createRefreshCandidate("dm5:m-ok", "https://www.dm5.com/m-ok/"),
          ]),
      });
      const run = runBackgroundUpdateSummary(deps, { timeoutMs: 50_000 });

      await jest.advanceTimersByTimeAsync(45_000);
      expect(deps.setBadge).toHaveBeenCalledTimes(1);
      expect(deps.setBadge).toHaveBeenCalledWith(4);
      expect(deps.keepAlive).toHaveBeenCalledTimes(2);

      await jest.advanceTimersByTimeAsync(5_000);
      await expect(run).resolves.toMatchObject({ checked: 2, errors: 1 });
      await jest.advanceTimersByTimeAsync(60_000);
      expect(deps.keepAlive).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it("asks only for due series unless the check is forced", async () => {
    const deps = createBackgroundDeps();
    const options = { batchSize: 5, now: () => 7 };
    await runBackgroundUpdateSummary(deps, options);
    await runBackgroundUpdateSummary(deps, { ...options, force: true });
    expect(
      jest.mocked(deps.listBackgroundRefreshCandidates).mock.calls,
    ).toEqual([
      [5, 7],
      [5, undefined],
    ]);
  });

  it("skips the round while offline", async () => {
    const deps = createBackgroundDeps({ isOnline: () => false });
    await expect(runBackgroundUpdateSummary(deps)).resolves.toMatchObject({
      checked: 0,
      errors: 0,
    });
    expect(deps.listBackgroundRefreshCandidates).not.toHaveBeenCalled();
  });

  it("handles install and update lifecycle actions", async () => {
    const resetLibrary = jest.fn();
    const setLibraryVersion = jest.fn();
    const reconcileExtensionReleaseState = jest.fn();
    const createNotification = jest.fn();
    const deps = createBackgroundDeps({
      createNotification,
      reconcileExtensionReleaseState,
      resetLibrary,
      setLibraryVersion,
    });

    await handleExtensionInstalled({ reason: "install" }, deps);
    await handleExtensionInstalled({ reason: "update" }, deps);

    expect(resetLibrary).toHaveBeenCalledTimes(1);
    expect(setLibraryVersion).toHaveBeenCalledWith("4.0.99");
    expect(reconcileExtensionReleaseState).toHaveBeenCalledWith("4.0.99");
    expect(createNotification).toHaveBeenCalledWith(
      UPDATE_NOTIFICATION_ID,
      expect.objectContaining({
        title: UPDATE_NOTIFICATION_ID,
      }),
    );
  });

  it("notifies once when a newer extension release is available", async () => {
    const createNotification = jest.fn();

    const summary = await runBackgroundReleaseCheck(
      createBackgroundDeps({
        createNotification,
        getManifestVersion: jest.fn(() => "4.1.0"),
        refreshExtensionReleaseState: jest.fn().mockResolvedValue({
          checkedAt: 123,
          latest: {
            version: "4.2.0",
            publishedAt: "2026-04-09T12:00:00.000Z",
            releaseUrl:
              "https://github.com/lemon0417/comic-scroller/releases/tag/v4.2.0",
          },
          notice: {
            latestVersion: "4.2.0",
            releaseUrl:
              "https://github.com/lemon0417/comic-scroller/releases/tag/v4.2.0",
            instructionsUrl:
              "https://lemon0417.github.io/comic-scroller/install/",
            publishedAt: "2026-04-09T12:00:00.000Z",
          },
          shouldNotify: true,
        }),
      }),
      { now: () => 123 },
    );

    expect(summary).toEqual({
      updateAvailable: true,
      latestVersion: "4.2.0",
      notified: true,
    });
    expect(createNotification).toHaveBeenCalledWith(
      "https://github.com/lemon0417/comic-scroller/releases/tag/v4.2.0",
      expect.objectContaining({
        title: "Comic Scroller 有新版本",
      }),
    );
  });

  it("rejects manual checks in non-development builds without scanning", () => {
    const runSummary = jest.fn();
    const sendResponse = jest.fn();
    expect(
      handlePingBackgroundMessage({ msg: "PING_BACKGROUND" }, sendResponse, {
        isDev: false,
        runBackgroundUpdateSummary: runSummary,
      }),
    ).toBe(false);
    expect(sendResponse).toHaveBeenCalledWith({
      ok: false,
      reason: "disabled",
    });
    expect(runSummary).not.toHaveBeenCalled();
  });

  it("responds to dev ping messages with a background summary", async () => {
    const sendResponse = jest.fn();
    const runSummary = jest.fn().mockResolvedValue({ checked: 1 });

    const handled = handlePingBackgroundMessage(
      { msg: "PING_BACKGROUND" },
      sendResponse,
      {
        isDev: true,
        now: () => 123,
        runBackgroundUpdateSummary: runSummary as any,
      },
    );

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(handled).toBe(true);
    // A manual check covers series that are not due yet.
    expect(runSummary).toHaveBeenCalledWith(undefined, { force: true });
    expect(sendResponse).toHaveBeenCalledWith({
      ok: true,
      at: 123,
      summary: { checked: 1 },
    });
  });

  it("responds when a dev ping background summary fails", async () => {
    const sendResponse = jest.fn();
    const runSummary = jest.fn().mockRejectedValue(new Error("boom"));

    const handled = handlePingBackgroundMessage(
      { msg: "PING_BACKGROUND" },
      sendResponse,
      {
        isDev: true,
        runBackgroundUpdateSummary: runSummary as any,
      },
    );

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(handled).toBe(true);
    expect(sendResponse).toHaveBeenCalledWith({
      ok: false,
      reason: "update-check-failed",
    });
  });

  it("resolves reader redirects and notification clicks", () => {
    const openTab = jest.fn();
    const clearNotification = jest.fn();

    const redirect = resolveReaderRedirect(
      "https://www.dm5.com/m123/",
      (path) => `chrome-extension:///${path}`,
    );
    handleNotificationClick("https://example.com/comic", {
      openTab,
      clearNotification,
    });
    handleNotificationClick(UPDATE_NOTIFICATION_ID, {
      openTab,
      clearNotification,
    });

    expect(redirect).toBe("chrome-extension:///app.html?site=dm5&chapter=m123");
    expect(openTab).toHaveBeenCalledWith({
      url: "https://example.com/comic",
    });
    expect(clearNotification).toHaveBeenCalledTimes(2);
  });

  it("only redirects supported DM5 hosts and chapter paths", () => {
    expect(
      resolveReaderRedirect(
        "https://tel.dm5.com/m1655813/",
        (path) => `chrome-extension:///${path}`,
      ),
    ).toBe("chrome-extension:///app.html?site=dm5&chapter=m1655813");

    expect(
      resolveReaderRedirect(
        "https://.dm5.com/m1655813/",
        (path) => `chrome-extension:///${path}`,
      ),
    ).toBe("");

    expect(
      resolveReaderRedirect(
        "https://www.dm5.com/manhua-demo/",
        (path) => `chrome-extension:///${path}`,
      ),
    ).toBe("");
  });

  it.each(["http", "https"])(
    "leaves retired SF URLs in the native reader (%s)",
    (protocol) => {
      expect(
        resolveReaderRedirect(`${protocol}://comic.sfacg.com/HTML/123/c1.html`),
      ).toBe("");
    },
  );

  it("does not redirect DM5 chapter links with the native-reader bypass marker", () => {
    expect(
      resolveReaderRedirect(
        "https://www.dm5.com/m1655813/?cs_open_native=1",
        (path) => `chrome-extension:///${path}`,
      ),
    ).toBe("");
  });

  it.each(["420", "420a", "420a-2"])(
    "redirects public 8comic chapters and normalizes page suffixes (%s)",
    (chapter) => {
      const redirect = resolveReaderRedirect(
        `https://articles.onemoreplace.tw/online/new-105.html?ch=${chapter}`,
        (path) => `chrome-extension:///${path}`,
      );
      const result = new URL(redirect);
      expect(result.searchParams.get("site")).toBe("8comic");
      expect(result.searchParams.get("chapter")).toBe(
        `online/new-105.html?ch=${chapter.split("-")[0]}`,
      );
    },
  );

  it.each([
    "https://www.8comic.com/html/105.html",
    "https://www.8comic.com/view/105.html?ch=420",
    "http://articles.onemoreplace.tw/online/new-105.html?ch=420",
    "https://articles.onemoreplace.tw.evil.test/online/new-105.html?ch=420",
    "https://articles.onemoreplace.tw:8443/online/new-105.html?ch=420",
    "https://articles.onemoreplace.tw/online/new-105.html?ch=420&cs_open_native=1",
    "https://articles.onemoreplace.tw/online/new-105.html?ch=0",
    "https://articles.onemoreplace.tw/online/new-105.html?ch=420&ch=419",
    "https://articles.onemoreplace.tw/online/new-105.html",
    "http://www.comicbus.com/online/comic-105.html?ch=420",
    "https://www.comicbus.com/online/comic-105.html?ch=420",
  ])(
    "keeps unsupported or bypassed 8comic/ComicBus URLs native (%s)",
    (url) => {
      expect(resolveReaderRedirect(url)).toBe("");
    },
  );
});
