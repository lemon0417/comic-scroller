import type { PopupFeedEntry } from "@domain/library";
import { openReaderPage } from "@utils/navigation";

export function openContinueReading(entry: PopupFeedEntry) {
  return openReaderPage(
    entry.site,
    entry.continueChapterID,
    entry.continueHref,
  );
}

export function openUpdateChapter(entry: PopupFeedEntry) {
  return openReaderPage(
    entry.site,
    entry.updateChapterID || entry.lastChapterID,
    entry.updateChapterHref || entry.lastChapterHref || entry.url,
  );
}

export function isCaughtUp(entry: PopupFeedEntry) {
  return (
    Boolean(entry.lastReadChapterID) &&
    entry.lastReadChapterID === entry.lastChapterID
  );
}

/** Where the reader is, e.g. for a cover tile. */
export function getReadPositionText(entry: PopupFeedEntry) {
  if (isCaughtUp(entry)) return `已追到 ${entry.lastReadTitle}`;
  return entry.lastReadChapterID ? `讀到 ${entry.lastReadTitle}` : "尚未閱讀";
}

/** The newest chapter; empty when unknown or already read. */
export function getLatestChapterText(entry: PopupFeedEntry) {
  return entry.lastChapterTitle && !isCaughtUp(entry)
    ? `最新 ${entry.lastChapterTitle}`
    : "";
}

/** Both of the above in one line. */
export function getProgressText(entry: PopupFeedEntry) {
  return [getReadPositionText(entry), getLatestChapterText(entry)]
    .filter(Boolean)
    .join("，");
}

export function getLastReadText(entry: PopupFeedEntry) {
  return entry.lastReadChapterID
    ? `上次讀到 ${entry.lastReadTitle}`
    : "尚未閱讀";
}
