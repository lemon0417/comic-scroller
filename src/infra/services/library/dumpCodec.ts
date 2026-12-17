/**
 * Backup dump formats (`comic-scroller-db-dump` v1 / v2) and their mapping to
 * the in-memory `LibrarySnapshotV2`. Only import / export goes through here;
 * runtime persistence uses `snapshotToDbRows` / `rowsToSnapshot` in shared.
 */
import type {
  ChapterRecord,
  LibraryDumpChapterV2,
  LibraryDumpRowsV1,
  LibraryDumpRowsV2,
  LibraryDumpSeriesV2,
  LibraryDumpV1,
  LibraryDumpV2,
  LibrarySnapshotV2,
  SeriesCheckpointsByKey,
} from "./schema";
import {
  buildSeriesKey,
  createEmptyLibrarySnapshot,
  HISTORY_LIMIT,
  normalizeChapterCheckpoints,
  normalizeSeriesRecord,
  SITE_KEYS,
  uniqueStrings,
} from "./schema";
import {
  groupReadRowsBySeriesKey,
  normalizeCheckedAt,
  rowsToSnapshot,
  snapshotToDbRows,
} from "./shared";

export function snapshotToRows(snapshot: LibrarySnapshotV2): LibraryDumpRowsV1 {
  const rows = snapshotToDbRows(snapshot);
  const readsBySeriesKey = groupReadRowsBySeriesKey(rows.reads);

  return {
    series: rows.series.map((row) => {
      const read = uniqueStrings(readsBySeriesKey[row.seriesKey]);
      return read.length > 0
        ? {
            ...row,
            read,
          }
        : row;
    }),
    chapters: rows.chapters,
    subscriptions: rows.subscriptions,
    history: rows.history,
    updates: rows.updates,
  };
}

export function snapshotToCompactDumpRows(
  snapshot: LibrarySnapshotV2,
  subscriptionCheckedAtByKey: Record<string, number> = {},
  seriesCheckpointsByKey: SeriesCheckpointsByKey = {},
): LibraryDumpRowsV2 {
  const normalizedEntries = Object.entries(snapshot.seriesByKey || {}).map(
    ([seriesKey, record]) =>
      [
        seriesKey,
        normalizeSeriesRecord(record.site, record.comicsID, record),
      ] as const,
  );

  return {
    series: normalizedEntries.map(([seriesKey, record]) => ({
      site: record.site,
      comicsID: record.comicsID,
      title: record.title,
      cover: record.cover,
      url: record.url,
      lastRead: record.lastRead,
      chapters: record.chapterList
        .filter(Boolean)
        .map((chapterID): LibraryDumpChapterV2 => {
          const chapter = record.chapters[chapterID];
          return {
            chapterID,
            title: chapter?.title || "",
            href: chapter?.href || "",
          };
        }),
      ...(record.read.length > 0 ? { read: uniqueStrings(record.read) } : {}),
      ...(Object.hasOwn(seriesCheckpointsByKey, seriesKey)
        ? normalizeChapterCheckpoints(seriesCheckpointsByKey[seriesKey])
        : {}),
    })),
    subscriptions: uniqueStrings(snapshot.subscriptions).map((seriesKey) => {
      const checkedAt = normalizeCheckedAt(
        subscriptionCheckedAtByKey[seriesKey],
      );
      return {
        seriesKey,
        ...(checkedAt > 0 ? { checkedAt } : {}),
      };
    }),
    history: uniqueStrings(snapshot.history, HISTORY_LIMIT),
    updates: (Array.isArray(snapshot.updates) ? snapshot.updates : [])
      .map((item) => ({
        seriesKey: String(item?.seriesKey || ""),
        chapterID: String(item?.chapterID || ""),
      }))
      .filter((item) => !!item.seriesKey && !!item.chapterID),
  };
}

/**
 * Update checkpoints stored with dump series rows: v2 rows carry them when
 * exported by this version, v1 rows always did as part of the runtime row.
 * Series without them fall back to inferring the latest chapter on import.
 */
export function getDumpSeriesCheckpointsByKey(
  series: unknown,
): SeriesCheckpointsByKey {
  const result: SeriesCheckpointsByKey = {};
  for (const item of Array.isArray(series) ? series : []) {
    const row = (item || {}) as { site?: unknown; comicsID?: unknown };
    const site = row.site as LibraryDumpSeriesV2["site"];
    const comicsID = String(row.comicsID || "");
    if (!SITE_KEYS.includes(site) || !comicsID) continue;
    const checkpoints = normalizeChapterCheckpoints(item);
    if (Object.keys(checkpoints).length > 0) {
      result[buildSeriesKey(site, comicsID)] = checkpoints;
    }
  }
  return result;
}

export function compactDumpRowsToSnapshot(data: LibraryDumpRowsV2) {
  const snapshot = createEmptyLibrarySnapshot();

  for (const series of Array.isArray(data.series) ? data.series : []) {
    const site = series?.site;
    const comicsID = String(series?.comicsID || "");
    if (!SITE_KEYS.includes(site) || !comicsID) {
      continue;
    }

    const normalizedChapters = Array.isArray(series?.chapters)
      ? series.chapters
          .map((chapter) => ({
            chapterID: String(chapter?.chapterID || ""),
            title: String(chapter?.title || ""),
            href: String(chapter?.href || ""),
          }))
          .filter((chapter) => !!chapter.chapterID)
      : [];

    const key = buildSeriesKey(site, comicsID);
    snapshot.seriesByKey[key] = normalizeSeriesRecord(site, comicsID, {
      site,
      comicsID,
      title: String(series?.title || ""),
      cover: String(series?.cover || ""),
      url: String(series?.url || ""),
      lastRead: String(series?.lastRead || ""),
      chapterList: normalizedChapters.map((chapter) => chapter.chapterID),
      chapters: normalizedChapters.reduce<Record<string, ChapterRecord>>(
        (acc, chapter) => {
          acc[chapter.chapterID] = {
            title: chapter.title,
            href: chapter.href,
          };
          return acc;
        },
        {},
      ),
      read: uniqueStrings(series?.read),
    });
  }

  snapshot.subscriptions = uniqueStrings(
    (Array.isArray(data.subscriptions) ? data.subscriptions : []).map((item) =>
      String(item?.seriesKey || ""),
    ),
  ).filter((seriesKey) => !!snapshot.seriesByKey[seriesKey]);

  snapshot.history = uniqueStrings(data.history)
    .filter((seriesKey) => !!snapshot.seriesByKey[seriesKey])
    .slice(0, HISTORY_LIMIT);

  snapshot.updates = (Array.isArray(data.updates) ? data.updates : [])
    .map((item) => ({
      seriesKey: String(item?.seriesKey || ""),
      chapterID: String(item?.chapterID || ""),
    }))
    .filter(
      (item) =>
        !!item.seriesKey &&
        !!item.chapterID &&
        !!snapshot.seriesByKey[item.seriesKey],
    );

  return snapshot;
}

export const LIBRARY_DUMP_FORMAT = "comic-scroller-db-dump";

function hasDumpLists(raw: unknown, formatVersion: number, lists: string[]) {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const candidate = raw as {
    format?: unknown;
    formatVersion?: unknown;
    data?: unknown;
  };
  const data = candidate.data as Record<string, unknown> | null | undefined;
  return (
    candidate.format === LIBRARY_DUMP_FORMAT &&
    candidate.formatVersion === formatVersion &&
    !!data &&
    typeof data === "object" &&
    lists.every((key) => Array.isArray(data[key]))
  );
}

export function isLibraryDumpV1(raw: unknown): raw is LibraryDumpV1 {
  return hasDumpLists(raw, 1, [
    "series",
    "chapters",
    "subscriptions",
    "history",
    "updates",
  ]);
}

export function isLibraryDumpV2(raw: unknown): raw is LibraryDumpV2 {
  return hasDumpLists(raw, 2, [
    "series",
    "subscriptions",
    "history",
    "updates",
  ]);
}

export function migrateDump(data: LibraryDumpV1) {
  return rowsToSnapshot({
    series: Array.isArray(data.data?.series) ? data.data.series : [],
    chapters: Array.isArray(data.data?.chapters) ? data.data.chapters : [],
    subscriptions: Array.isArray(data.data?.subscriptions)
      ? data.data.subscriptions
      : [],
    history: Array.isArray(data.data?.history) ? data.data.history : [],
    updates: Array.isArray(data.data?.updates) ? data.data.updates : [],
  });
}

export function migrateCompactDump(data: LibraryDumpV2) {
  return compactDumpRowsToSnapshot({
    series: Array.isArray(data.data?.series) ? data.data.series : [],
    subscriptions: Array.isArray(data.data?.subscriptions)
      ? data.data.subscriptions
      : [],
    history: Array.isArray(data.data?.history) ? data.data.history : [],
    updates: Array.isArray(data.data?.updates) ? data.data.updates : [],
  });
}
