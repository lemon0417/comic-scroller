import { storageGetAll, storageRemove, storageSet } from "../storage";
import {
  type LibraryMetaRow,
  openLibraryDb,
  putRowsInTransaction,
  readLibraryMeta,
  requestToPromise,
  transactionDone,
} from "./db";
import {
  composeSeriesRecord,
  createChapterRows,
  createReadRows,
  createSeriesRow,
  loadReadChapterIDsInTransaction,
} from "./rows";
import type {
  ChapterRow,
  HistoryRow,
  LibraryDbRows,
  LibraryDumpSeriesRow,
  LibraryDumpSubscriptionRow,
  LibrarySignal,
  LibrarySnapshotV2,
  LibraryUpdateRecord,
  ReadRow,
  SeriesCheckpointsByKey,
  SeriesRecord,
  SeriesRow,
  SubscriptionRow,
  UpdateRow,
} from "./schema";
import {
  buildSeriesKey,
  CHAPTERS_STORE,
  createEmptyLibrarySnapshot,
  getExtensionVersion,
  HISTORY_LIMIT,
  HISTORY_STORE,
  LEGACY_STORAGE_KEYS,
  LIBRARY_DB_VERSION,
  LIBRARY_META_KEY,
  LIBRARY_SCHEMA_VERSION,
  LIBRARY_SIGNAL_KEY,
  META_STORE,
  normalizeChapterCheckpoints,
  normalizeChapterRecord,
  normalizeSeriesRecord,
  parseSeriesKey,
  READS_STORE,
  SERIES_STORE,
  SITE_KEYS,
  SUBSCRIPTIONS_STORE,
  uniqueStrings,
  UPDATES_STORE,
} from "./schema";

type LegacyStore = {
  version?: string;
  history?: Array<{ site?: string; comicsID?: string }> | string[];
  subscribe?: Array<{ site?: string; comicsID?: string }>;
  update?: Array<{ site?: string; comicsID?: string; chapterID?: string }>;
  dm5?: Record<string, unknown>;
  "8comic"?: Record<string, unknown>;
  manhuagui?: Record<string, unknown>;
  baozimh?: Record<string, unknown>;
  mycomic?: Record<string, unknown>;
  schemaVersion?: number;
  seriesByKey?: Record<string, SeriesRecord>;
  subscriptions?: string[];
  updates?: LibraryUpdateRecord[];
};

let libraryReadyPromise: Promise<void> | null = null;

function getStorageSnapshot(): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    storageGetAll((items) => resolve(items || {}));
  });
}

function setStorageItems(items: Record<string, unknown>): Promise<void> {
  return new Promise((resolve) => {
    storageSet(items, () => resolve());
  });
}

function removeStorageItems(keys: string[]): Promise<void> {
  return new Promise((resolve) => {
    if (keys.length === 0) {
      resolve();
      return;
    }
    storageRemove(keys, () => resolve());
  });
}

export function normalizeCheckedAt(input: unknown) {
  const value = Number(input || 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function getSubscriptionCheckedAtByKey(
  rows: Array<{ seriesKey: string; checkedAt?: number }>,
) {
  return rows.reduce<Record<string, number>>((acc, row) => {
    if (row.seriesKey) {
      acc[row.seriesKey] = normalizeCheckedAt(row.checkedAt);
    }
    return acc;
  }, {});
}

export function getSeriesCheckpointsByKey(
  rows: SeriesRow[],
): SeriesCheckpointsByKey {
  return Object.fromEntries(
    rows.map((row) => [row.seriesKey, normalizeChapterCheckpoints(row)]),
  );
}

export function snapshotToDbRows(
  snapshot: LibrarySnapshotV2,
  subscriptionCheckedAtByKey: Record<string, number> = {},
  seriesCheckpointsByKey: SeriesCheckpointsByKey = {},
): LibraryDbRows {
  const series: SeriesRow[] = [];
  const chapters: ChapterRow[] = [];
  const reads: ReadRow[] = [];

  Object.entries(snapshot.seriesByKey || {}).forEach(([seriesKey, record]) => {
    const normalized = normalizeSeriesRecord(
      record.site,
      record.comicsID,
      record,
    );
    series.push(
      createSeriesRow(
        seriesKey,
        normalized,
        Object.hasOwn(seriesCheckpointsByKey, seriesKey)
          ? seriesCheckpointsByKey[seriesKey]
          : {},
      ),
    );
    chapters.push(...createChapterRows(seriesKey, normalized));
    reads.push(...createReadRows(seriesKey, normalized));
  });

  return {
    series,
    chapters,
    reads,
    subscriptions: uniqueStrings(snapshot.subscriptions).map(
      (seriesKey, position) => ({
        seriesKey,
        position,
        checkedAt: normalizeCheckedAt(subscriptionCheckedAtByKey[seriesKey]),
      }),
    ),
    history: uniqueStrings(snapshot.history, HISTORY_LIMIT).map(
      (seriesKey, position) => ({
        seriesKey,
        position,
      }),
    ),
    updates: (Array.isArray(snapshot.updates) ? snapshot.updates : []).map(
      (item, position) => ({
        seriesKey: String(item?.seriesKey || ""),
        chapterID: String(item?.chapterID || ""),
        position,
      }),
    ),
  };
}

export function groupReadRowsBySeriesKey(reads: ReadRow[]) {
  return reads.reduce<Record<string, string[]>>((acc, row) => {
    if (!row.seriesKey || !row.chapterID) {
      return acc;
    }
    acc[row.seriesKey] = uniqueStrings([
      ...(acc[row.seriesKey] || []),
      row.chapterID,
    ]);
    return acc;
  }, {});
}

export function rowsToSnapshot(input: {
  series: Array<SeriesRow | LibraryDumpSeriesRow>;
  chapters: ChapterRow[];
  reads?: ReadRow[];
  subscriptions: LibraryDumpSubscriptionRow[];
  history: HistoryRow[];
  updates: UpdateRow[];
}) {
  const snapshot = createEmptyLibrarySnapshot();
  const readsBySeriesKey = groupReadRowsBySeriesKey(input.reads || []);

  for (const row of input.series) {
    const seriesRow = row as LibraryDumpSeriesRow;
    if (!SITE_KEYS.includes(seriesRow.site)) continue;
    const key = buildSeriesKey(seriesRow.site, seriesRow.comicsID);
    snapshot.seriesByKey[key] = {
      site: seriesRow.site,
      comicsID: seriesRow.comicsID,
      title: seriesRow.title || "",
      cover: seriesRow.cover || "",
      url: seriesRow.url || "",
      chapterList: [],
      chapters: {},
      lastRead: seriesRow.lastRead || "",
      read: uniqueStrings([
        ...uniqueStrings(readsBySeriesKey[key] || seriesRow.read),
        seriesRow.lastRead || "",
      ]),
    };
  }

  const chapterRows = [...input.chapters].sort(
    (a, b) => a.orderIndex - b.orderIndex,
  );
  for (const row of chapterRows) {
    const record = snapshot.seriesByKey[row.seriesKey];
    if (!record) continue;
    record.chapterList.push(row.chapterID);
    record.chapters[row.chapterID] = normalizeChapterRecord(row);
  }

  snapshot.subscriptions = [...input.subscriptions]
    .sort((a, b) => a.position - b.position)
    .map((item) => item.seriesKey)
    .filter((seriesKey) => !!snapshot.seriesByKey[seriesKey]);

  snapshot.history = [...input.history]
    .sort((a, b) => a.position - b.position)
    .map((item) => item.seriesKey)
    .filter((seriesKey) => !!snapshot.seriesByKey[seriesKey])
    .slice(0, HISTORY_LIMIT);

  snapshot.updates = [...input.updates]
    .sort((a, b) => a.position - b.position)
    .map((item) => ({
      seriesKey: item.seriesKey,
      chapterID: item.chapterID,
    }))
    .filter(
      (item) =>
        !!item.seriesKey &&
        !!item.chapterID &&
        !!snapshot.seriesByKey[item.seriesKey],
    );

  return snapshot;
}

async function writeRowsToDb(
  rows: LibraryDbRows,
  version = getExtensionVersion(),
) {
  const db = await openLibraryDb();
  const transaction = db.transaction(
    [
      META_STORE,
      SERIES_STORE,
      CHAPTERS_STORE,
      READS_STORE,
      SUBSCRIPTIONS_STORE,
      HISTORY_STORE,
      UPDATES_STORE,
    ],
    "readwrite",
  );
  const done = transactionDone(transaction);

  const metaStore = transaction.objectStore(META_STORE);
  const seriesStore = transaction.objectStore(SERIES_STORE);
  const chaptersStore = transaction.objectStore(CHAPTERS_STORE);
  const readsStore = transaction.objectStore(READS_STORE);
  const subscriptionsStore = transaction.objectStore(SUBSCRIPTIONS_STORE);
  const historyStore = transaction.objectStore(HISTORY_STORE);
  const updatesStore = transaction.objectStore(UPDATES_STORE);

  try {
    await Promise.all([
      requestToPromise(metaStore.clear()),
      requestToPromise(seriesStore.clear()),
      requestToPromise(chaptersStore.clear()),
      requestToPromise(readsStore.clear()),
      requestToPromise(subscriptionsStore.clear()),
      requestToPromise(historyStore.clear()),
      requestToPromise(updatesStore.clear()),
    ]);

    await putRowsInTransaction(seriesStore, rows.series);
    await putRowsInTransaction(chaptersStore, rows.chapters);
    await putRowsInTransaction(readsStore, rows.reads);
    await putRowsInTransaction(subscriptionsStore, rows.subscriptions);
    await putRowsInTransaction(historyStore, rows.history);
    await putRowsInTransaction(updatesStore, rows.updates);
    await requestToPromise(
      metaStore.put({
        key: LIBRARY_META_KEY,
        value: {
          initialized: true,
          version,
          schemaVersion: LIBRARY_SCHEMA_VERSION,
          dbSchemaVersion: LIBRARY_DB_VERSION,
          supportedSiteKeys: [...SITE_KEYS],
          updatedAt: Date.now(),
        },
      }),
    );
  } catch (error) {
    // The stores are cleared by now: never commit a partly written library.
    try {
      transaction.abort();
    } catch {
      // The failed request has already aborted the transaction.
    }
    await done.catch(() => undefined);
    throw error;
  }

  await done;
}

export async function readRowsFromDb() {
  const db = await openLibraryDb();
  const transaction = db.transaction(
    [
      SERIES_STORE,
      CHAPTERS_STORE,
      READS_STORE,
      SUBSCRIPTIONS_STORE,
      HISTORY_STORE,
      UPDATES_STORE,
    ],
    "readonly",
  );
  const done = transactionDone(transaction);
  const seriesStore = transaction.objectStore(SERIES_STORE);
  const chaptersStore = transaction.objectStore(CHAPTERS_STORE);
  const readsStore = transaction.objectStore(READS_STORE);
  const subscriptionsStore = transaction.objectStore(SUBSCRIPTIONS_STORE);
  const historyStore = transaction.objectStore(HISTORY_STORE);
  const updatesStore = transaction.objectStore(UPDATES_STORE);

  const [series, chapters, reads, subscriptions, history, updates] =
    await Promise.all([
      requestToPromise<SeriesRow[]>(seriesStore.getAll()),
      requestToPromise<ChapterRow[]>(chaptersStore.getAll()),
      requestToPromise<ReadRow[]>(readsStore.getAll()),
      requestToPromise<SubscriptionRow[]>(subscriptionsStore.getAll()),
      requestToPromise<HistoryRow[]>(historyStore.getAll()),
      requestToPromise<UpdateRow[]>(updatesStore.getAll()),
    ]);
  await done;

  return { series, chapters, reads, subscriptions, history, updates };
}

function hasLegacyLibraryData(raw: Record<string, unknown>) {
  return LEGACY_STORAGE_KEYS.some((key) => key in (raw || {}));
}

async function cleanupLegacyStorage() {
  await removeStorageItems(LEGACY_STORAGE_KEYS);
}

type LibrarySignalBatch = {
  participants: number;
  sources: Set<string>;
  scopes: Set<LibrarySignal["scopes"][number]>;
  seriesKeys: Set<string>;
  includesAllSeries: boolean;
};

let activeLibrarySignalBatch: LibrarySignalBatch | null = null;

async function writeLibrarySignal(
  source = "library",
  scopes: LibrarySignal["scopes"] = [
    "series",
    "chapters",
    "subscriptions",
    "history",
    "updates",
  ],
  seriesKeys?: string[],
  movedSeries?: LibrarySignal["movedSeries"],
) {
  const signal: LibrarySignal = {
    revision: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    changedAt: Date.now(),
    source,
    dbSchemaVersion: LIBRARY_DB_VERSION,
    scopes,
    ...(seriesKeys?.length ? { seriesKeys: uniqueStrings(seriesKeys) } : {}),
    ...(movedSeries ? { movedSeries } : {}),
  };
  await setStorageItems({ [LIBRARY_SIGNAL_KEY]: signal });
}

export async function emitLibrarySignal(
  source = "library",
  scopes: LibrarySignal["scopes"] = [
    "series",
    "chapters",
    "subscriptions",
    "history",
    "updates",
  ],
  seriesKeys?: string[],
  movedSeries?: LibrarySignal["movedSeries"],
) {
  const batch = activeLibrarySignalBatch;
  // A move cannot wait for the batch: until it arrives, an open reader keeps
  // using a key that no longer exists.
  if (!batch || movedSeries) {
    await writeLibrarySignal(source, scopes, seriesKeys, movedSeries);
    return;
  }

  batch.sources.add(source);
  scopes.forEach((scope) => batch.scopes.add(scope));
  if (seriesKeys?.length) {
    seriesKeys.forEach((seriesKey) => batch.seriesKeys.add(seriesKey));
  } else {
    batch.includesAllSeries = true;
  }
}

export async function withBatchedLibrarySignals<T>(
  run: () => Promise<T>,
): Promise<T> {
  const batch = activeLibrarySignalBatch || {
    participants: 0,
    sources: new Set<string>(),
    scopes: new Set<LibrarySignal["scopes"][number]>(),
    seriesKeys: new Set<string>(),
    includesAllSeries: false,
  };
  activeLibrarySignalBatch = batch;
  batch.participants += 1;
  let runFailed = false;
  let runError: unknown;
  let result: T | undefined;

  try {
    result = await run();
  } catch (error) {
    runFailed = true;
    runError = error;
  }

  batch.participants -= 1;
  let flushError: unknown;
  if (batch.participants === 0 && activeLibrarySignalBatch === batch) {
    activeLibrarySignalBatch = null;
    if (batch.scopes.size > 0) {
      const source =
        batch.sources.size === 1
          ? Array.from(batch.sources)[0]
          : "libraryBatch";
      try {
        await writeLibrarySignal(
          source,
          Array.from(batch.scopes),
          batch.includesAllSeries ? undefined : Array.from(batch.seriesKeys),
        );
      } catch (error) {
        flushError = error;
      }
    }
  }

  if (runFailed) throw runError;
  if (flushError) throw flushError;
  return result as T;
}

export async function persistSnapshot(
  snapshot: LibrarySnapshotV2,
  options: {
    cleanupLegacy?: boolean;
    emitSignal?: boolean;
    signalSource?: string;
    scopes?: LibrarySignal["scopes"];
    seriesKeys?: string[];
    subscriptionCheckedAtByKey?: Record<string, number>;
    seriesCheckpointsByKey?: SeriesCheckpointsByKey;
  } = {},
) {
  const normalized = migrateV2(snapshot as LegacyStore);
  await writeRowsToDb(
    snapshotToDbRows(
      normalized,
      options.subscriptionCheckedAtByKey,
      options.seriesCheckpointsByKey,
    ),
    normalized.version,
  );
  if (options.cleanupLegacy) {
    await cleanupLegacyStorage();
  }
  if (options.emitSignal !== false) {
    await emitLibrarySignal(
      options.signalSource || "library",
      options.scopes,
      options.seriesKeys,
    );
  }
  return normalized;
}

async function cleanupUnsupportedSiteRows(meta: LibraryMetaRow) {
  const db = await openLibraryDb();
  const stores = [
    SERIES_STORE,
    CHAPTERS_STORE,
    READS_STORE,
    SUBSCRIPTIONS_STORE,
    HISTORY_STORE,
    UPDATES_STORE,
  ];
  const transaction = db.transaction([META_STORE, ...stores], "readwrite");
  const done = transactionDone(transaction);

  await Promise.all(
    stores.map(
      (name) =>
        new Promise<void>((resolve, reject) => {
          const request = transaction.objectStore(name).openCursor();
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) {
              resolve();
              return;
            }
            const { site } = parseSeriesKey(cursor.value.seriesKey);
            if (!SITE_KEYS.includes(site)) cursor.delete();
            cursor.continue();
          };
        }),
    ),
  );
  await requestToPromise(
    transaction.objectStore(META_STORE).put({
      ...meta,
      value: { ...meta.value, supportedSiteKeys: [...SITE_KEYS] },
    }),
  );
  await done;
}

export async function ensureLibraryReady() {
  if (!libraryReadyPromise) {
    libraryReadyPromise = (async () => {
      const meta = await readLibraryMeta(LIBRARY_META_KEY);
      if (meta?.value?.initialized) {
        if (meta?.value?.supportedSiteKeys?.join(",") !== SITE_KEYS.join(",")) {
          await cleanupUnsupportedSiteRows(meta);
        }
        if (Number(meta?.value?.dbSchemaVersion || 0) < LIBRARY_DB_VERSION) {
          const rows = await readRowsFromDb();
          await writeRowsToDb(
            snapshotToDbRows(
              rowsToSnapshot(rows),
              getSubscriptionCheckedAtByKey(rows.subscriptions),
              getSeriesCheckpointsByKey(rows.series),
            ),
            meta?.value?.version || getExtensionVersion(),
          );
        }
        return;
      }

      const raw = await getStorageSnapshot();
      const hasLegacy = hasLegacyLibraryData(raw);
      const snapshot = hasLegacy
        ? migrateLibrary(raw)
        : createEmptyLibrarySnapshot(getExtensionVersion());

      await persistSnapshot(snapshot, {
        cleanupLegacy: hasLegacy,
        emitSignal: false,
      });
    })().catch((error) => {
      libraryReadyPromise = null;
      throw error;
    });
  }
  return libraryReadyPromise;
}

function migrateV2(raw: LegacyStore): LibrarySnapshotV2 {
  const next = createEmptyLibrarySnapshot(raw.version || getExtensionVersion());
  next.seriesByKey = Object.entries(raw.seriesByKey || {}).reduce<
    Record<string, SeriesRecord>
  >((acc, [seriesKey, record]) => {
    const { site, comicsID } = parseSeriesKey(seriesKey);
    if (!SITE_KEYS.includes(site)) return acc;
    const normalized = normalizeSeriesRecord(site, comicsID, record);
    acc[buildSeriesKey(site, normalized.comicsID)] = normalized;
    return acc;
  }, {});
  next.subscriptions = uniqueStrings(raw.subscriptions).filter(
    (seriesKey) => !!next.seriesByKey[seriesKey],
  );
  next.history = uniqueStrings(raw.history)
    .filter((seriesKey) => !!next.seriesByKey[seriesKey])
    .slice(0, HISTORY_LIMIT);
  next.updates = (Array.isArray(raw.updates) ? raw.updates : [])
    .map((item) => ({
      seriesKey: String(item?.seriesKey || ""),
      chapterID: String(item?.chapterID || ""),
    }))
    .filter(
      (item) =>
        !!item.seriesKey &&
        !!item.chapterID &&
        !!next.seriesByKey[item.seriesKey],
    );
  return next;
}

function migrateLegacy(raw: LegacyStore): LibrarySnapshotV2 {
  const next = createEmptyLibrarySnapshot(raw.version || getExtensionVersion());
  const seriesByKey: Record<string, SeriesRecord> = {};

  for (const site of SITE_KEYS) {
    const bucket = raw[site] || {};
    for (const [comicsID, record] of Object.entries(bucket)) {
      const normalized = normalizeSeriesRecord(site, comicsID, record);
      const key = buildSeriesKey(site, normalized.comicsID);
      seriesByKey[key] = normalized;
    }
  }

  const history = uniqueStrings(
    (raw.history || []).map((item) =>
      typeof item === "string"
        ? item
        : buildSeriesKey(
            String(item?.site || ""),
            String(item?.comicsID || ""),
          ),
    ),
  )
    .filter((seriesKey) => !!seriesByKey[seriesKey])
    .slice(0, HISTORY_LIMIT);

  const subscriptions = uniqueStrings(
    (raw.subscribe || []).map((item) =>
      buildSeriesKey(String(item?.site || ""), String(item?.comicsID || "")),
    ),
  ).filter((seriesKey) => !!seriesByKey[seriesKey]);

  const updates = (Array.isArray(raw.update) ? raw.update : [])
    .map((item) => ({
      seriesKey: buildSeriesKey(
        String(item?.site || ""),
        String(item?.comicsID || ""),
      ),
      chapterID: String(item?.chapterID || ""),
    }))
    .filter(
      (item) =>
        !!item.seriesKey && !!item.chapterID && !!seriesByKey[item.seriesKey],
    );

  return {
    ...next,
    seriesByKey,
    history,
    subscriptions,
    updates,
  };
}

export function migrateLibrary(raw: unknown) {
  const candidate =
    raw && typeof raw === "object" ? (raw as LegacyStore) : undefined;

  if (
    candidate?.schemaVersion === LIBRARY_SCHEMA_VERSION &&
    candidate.seriesByKey
  ) {
    return migrateV2(candidate);
  }
  return migrateLegacy(candidate || {});
}

export async function readSeriesSnapshotByKey(seriesKey: string) {
  await ensureLibraryReady();
  const db = await openLibraryDb();
  const transaction = db.transaction(
    [SERIES_STORE, CHAPTERS_STORE, READS_STORE],
    "readonly",
  );
  const done = transactionDone(transaction);
  const seriesStore = transaction.objectStore(SERIES_STORE);
  const chaptersStore = transaction.objectStore(CHAPTERS_STORE);
  const readsStore = transaction.objectStore(READS_STORE);
  const row = await requestToPromise<SeriesRow | undefined>(
    seriesStore.get(seriesKey),
  );
  if (!row) {
    await done;
    return null;
  }
  const chapterRows = await requestToPromise<ChapterRow[]>(
    chaptersStore.index("seriesKey").getAll(seriesKey),
  );
  const readChapterIDs = await loadReadChapterIDsInTransaction(
    readsStore,
    seriesKey,
  );
  await done;
  return composeSeriesRecord(row, chapterRows, readChapterIDs);
}
