import {
  type FollowingView,
  normalizeFollowingView,
  normalizeReaderBackground,
  type ReaderBackground,
} from "@domain/uiPreferences";

// One key per setting, so the reader and manage pages never overwrite each
// other's value.
export const READER_BACKGROUND_KEY = "uiReaderBackground";
export const FOLLOWING_VIEW_KEY = "uiFollowingView";

export async function loadReaderBackground() {
  const items = await chrome.storage.local.get(READER_BACKGROUND_KEY);
  return normalizeReaderBackground(items?.[READER_BACKGROUND_KEY]);
}

export async function saveReaderBackground(background: ReaderBackground) {
  await chrome.storage.local.set({ [READER_BACKGROUND_KEY]: background });
}

export async function loadFollowingView() {
  const items = await chrome.storage.local.get(FOLLOWING_VIEW_KEY);
  return normalizeFollowingView(items?.[FOLLOWING_VIEW_KEY]);
}

export async function saveFollowingView(view: FollowingView) {
  await chrome.storage.local.set({ [FOLLOWING_VIEW_KEY]: view });
}
