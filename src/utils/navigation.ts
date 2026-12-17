import { devLog } from "@utils/devLog";

// Kept local rather than imported from `@sites/readerRoute`, which would pull
// every site adapter into the popup and manage bundles.
const READER_PAGE_PATH = "app.html";
const MANAGE_PAGE_PATH = "manage.html";

export function openExternalUrl(url: string) {
  if (!url) return;
  chrome.tabs.create({ url });
}

function getRuntimeError() {
  const error = (
    chrome.runtime as typeof chrome.runtime & {
      lastError?: { message?: string };
    }
  ).lastError;
  return error?.message ? new Error(error.message) : null;
}

export function closeCurrentTab() {
  return new Promise<void>((resolve, reject) => {
    chrome.tabs.getCurrent((tab) => {
      const getError = getRuntimeError();
      if (getError) {
        reject(getError);
        return;
      }
      if (typeof tab?.id !== "number") {
        resolve();
        return;
      }
      chrome.tabs.remove(tab.id, () => {
        const removeError = getRuntimeError();
        if (removeError) {
          reject(removeError);
          return;
        }
        resolve();
      });
    });
  });
}

/**
 * Identifies one extension page instance: the page path plus whatever part of
 * its query string makes two tabs "the same" (nothing for manage, the reader
 * route for app).
 */
type ExtensionPageMatcher = {
  path: string;
  matchSearch?: (search: string) => boolean;
};

function parseUrl(url: string | undefined) {
  if (!url) return null;
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function isMatchingPageUrl(
  url: string | undefined,
  matcher: ExtensionPageMatcher,
) {
  const parsed = parseUrl(url);
  const pageUrl = parseUrl(chrome.runtime.getURL(matcher.path));
  if (!parsed || !pageUrl) return false;
  if (parsed.origin !== pageUrl.origin) return false;
  if (parsed.pathname !== pageUrl.pathname) return false;
  return matcher.matchSearch ? matcher.matchSearch(parsed.search) : true;
}

function getTabUrl(tab: chrome.tabs.Tab) {
  // A tab that is still loading reports its destination in `pendingUrl`.
  return tab.pendingUrl || tab.url;
}

async function findMatchingTabs(matcher: ExtensionPageMatcher) {
  const tabs = await chrome.tabs.query({});
  return tabs.filter(
    (tab) =>
      typeof tab.id === "number" && isMatchingPageUrl(getTabUrl(tab), matcher),
  );
}

async function focusTab(tab: chrome.tabs.Tab) {
  if (typeof tab.id !== "number") return;
  await chrome.tabs.update(tab.id, { active: true });
  if (typeof tab.windowId === "number") {
    await chrome.windows.update(tab.windowId, { focused: true });
  }
}

/**
 * Focuses an open tab that shows the same page, or opens `url` in a new tab.
 */
async function focusOrCreateTab(url: string, matcher: ExtensionPageMatcher) {
  try {
    const [existing] = await findMatchingTabs(matcher);
    if (existing) {
      await focusTab(existing);
      return;
    }
  } catch (error) {
    devLog("navigation:focus-existing-tab-failed", error);
  }
  await chrome.tabs.create({ url });
}

/**
 * Run by a page as it starts. When an older tab already shows the same page,
 * focuses it and leaves this tab: back to the previous page when there is one
 * (a native chapter link redirected in place), otherwise the tab is closed.
 * Resolves `true` when this page should keep loading.
 *
 * Only older tabs (lower id) win, so tabs restored together with the same
 * page do not close each other.
 */
async function claimSingleTab(matcher: ExtensionPageMatcher) {
  try {
    const current = await chrome.tabs.getCurrent();
    const currentId = current?.id;
    if (typeof currentId !== "number") return true;
    const tabs = await findMatchingTabs(matcher);
    const older = tabs.find(
      (tab) => typeof tab.id === "number" && tab.id < currentId,
    );
    if (!older) return true;
    await focusTab(older);
    if (window.history.length > 1) {
      window.history.back();
    } else {
      await chrome.tabs.remove(currentId);
    }
    return false;
  } catch (error) {
    devLog("navigation:claim-single-tab-failed", error);
    return true;
  }
}

function readerPageMatcher(site: string, chapterID: string) {
  return {
    path: READER_PAGE_PATH,
    // The reader keeps `?site=&chapter=` on its current chapter (see
    // readerLocationEpic), so comparing the raw params is enough.
    matchSearch: (search: string) => {
      const params = new URLSearchParams(search);
      return params.get("site") === site && params.get("chapter") === chapterID;
    },
  } satisfies ExtensionPageMatcher;
}

const managePageMatcher: ExtensionPageMatcher = { path: MANAGE_PAGE_PATH };

export function openReaderPage(
  site: string,
  chapterID?: string,
  fallbackUrl = "",
) {
  if (site && chapterID) {
    const params = new URLSearchParams({ site, chapter: chapterID });
    return focusOrCreateTab(
      `${chrome.runtime.getURL(READER_PAGE_PATH)}?${params.toString()}`,
      readerPageMatcher(site, chapterID),
    );
  }

  openExternalUrl(fallbackUrl);
  return Promise.resolve();
}

/** Focuses the open manage page as it is, or opens one on `tab`. */
export function openManagePage(tab = "following") {
  const params = new URLSearchParams({ tab });
  return focusOrCreateTab(
    `${chrome.runtime.getURL(MANAGE_PAGE_PATH)}?${params.toString()}`,
    managePageMatcher,
  );
}

/** Keeps one reader tab per chapter; see `claimSingleTab`. */
export function claimReaderTab(site: string, chapterID: string) {
  if (!site || !chapterID) return Promise.resolve(true);
  return claimSingleTab(readerPageMatcher(site, chapterID));
}

/** Keeps one manage tab; see `claimSingleTab`. */
export function claimManageTab() {
  return claimSingleTab(managePageMatcher);
}
