import type { PopupFeedEntry } from "./feed";
import { buildSeriesKey } from "./series";

export type SeriesUpdateGroup = {
  /** Series key; stable while the group exists. */
  key: string;
  /** Newest update of the series; also carries the shared series fields. */
  latest: PopupFeedEntry;
  /** Oldest update of the series, i.e. where a reader should start. */
  earliest: PopupFeedEntry;
  /** Every loaded update of the series, oldest first. */
  entries: PopupFeedEntry[];
};

/**
 * Groups the update feed by series. The feed is newest first, so groups keep
 * the order of their newest update.
 */
export function groupUpdatesBySeries(
  updates: PopupFeedEntry[],
): SeriesUpdateGroup[] {
  const entriesByKey = new Map<string, PopupFeedEntry[]>();
  for (const entry of updates) {
    const key = buildSeriesKey(entry.site, entry.comicsID);
    const entries = entriesByKey.get(key);
    if (entries) {
      entries.push(entry);
    } else {
      entriesByKey.set(key, [entry]);
    }
  }
  return Array.from(entriesByKey, ([key, newestFirst]) => ({
    key,
    latest: newestFirst[0],
    earliest: newestFirst[newestFirst.length - 1],
    entries: newestFirst.toReversed(),
  }));
}

/**
 * Updates received through Chrome Sync may have no title until this device
 * checks the series. The latest title only stands in for the latest chapter.
 */
export function getUpdateChapterTitle(entry: PopupFeedEntry) {
  if (entry.updateChapterTitle) return entry.updateChapterTitle;
  return entry.updateChapterID && entry.updateChapterID !== entry.lastChapterID
    ? "標題待更新"
    : entry.lastChapterTitle;
}
