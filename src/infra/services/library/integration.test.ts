import "fake-indexeddb/auto";
import { defer, of } from "rxjs";

import {
  CHAPTERS_STORE,
  HISTORY_STORE,
  LIBRARY_DB_VERSION,
  LIBRARY_META_KEY,
  type LibraryDbRows,
  META_STORE,
  READS_STORE,
  SERIES_STORE,
  SUBSCRIPTIONS_STORE,
  UPDATES_STORE,
} from "./schema";

type ChromeStorageListener = (
  changes: Record<string, any>,
  areaName: string,
) => void;

let compat: typeof import("./compat");
let dbModule: typeof import("./db");
let dumpCodec: typeof import("./dumpCodec");
let mutations: typeof import("./mutations");
let queries: typeof import("./queries");
let shared: typeof import("./shared");
let syncModel: typeof import("./syncModel");
let syncPersistence: typeof import("./syncPersistence");

async function readSeriesGroupCheckpoints(seriesKey: string) {
  const db = await dbModule.openLibraryDb();
  const tx = db.transaction([SERIES_STORE], "readonly");
  const done = dbModule.transactionDone(tx);
  const row = await dbModule.requestToPromise<
    { latestChapterIDsByGroup?: Record<string, string> } | undefined
  >(tx.objectStore(SERIES_STORE).get(seriesKey));
  await done;
  return row?.latestChapterIDsByGroup;
}

if (typeof globalThis.structuredClone !== "function") {
  (globalThis as any).structuredClone = <T>(value: T): T =>
    JSON.parse(JSON.stringify(value));
}

if (typeof globalThis.CompressionStream !== "function") {
  const {
    CompressionStream,
    DecompressionStream,
    ReadableStream,
  } = require("stream/web");
  (globalThis as any).CompressionStream = CompressionStream;
  (globalThis as any).DecompressionStream = DecompressionStream;
  (globalThis as any).ReadableStream = ReadableStream;
}

if (
  typeof globalThis.Blob !== "function" ||
  typeof globalThis.Blob.prototype.arrayBuffer !== "function"
) {
  (globalThis as any).Blob = require("buffer").Blob;
}

function createChromeMock() {
  const listeners = new Set<ChromeStorageListener>();
  let storageState: Record<string, any> = {};

  const clone = <T>(value: T): T =>
    value === undefined ? value : JSON.parse(JSON.stringify(value));

  const getSelection = (keys?: any) => {
    if (keys == null) {
      return clone(storageState);
    }
    if (typeof keys === "string") {
      return { [keys]: clone(storageState[keys]) };
    }
    if (Array.isArray(keys)) {
      return keys.reduce<Record<string, any>>((acc, key) => {
        acc[key] = clone(storageState[key]);
        return acc;
      }, {});
    }
    if (typeof keys === "object") {
      return Object.keys(keys).reduce<Record<string, any>>((acc, key) => {
        acc[key] = key in storageState ? clone(storageState[key]) : keys[key];
        return acc;
      }, {});
    }
    return clone(storageState);
  };

  const emitChanges = (changes: Record<string, any>) => {
    if (Object.keys(changes).length === 0) return;
    listeners.forEach((listener) => listener(changes, "local"));
  };

  const chromeMock = {
    runtime: {
      getManifest: () => ({ version: "4.0.52" }),
    },
    storage: {
      onChanged: {
        addListener: (listener: ChromeStorageListener) =>
          listeners.add(listener),
        removeListener: (listener: ChromeStorageListener) =>
          listeners.delete(listener),
      },
      local: {
        get: (keys: any, cb?: (items: Record<string, any>) => void) =>
          cb?.(getSelection(keys)),
        set: (items: Record<string, any>, cb?: () => void) => {
          const changes = Object.entries(items).reduce<Record<string, any>>(
            (acc, [key, value]) => {
              const oldValue = storageState[key];
              storageState[key] = clone(value);
              acc[key] = {
                oldValue: clone(oldValue),
                newValue: clone(value),
              };
              return acc;
            },
            {},
          );
          emitChanges(changes);
          cb?.();
        },
        clear: (cb?: () => void) => {
          const changes = Object.keys(storageState).reduce<Record<string, any>>(
            (acc, key) => {
              acc[key] = {
                oldValue: clone(storageState[key]),
                newValue: undefined,
              };
              return acc;
            },
            {},
          );
          storageState = {};
          emitChanges(changes);
          cb?.();
        },
        remove: (keys: string | string[], cb?: () => void) => {
          const keyList = Array.isArray(keys) ? keys : [keys];
          const changes = keyList.reduce<Record<string, any>>((acc, key) => {
            if (!(key in storageState)) return acc;
            acc[key] = {
              oldValue: clone(storageState[key]),
              newValue: undefined,
            };
            delete storageState[key];
            return acc;
          }, {});
          emitChanges(changes);
          cb?.();
        },
      },
    },
  };

  return {
    chromeMock,
    getStorageState: () => storageState,
    setStorageState: (nextState: Record<string, any>) => {
      storageState = clone(nextState);
    },
  };
}

async function resetLibraryPersistence(closeOpenDb = false) {
  if (closeOpenDb && shared) {
    try {
      const db = await dbModule.openLibraryDb();
      db.close();
    } catch {
      // Ignore teardown races when a test never touched IndexedDB.
    }
  }

  if (typeof indexedDB !== "undefined") {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase("comic-scroller-library");
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () =>
        reject(new Error("Library IndexedDB delete was blocked during tests."));
    });
  }

  await new Promise<void>((resolve) => {
    const storage = (global as any).chrome?.storage?.local;
    if (!storage?.clear) {
      resolve();
      return;
    }
    storage.clear(() => resolve());
  });
}

async function seedLegacyLibraryDbV1() {
  await new Promise<void>((resolve, reject) => {
    const openRequest = indexedDB.open("comic-scroller-library", 1);
    openRequest.onupgradeneeded = () => {
      const db = openRequest.result;
      db.createObjectStore("meta", { keyPath: "key" });
      db.createObjectStore("series", { keyPath: "seriesKey" });
      const chapters = db.createObjectStore("chapters", {
        keyPath: ["seriesKey", "chapterID"],
      });
      chapters.createIndex("seriesKey", "seriesKey", { unique: false });
      const subscriptions = db.createObjectStore("subscriptions", {
        keyPath: "seriesKey",
      });
      subscriptions.createIndex("position", "position", { unique: false });
      const history = db.createObjectStore("history", {
        keyPath: "seriesKey",
      });
      history.createIndex("position", "position", { unique: false });
      const updates = db.createObjectStore("updates", {
        keyPath: ["seriesKey", "chapterID"],
      });
      updates.createIndex("position", "position", { unique: false });
      updates.createIndex("createdAt", "createdAt", { unique: false });
    };
    openRequest.onerror = () => reject(openRequest.error);
    openRequest.onsuccess = () => {
      const db = openRequest.result;
      const transaction = db.transaction(
        ["meta", "series", "chapters", "subscriptions", "history", "updates"],
        "readwrite",
      );
      transaction.objectStore("meta").put({
        key: "library-state",
        value: {
          initialized: true,
          version: "4.0.52",
          schemaVersion: 2,
          dbSchemaVersion: 1,
          updatedAt: 1,
        },
      });
      transaction.objectStore("series").put({
        seriesKey: "dm5:m123",
        site: "dm5",
        comicsID: "m123",
        title: "Legacy Demo",
        cover: "legacy.jpg",
        url: "https://www.dm5.com/m123/",
        lastRead: "m1",
        read: ["m1"],
        updatedAt: 1,
      });
      transaction.objectStore("chapters").put({
        seriesKey: "dm5:m123",
        chapterID: "m1",
        title: "Ch 1",
        href: "https://www.dm5.com/m123/1.html",
        chapter: "m1",
        orderIndex: 0,
      });
      transaction.objectStore("subscriptions").put({
        seriesKey: "dm5:m123",
        position: 0,
        checkedAt: 100,
      });
      transaction.objectStore("history").put({
        seriesKey: "dm5:m123",
        position: 0,
      });
      transaction.objectStore("updates").put({
        seriesKey: "dm5:m123",
        chapterID: "m1",
        createdAt: 2,
        position: 0,
      });
      transaction.oncomplete = () => {
        db.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    };
  });
}

async function seedLibraryDbV6WithMissingInvariants() {
  await new Promise<void>((resolve, reject) => {
    const openRequest = indexedDB.open("comic-scroller-library", 6);
    openRequest.onupgradeneeded = () => {
      const db = openRequest.result;
      db.createObjectStore(META_STORE, { keyPath: "key" });
      db.createObjectStore(SERIES_STORE, { keyPath: "seriesKey" });
      const chapters = db.createObjectStore(CHAPTERS_STORE, {
        keyPath: ["seriesKey", "chapterID"],
      });
      chapters.createIndex("seriesKey", "seriesKey", { unique: false });
      const reads = db.createObjectStore(READS_STORE, {
        keyPath: ["seriesKey", "chapterID"],
      });
      reads.createIndex("seriesKey", "seriesKey", { unique: false });
      const subscriptions = db.createObjectStore(SUBSCRIPTIONS_STORE, {
        keyPath: "seriesKey",
      });
      subscriptions.createIndex("position", "position", { unique: false });
      subscriptions.createIndex(
        "checkedAtPosition",
        ["checkedAt", "position"],
        { unique: false },
      );
      const history = db.createObjectStore(HISTORY_STORE, {
        keyPath: "seriesKey",
      });
      history.createIndex("position", "position", { unique: false });
      const updates = db.createObjectStore(UPDATES_STORE, {
        keyPath: ["seriesKey", "chapterID"],
      });
      updates.createIndex("position", "position", { unique: false });
    };
    openRequest.onerror = () => reject(openRequest.error);
    openRequest.onsuccess = () => {
      const db = openRequest.result;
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
      transaction.objectStore(META_STORE).put({
        key: LIBRARY_META_KEY,
        value: {
          initialized: true,
          version: "4.0.52",
          schemaVersion: 2,
          dbSchemaVersion: 6,
          updatedAt: 1,
        },
      });
      transaction.objectStore(SERIES_STORE).put({
        seriesKey: "dm5:m123",
        site: "dm5",
        comicsID: "m123",
        title: "V6 Demo",
        cover: "cover.jpg",
        url: "https://www.dm5.com/m123/",
        lastRead: "m1",
        lastReadTitle: "Ch 1",
        lastReadHref: "https://www.dm5.com/m1/",
        latestChapterID: "m1",
        latestChapterTitle: "Ch 1",
        latestChapterHref: "https://www.dm5.com/m1/",
        latestChapterIDsByGroup: { single: "m1" },
      });
      transaction.objectStore(CHAPTERS_STORE).put({
        seriesKey: "dm5:m123",
        chapterID: "m2",
        title: "Ch 2",
        href: "https://www.dm5.com/m2/",
        orderIndex: 0,
      });
      transaction.objectStore(CHAPTERS_STORE).put({
        seriesKey: "dm5:m123",
        chapterID: "m1",
        title: "Ch 1",
        href: "https://www.dm5.com/m1/",
        orderIndex: 1,
      });
      transaction.objectStore(SUBSCRIPTIONS_STORE).put({
        seriesKey: "dm5:m123",
        position: 4,
      });
      transaction.objectStore(HISTORY_STORE).put({
        seriesKey: "dm5:m123",
        position: 7,
      });
      transaction.objectStore(UPDATES_STORE).put({
        seriesKey: "dm5:m123",
        chapterID: "m2",
        position: 9,
      });
      transaction.oncomplete = () => {
        db.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    };
  });
}

describe("library integration", () => {
  let chromeEnv: ReturnType<typeof createChromeMock>;

  const cleanupStores: Array<keyof LibraryDbRows> = [
    SERIES_STORE,
    CHAPTERS_STORE,
    READS_STORE,
    SUBSCRIPTIONS_STORE,
    HISTORY_STORE,
    UPDATES_STORE,
  ];

  async function seedCleanupSeries(
    site: "dm5" | "8comic",
    comicsID: string,
    subscribed = false,
  ) {
    const { seriesKey } = await mutations.applyReaderSeriesState(
      site,
      comicsID,
      {
        title: `${site} ${comicsID}`,
        url: `https://example.com/${comicsID}`,
        chapterList: ["c2", "c1"],
        chapters: {
          c1: { title: "Ch 1", href: "" },
          c2: { title: "Ch 2", href: "" },
        },
      },
      "c1",
    );
    if (subscribed) await mutations.setSeriesSubscriptionByKey(seriesKey, true);
    const db = await dbModule.openLibraryDb();
    const tx = db.transaction([UPDATES_STORE], "readwrite");
    const done = dbModule.transactionDone(tx);
    await dbModule.requestToPromise(
      tx
        .objectStore(UPDATES_STORE)
        .put({ seriesKey, chapterID: "c2", position: 1 }),
    );
    await done;
    return seriesKey;
  }

  async function readCleanupRows() {
    const db = await dbModule.openLibraryDb();
    const tx = db.transaction(cleanupStores, "readonly");
    const done = dbModule.transactionDone(tx);
    const rows = await Promise.all(
      cleanupStores.map((name) =>
        dbModule.requestToPromise<any[]>(tx.objectStore(name).getAll()),
      ),
    );
    await done;
    return Object.fromEntries(
      cleanupStores.map((name, index) => [name, rows[index]]),
    );
  }

  beforeEach(async () => {
    chromeEnv = createChromeMock();
    (global as any).chrome = chromeEnv.chromeMock;
    jest.resetModules();
    await resetLibraryPersistence();
    compat = await import("./compat");
    dbModule = await import("./db");
    dumpCodec = await import("./dumpCodec");
    mutations = await import("./mutations");
    queries = await import("./queries");
    shared = await import("./shared");
    syncModel = await import("./syncModel");
    syncPersistence = await import("./syncPersistence");
  });

  afterEach(async () => {
    await resetLibraryPersistence(true);
  });

  it.each(["sf", "comicbus"])(
    "cleans retired %s rows on startup without rewriting supported rows",
    async (retiredSite) => {
      const snapshot = shared.migrateLibrary({
        dm5: {
          "123": {
            title: "Kept",
            lastRead: "c1",
            chapterList: ["c1"],
            chapters: { c1: { title: "Chapter", href: "dm5-url" } },
          },
        },
        manhuagui: {
          "123": {
            title: "Grouped",
            chapterList: ["c1"],
            chapters: { c1: { title: "Chapter", href: "gui-url" } },
          },
        },
        subscribe: [
          { site: "dm5", comicsID: "123" },
          { site: "manhuagui", comicsID: "123" },
        ],
        history: [{ site: "dm5", comicsID: "123" }],
        update: [{ site: "dm5", comicsID: "123", chapterID: "c1" }],
      });
      const rows = shared.snapshotToDbRows(snapshot, { "dm5:m123": 987 });
      rows.series[1].latestChapterIDsByGroup = { single: "c1" };
      const retiredRows = Object.fromEntries(
        cleanupStores.map((store) => [
          store,
          rows[store].map((row) => ({
            ...row,
            seriesKey: `${retiredSite}:123`,
            ...(store === SERIES_STORE
              ? { site: retiredSite, comicsID: "123" }
              : {}),
          })),
        ]),
      );
      const db = await dbModule.openLibraryDb();
      const tx = db.transaction([META_STORE, ...cleanupStores], "readwrite");
      const done = dbModule.transactionDone(tx);
      for (const store of cleanupStores) {
        for (const row of [...rows[store], ...retiredRows[store].slice(0, 1)]) {
          await dbModule.requestToPromise(tx.objectStore(store).put(row));
        }
      }
      await dbModule.requestToPromise(
        tx.objectStore(META_STORE).put({
          key: LIBRARY_META_KEY,
          value: {
            initialized: true,
            version: "4.4.0",
            dbSchemaVersion: LIBRARY_DB_VERSION,
            supportedSiteKeys: ["dm5", "comicbus", "manhuagui"],
          },
        }),
      );
      await dbModule.requestToPromise(
        tx
          .objectStore(READS_STORE)
          .put({ seriesKey: `${retiredSite}:dangling`, chapterID: "c1" }),
      );
      await done;

      await shared.ensureLibraryReady();
      expect(await shared.readRowsFromDb()).toEqual(rows);
      const metaTx = db.transaction([META_STORE], "readonly");
      const metaDone = dbModule.transactionDone(metaTx);
      const nextMeta = await dbModule.requestToPromise<any>(
        metaTx.objectStore(META_STORE).get(LIBRARY_META_KEY),
      );
      await metaDone;
      expect(nextMeta.value.supportedSiteKeys).toEqual([
        "dm5",
        "8comic",
        "manhuagui",
        "baozimh",
        "mycomic",
      ]);
      await shared.ensureLibraryReady();
      expect(await shared.readRowsFromDb()).toEqual(rows);
    },
  );

  it.each(
    ["sf", "comicbus"].flatMap((site) =>
      ["legacy", "snapshot", "dump-v1", "dump-v2"].map((format) => [
        site,
        format,
      ]),
    ),
  )(
    "ignores %s records and references when importing %s",
    async (retiredSite, format) => {
      const retiredHistory = Array.from(
        { length: 50 },
        (_, index) => `${retiredSite}:${index}`,
      );
      const record = {
        title: "Kept",
        lastRead: "c1",
        read: ["c1"],
        chapterList: ["c1"],
        chapters: { c1: { title: "Chapter", href: "chapter-url" } },
      };
      const legacy = {
        dm5: { "123": record },
        [retiredSite]: { "123": { ...record, title: "Retired" } },
        subscribe: [
          { site: retiredSite, comicsID: "123" },
          { site: "dm5", comicsID: "123" },
        ],
        history: [
          ...retiredHistory.map((key) => ({
            site: retiredSite,
            comicsID: key.split(":")[1],
          })),
          { site: "dm5", comicsID: "123" },
        ],
        update: [
          { site: retiredSite, comicsID: "123", chapterID: "c1" },
          { site: "dm5", comicsID: "123", chapterID: "c1" },
        ],
      };
      const snapshot = shared.migrateLibrary(legacy);
      const oldSnapshot = {
        ...snapshot,
        seriesByKey: {
          ...snapshot.seriesByKey,
          [`${retiredSite}:123`]: {
            ...record,
            site: retiredSite,
            comicsID: "123",
          },
        },
        subscriptions: [`${retiredSite}:123`, ...snapshot.subscriptions],
        history: [...retiredHistory, ...snapshot.history],
        updates: [
          { seriesKey: `${retiredSite}:123`, chapterID: "c1" },
          ...snapshot.updates,
        ],
      };
      const dumpRows = dumpCodec.snapshotToRows(snapshot);
      const oldDumpRows = {
        ...dumpRows,
        series: [
          ...dumpRows.series,
          {
            ...dumpRows.series[0],
            site: retiredSite,
            seriesKey: `${retiredSite}:123`,
            comicsID: "123",
          },
        ],
        chapters: [
          ...dumpRows.chapters,
          { ...dumpRows.chapters[0], seriesKey: `${retiredSite}:123` },
        ],
        subscriptions: [
          ...dumpRows.subscriptions,
          { seriesKey: `${retiredSite}:123`, position: 1 },
        ],
        history: [
          ...retiredHistory.map((seriesKey, position) => ({
            seriesKey,
            position,
          })),
          ...dumpRows.history.map((row) => ({ ...row, position: 50 })),
        ],
        updates: [
          ...dumpRows.updates,
          { seriesKey: `${retiredSite}:123`, chapterID: "c1", position: 1 },
        ],
      };
      const compactRows = dumpCodec.snapshotToCompactDumpRows(snapshot);
      const oldCompactRows = {
        ...compactRows,
        series: [
          ...compactRows.series,
          { ...compactRows.series[0], site: retiredSite, comicsID: "123" },
        ],
        subscriptions: [
          { seriesKey: `${retiredSite}:123` },
          ...compactRows.subscriptions,
        ],
        history: [...retiredHistory, ...compactRows.history],
        updates: [
          { seriesKey: `${retiredSite}:123`, chapterID: "c1" },
          ...compactRows.updates,
        ],
      };
      const payload =
        format === "legacy"
          ? legacy
          : format === "snapshot"
            ? oldSnapshot
            : {
                format: "comic-scroller-db-dump",
                formatVersion: format === "dump-v1" ? 1 : 2,
                data: format === "dump-v1" ? oldDumpRows : oldCompactRows,
              };
      await compat.importLibraryDump(payload);
      const feed = await queries.getPopupFeedSnapshot();
      for (const category of [feed.subscribe, feed.history, feed.update]) {
        expect(category).toEqual([
          expect.objectContaining({ site: "dm5", comicsID: "m123" }),
        ]);
      }
      const dump = await compat.exportLibraryDump();
      expect(dump.data.series.map((series) => series.site)).toEqual(["dm5"]);
      expect(dump.data.series[0].read).toEqual(["c1"]);
      expect(JSON.stringify(await shared.readRowsFromDb())).not.toContain(
        `${retiredSite}:`,
      );
    },
  );

  it("fully unsubscribes a series without deleting the same ID at another site", async () => {
    const target = await seedCleanupSeries("dm5", "123", true);
    const other = await seedCleanupSeries("8comic", "123", true);
    const before = await readCleanupRows();
    await expect(
      mutations.unsubscribeSeriesByKey(target, { clearSeriesData: true }),
    ).resolves.toBe(1);
    const after = await readCleanupRows();
    for (const name of cleanupStores) {
      expect(after[name]).toEqual(
        before[name].filter((row) => row.seriesKey === other),
      );
    }
    await expect(queries.getReaderSeriesSyncState(target)).resolves.toEqual({
      exists: false,
      subscribed: false,
    });
  });

  it.each(["manhuagui", "8comic", "baozimh", "mycomic"] as const)(
    "persists %s group checkpoints, detects all groups without replaying updates, and round-trips backup/sync",
    async (site) => {
      const {
        comicsID,
        siteLabel,
        groupIDs,
        seriesURL,
        readerURL,
        cover,
        syncCode,
      } = {
        "8comic": {
          comicsID: "105",
          siteLabel: "8comic",
          groupIDs: ["single", "volume"],
          seriesURL: "https://www.8comic.com/html/105.html",
          readerURL: "https://articles.onemoreplace.tw",
          cover: "https://www.8comic.com/pics/0/105m.jpg",
          syncCode: 4,
        },
        manhuagui: {
          comicsID: "49169",
          siteLabel: "漫畫櫃",
          groupIDs: ["单话", "单行本", "番外篇"],
          seriesURL: "https://www.manhuagui.com/comic/49169/",
          readerURL: "https://www.manhuagui.com",
          cover: "https://cf.mhgui.com/cpic/h/49169.jpg",
          syncCode: 3,
        },
        baozimh: {
          comicsID: "zhongjiedechitianshi-jiyingshe",
          siteLabel: "包子漫畫",
          groupIDs: ["section:0", "section:1"],
          seriesURL:
            "https://www.baozimh.com/comic/zhongjiedechitianshi-jiyingshe",
          readerURL: "https://www.twmanga.com",
          cover:
            "https://static-tw.baozimh.com/cover/zhongjiedechitianshi-jiyingshe.jpg",
          syncCode: 5,
        },
        mycomic: {
          comicsID: "1759",
          siteLabel: "MYCOMIC",
          groupIDs: ["single", "volume", "extra"],
          seriesURL: "https://mycomic.com/comics/1759",
          readerURL: "https://mycomic.com",
          cover: "https://biccam.com/comics/1759-89ffbf.jpg",
          syncCode: 6,
        },
      }[site];
      const { runBackgroundUpdateSummary } = await import("../background");
      const { buildSeriesKey, getChapterGroupCheckpoints } =
        await import("@domain/library");
      const seriesKey = buildSeriesKey(site, comicsID);
      const makeSnapshot = (newChapters: boolean) => {
        const chapterGroups = groupIDs.map((id, index) => ({
          id,
          chapterList: (newChapters ? [2, 1] : [1]).map((number) =>
            site === "8comic"
              ? `online/new-105.html?ch=${index + 1}${number}`
              : site === "baozimh"
                ? `comic/chapter/${comicsID}/${index}_${number - 1}.html`
                : site === "mycomic"
                  ? `chapters/${index + 1}${number}`
                  : `comic/49169/${index + 1}${number}.html`,
          ),
        }));
        const chapterList = chapterGroups.flatMap((group) => group.chapterList);
        return {
          chapterGroups,
          chapterList,
          chapters: Object.fromEntries(
            chapterList.map((id) => [
              id,
              { title: id, href: `${readerURL}/${id}` },
            ]),
          ),
        };
      };
      const initial = makeSnapshot(false);
      await mutations.applyReaderSeriesState(
        site,
        comicsID,
        {
          ...initial,
          title: `${siteLabel} Demo`,
          cover,
          url: seriesURL,
        },
        initial.chapterList[0],
        { chapterGroups: initial.chapterGroups },
      );
      await mutations.setSeriesSubscriptionByKey(seriesKey, true);
      const next = makeSnapshot(true);
      const noop = jest.fn();
      const deps = {
        applyBackgroundSeriesRefresh: mutations.applyBackgroundSeriesRefresh,
        clearNotification: noop,
        createNotification: noop,
        getFetchChapters: () => () => of(next),
        getManifestVersion: () => "4.4.0",
        getRuntimeUrl: (path: string) => path,
        getUpdateCount: queries.getUpdateCount,
        isOnline: () => true,
        keepAlive: noop,
        listBackgroundRefreshCandidates:
          queries.listBackgroundRefreshCandidates,
        markSubscriptionCheckedByKey: mutations.markSubscriptionCheckedByKey,
        moveSeries: mutations.moveSeries,
        openTab: noop,
        reconcileExtensionReleaseState: noop,
        refreshExtensionReleaseState: noop,
        resetLibrary: compat.resetLibrary,
        setBadge: noop,
        setLibraryVersion: compat.setLibraryVersion,
        withBatchedLibrarySignals: shared.withBatchedLibrarySignals,
      };
      // One series updated, with one new reminder per group.
      expect((await runBackgroundUpdateSummary(deps)).updated).toBe(1);
      expect(await queries.getUpdateCount()).toBe(groupIDs.length);
      expect(await runBackgroundUpdateSummary(deps)).toMatchObject({
        checked: 0,
      });
      expect(
        await runBackgroundUpdateSummary(deps, { force: true }),
      ).toMatchObject({ checked: 1, updated: 0 });
      const expectedCheckpoints = getChapterGroupCheckpoints(
        next.chapterGroups,
      );
      expect(await readSeriesGroupCheckpoints(seriesKey)).toEqual(
        expectedCheckpoints,
      );
      await mutations.applyReadProgress(site, comicsID, next.chapterList[0]);
      expect(await readSeriesGroupCheckpoints(seriesKey)).toEqual(
        expectedCheckpoints,
      );
      const feed = await queries.getPopupFeedSnapshot();
      expect(feed.subscribe[0].siteLabel).toBe(siteLabel);
      expect(feed.continueReading?.continueChapterID).toBe(next.chapterList[0]);
      expect(feed.update.map((entry) => entry.updateChapterID)).toEqual(
        next.chapterGroups.slice(1).map((group) => group.chapterList[0]),
      );

      const localSync = await syncPersistence.readLibrarySyncState();
      const wire = syncModel.syncStateToIndexedRows(localSync.state);
      expect(wire[0][0][0]).toBe(syncCode);
      await syncPersistence.applyLibrarySyncState(
        syncModel.syncIndexedRowsToState(wire),
        localSync.subscriptionChecksByKey,
      );
      expect(await readSeriesGroupCheckpoints(seriesKey)).toEqual(
        expectedCheckpoints,
      );

      // A new service-worker module instance must recover checkpoints from IndexedDB.
      (await dbModule.openLibraryDb()).close();
      jest.resetModules();
      queries = await import("./queries");
      shared = await import("./shared");
      dbModule = await import("./db");
      expect(await readSeriesGroupCheckpoints(seriesKey)).toEqual(
        expectedCheckpoints,
      );
      compat = await import("./compat");
      const dump = await compat.exportLibraryDump();
      expect(dump.data.series[0]).toMatchObject({
        latestChapterID: next.chapterList[0],
        latestChapterIDsByGroup: expectedCheckpoints,
      });
      await compat.resetLibrary();
      await compat.importLibraryDump(dump);
      expect((await queries.getSeriesSnapshot(seriesKey))?.chapterList).toEqual(
        next.chapterList,
      );
      expect(await readSeriesGroupCheckpoints(seriesKey)).toEqual(
        expectedCheckpoints,
      );
      expect(
        (await queries.getPopupFeedSnapshot()).subscribe[0].siteLabel,
      ).toBe(siteLabel);
    },
  );

  it("atomically clears subscription and reminders while preserving history and reads", async () => {
    const target = await seedCleanupSeries("dm5", "123", true);
    const before = await readCleanupRows();
    await expect(
      mutations.unsubscribeSeriesByKey(target, { clearSeriesData: false }),
    ).resolves.toBe(0);
    const after = await readCleanupRows();
    for (const name of [
      SERIES_STORE,
      CHAPTERS_STORE,
      READS_STORE,
      HISTORY_STORE,
    ]) {
      expect(after[name]).toEqual(before[name]);
    }
    expect(after[SUBSCRIPTIONS_STORE]).toEqual([]);
    expect(after[UPDATES_STORE]).toEqual([]);
  });

  it("reclaims cache when unsubscribe and reminder dismissal remove the last references", async () => {
    const target = await seedCleanupSeries("dm5", "123", true);
    const db = await dbModule.openLibraryDb();
    const tx = db.transaction([HISTORY_STORE], "readwrite");
    const done = dbModule.transactionDone(tx);
    await dbModule.requestToPromise(
      tx.objectStore(HISTORY_STORE).delete(target),
    );
    await done;
    await mutations.unsubscribeSeriesByKey(target, { clearSeriesData: false });
    const rows = await readCleanupRows();
    for (const name of cleanupStores) expect(rows[name]).toEqual([]);
  });

  it("cleans untracked history, never-tracked series, orphan cache and dangling child rows", async () => {
    const tracked = await seedCleanupSeries("dm5", "123", true);
    const formerlyTracked = await seedCleanupSeries("8comic", "123", true);
    await mutations.setSeriesSubscriptionByKey(formerlyTracked, false);
    await seedCleanupSeries("8comic", "never-tracked");
    const orphan = await seedCleanupSeries("dm5", "orphan");
    const db = await dbModule.openLibraryDb();
    const tx = db.transaction(
      [HISTORY_STORE, UPDATES_STORE, READS_STORE],
      "readwrite",
    );
    const done = dbModule.transactionDone(tx);
    await dbModule.requestToPromise(
      tx.objectStore(HISTORY_STORE).delete(orphan),
    );
    await dbModule.requestToPromise(
      tx.objectStore(UPDATES_STORE).delete([orphan, "c2"]),
    );
    await dbModule.requestToPromise(
      tx
        .objectStore(READS_STORE)
        .put({ seriesKey: "8comic:dangling", chapterID: "c1" }),
    );
    await done;
    const before = await readCleanupRows();

    await expect(mutations.cleanupUnsubscribedSeries()).resolves.toEqual({
      removedSeriesCount: 4,
      updatesCount: 1,
    });
    const after = await readCleanupRows();
    for (const name of cleanupStores) {
      expect(after[name]).toEqual(
        before[name].filter((row) => row.seriesKey === tracked),
      );
    }
    const signalBefore = chromeEnv.getStorageState().librarySignal;
    await expect(mutations.cleanupUnsubscribedSeries()).resolves.toEqual({
      removedSeriesCount: 0,
      updatesCount: 1,
    });
    expect(chromeEnv.getStorageState().librarySignal).toEqual(signalBefore);
  });

  it("dismisses every update and only drops series no list refers to", async () => {
    const tracked = await seedCleanupSeries("dm5", "123", true);
    const inHistory = await seedCleanupSeries("8comic", "123");
    const unlisted = await seedCleanupSeries("dm5", "456");
    await mutations.removeSeriesFromHistory("dm5", "456");
    const before = await readCleanupRows();
    const dismissed = before[UPDATES_STORE].length;
    expect(new Set(before[UPDATES_STORE].map((row) => row.seriesKey))).toEqual(
      new Set([tracked, inHistory, unlisted]),
    );

    await expect(mutations.dismissAllUpdates()).resolves.toBe(dismissed);
    const after = await readCleanupRows();
    expect(after[UPDATES_STORE]).toEqual([]);
    for (const name of cleanupStores) {
      if (name === UPDATES_STORE) continue;
      expect(after[name]).toEqual(
        before[name].filter((row) => row.seriesKey !== unlisted),
      );
    }
    const signal = chromeEnv.getStorageState().librarySignal;
    expect(signal.scopes).toEqual(["updates", "series"]);
    await expect(mutations.dismissAllUpdates()).resolves.toBe(0);
    expect(chromeEnv.getStorageState().librarySignal).toEqual(signal);
  });

  it("keeps every update when dismissing them all fails halfway", async () => {
    await seedCleanupSeries("dm5", "123", true);
    await seedCleanupSeries("8comic", "123");
    await mutations.removeSeriesFromHistory("8comic", "123");
    const before = await readCleanupRows();
    const deleteSpy = jest
      .spyOn(IDBObjectStore.prototype, "delete")
      .mockImplementation(() => {
        throw new Error("simulated failure");
      });
    try {
      await expect(mutations.dismissAllUpdates()).rejects.toThrow(
        "simulated failure",
      );
    } finally {
      deleteSpy.mockRestore();
    }
    expect(await readCleanupRows()).toEqual(before);
  });

  it("preserves a subscription committed before batch cleanup starts", async () => {
    const target = await seedCleanupSeries("8comic", "123");
    const subscribe = mutations.setSeriesSubscriptionByKey(target, true);
    const cleanup = mutations.cleanupUnsubscribedSeries();
    await subscribe;
    await expect(cleanup).resolves.toEqual({
      removedSeriesCount: 0,
      updatesCount: 1,
    });
    await expect(queries.getReaderSeriesSyncState(target)).resolves.toEqual({
      exists: true,
      subscribed: true,
    });
  });

  it("rolls back the whole batch when deletion fails after some rows were removed", async () => {
    await seedCleanupSeries("dm5", "123");
    await seedCleanupSeries("8comic", "123");
    const before = await readCleanupRows();
    const originalDelete = IDBObjectStore.prototype.delete;
    const deleteSpy = jest
      .spyOn(IDBObjectStore.prototype, "delete")
      .mockImplementation(function (this: IDBObjectStore, key) {
        if (this.name === HISTORY_STORE) throw new Error("simulated failure");
        return originalDelete.call(this, key);
      });
    try {
      await expect(mutations.cleanupUnsubscribedSeries()).rejects.toThrow(
        "simulated failure",
      );
    } finally {
      deleteSpy.mockRestore();
    }
    expect(await readCleanupRows()).toEqual(before);
  });

  it("does not recreate deleted data from late progress, metadata or background refresh", async () => {
    const target = await seedCleanupSeries("dm5", "123", true);
    await mutations.unsubscribeSeriesByKey(target, { clearSeriesData: true });
    await mutations.applyReadProgress("dm5", "123", "c2");
    await mutations.applyReaderSeriesState(
      "dm5",
      "123",
      {
        title: "stale",
        chapterList: ["c2"],
        chapters: { c2: { title: "Ch 2", href: "" } },
      },
      "c2",
      { requireExistingSeries: true },
    );
    await mutations.applyBackgroundSeriesRefresh("dm5", "123", {
      chapterList: ["c2"],
      chapters: { c2: { title: "Ch 2", href: "" } },
    });
    const rows = await readCleanupRows();
    for (const name of cleanupStores) expect(rows[name]).toEqual([]);
  });

  it("ignores an in-flight background refresh after unsubscribe while keeping history", async () => {
    const target = await seedCleanupSeries("dm5", "123", true);
    await mutations.unsubscribeSeriesByKey(target, { clearSeriesData: false });
    const before = await readCleanupRows();
    await mutations.applyBackgroundSeriesRefresh("dm5", "123", {
      chapterList: ["new"],
      chapters: { new: { title: "New", href: "" } },
    });
    expect(await readCleanupRows()).toEqual(before);
  });

  describe("background refresh checkpoints", () => {
    const chapters = Object.fromEntries(
      ["m3", "m2", "m1"].map((id) => [
        id,
        { title: id, href: `https://www.dm5.com/${id}/` },
      ]),
    );
    const latest = { chapterList: ["m3", "m2", "m1"], chapters };

    async function seedSubscribedSeries() {
      await mutations.applyReaderSeriesState(
        "dm5",
        "m123",
        {
          title: "Demo",
          url: "https://www.dm5.com/m123/",
          chapterList: ["m1"],
          chapters: { m1: chapters.m1 },
        },
        "m1",
      );
      await mutations.setSeriesSubscriptionByKey("dm5:m123", true);
    }

    it("diffs against the checkpoint the reader advanced during the site fetch", async () => {
      const { runBackgroundUpdateSummary } = await import("../background");
      await seedSubscribedSeries();
      const noop = jest.fn();
      const summary = await runBackgroundUpdateSummary({
        applyBackgroundSeriesRefresh: mutations.applyBackgroundSeriesRefresh,
        clearNotification: noop,
        createNotification: noop,
        // The reader saves the newer chapter list and reads m3 mid-fetch.
        getFetchChapters: () => () =>
          defer(async () => {
            await mutations.applyReaderSeriesState("dm5", "m123", latest, "m3");
            return latest;
          }),
        getManifestVersion: () => "4.4.0",
        getRuntimeUrl: (path: string) => path,
        getUpdateCount: queries.getUpdateCount,
        isOnline: () => true,
        keepAlive: noop,
        listBackgroundRefreshCandidates:
          queries.listBackgroundRefreshCandidates,
        markSubscriptionCheckedByKey: mutations.markSubscriptionCheckedByKey,
        moveSeries: mutations.moveSeries,
        openTab: noop,
        reconcileExtensionReleaseState: noop,
        refreshExtensionReleaseState: noop,
        resetLibrary: compat.resetLibrary,
        setBadge: noop,
        setLibraryVersion: compat.setLibraryVersion,
        withBatchedLibrarySignals: shared.withBatchedLibrarySignals,
      });

      expect(summary).toMatchObject({ checked: 1, updated: 0, errors: 0 });
      expect(await queries.getUpdateCount()).toBe(0);
    });

    it("signals only what a refresh changed", async () => {
      await seedSubscribedSeries();
      const refresh = async (snapshot: typeof latest) => {
        const before = chromeEnv.getStorageState().librarySignal;
        await mutations.applyBackgroundSeriesRefresh("dm5", "m123", snapshot);
        const after = chromeEnv.getStorageState().librarySignal;
        return after.revision === before.revision ? [] : after.scopes;
      };
      const retitled = {
        ...latest,
        chapters: { ...chapters, m2: { ...chapters.m2, title: "Fixed" } },
      };

      await expect(refresh(latest)).resolves.toEqual([
        "series",
        "chapters",
        "updates",
      ]);
      await expect(refresh(latest)).resolves.toEqual([]);
      await expect(refresh(retitled)).resolves.toEqual(["chapters"]);
      expect(
        (await queries.getSeriesSnapshot("dm5:m123"))?.chapters.m2.title,
      ).toBe("Fixed");
    });

    it("rewrites only the chapter rows that differ", async () => {
      await seedSubscribedSeries();
      const readChapterList = async () =>
        (await queries.getSeriesSnapshot("dm5:m123"))?.chapterList;
      const put = jest.spyOn(IDBObjectStore.prototype, "put");
      const remove = jest.spyOn(IDBObjectStore.prototype, "delete");
      const refresh = async (chapterList: string[]) => {
        put.mockClear();
        remove.mockClear();
        await mutations.applyBackgroundSeriesRefresh("dm5", "m123", {
          chapterList,
          chapters,
        });
        const countChapterCalls = (spy: typeof put | typeof remove) =>
          spy.mock.contexts.filter(
            (store) => (store as IDBObjectStore).name === CHAPTERS_STORE,
          ).length;
        return [countChapterCalls(put), countChapterCalls(remove)];
      };
      try {
        await expect(refresh(["m2", "m1"])).resolves.toEqual([2, 0]);
        await expect(refresh(["m2", "m1", "m3"])).resolves.toEqual([1, 0]);
        await expect(readChapterList()).resolves.toEqual(["m2", "m1", "m3"]);
        await expect(refresh(["m2", "m3"])).resolves.toEqual([1, 1]);
        await expect(readChapterList()).resolves.toEqual(["m2", "m3"]);
      } finally {
        put.mockRestore();
        remove.mockRestore();
      }
    });

    it("skips chapters already read when adding reminders", async () => {
      await seedSubscribedSeries();
      await mutations.applyReadProgress("dm5", "m123", "m3");

      await expect(
        mutations.applyBackgroundSeriesRefresh("dm5", "m123", latest),
      ).resolves.toEqual({ updatesCount: 1, addedCount: 1 });
      expect(
        (await queries.getPopupFeedSnapshot()).update.map(
          (entry) => entry.updateChapterID,
        ),
      ).toEqual(["m2"]);
    });
  });

  it("round-trips import, query, mutation, and export against a real IndexedDB", async () => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 1,
      exportedAt: 1,
      dbSchemaVersion: 1,
      data: {
        series: [
          {
            seriesKey: "dm5:m123",
            site: "dm5",
            comicsID: "m123",
            title: "Demo",
            cover: "cover.jpg",
            url: "https://www.dm5.com/m123/",
            lastRead: "m1",
            read: ["m1"],
            updatedAt: 1,
          },
        ],
        chapters: [
          {
            seriesKey: "dm5:m123",
            chapterID: "m2",
            title: "Ch 2",
            href: "https://www.dm5.com/m123/2.html",
            orderIndex: 0,
          },
          {
            seriesKey: "dm5:m123",
            chapterID: "m1",
            title: "Ch 1",
            href: "https://www.dm5.com/m123/1.html",
            orderIndex: 1,
          },
        ],
        subscriptions: [{ seriesKey: "dm5:m123", position: 0 }],
        history: [{ seriesKey: "dm5:m123", position: 0 }],
        updates: [
          {
            seriesKey: "dm5:m123",
            chapterID: "m2",
            createdAt: 2,
            position: 0,
          },
        ],
      },
    });

    const db = await dbModule.openLibraryDb();
    const rawTransaction = db.transaction(
      [SERIES_STORE, READS_STORE, UPDATES_STORE],
      "readonly",
    );
    const rawSeriesRow = await dbModule.requestToPromise(
      rawTransaction.objectStore(SERIES_STORE).get("dm5:m123"),
    );
    const rawReadRows = await dbModule.requestToPromise(
      rawTransaction
        .objectStore(READS_STORE)
        .index("seriesKey")
        .getAll("dm5:m123"),
    );
    const rawUpdateRows = await dbModule.requestToPromise(
      rawTransaction.objectStore(UPDATES_STORE).getAll(),
    );
    await dbModule.transactionDone(rawTransaction);

    expect(rawSeriesRow).toEqual(
      expect.not.objectContaining({
        read: expect.anything(),
      }),
    );
    expect(rawReadRows).toEqual([
      {
        seriesKey: "dm5:m123",
        chapterID: "m1",
      },
    ]);
    expect(rawUpdateRows).toEqual([
      {
        seriesKey: "dm5:m123",
        chapterID: "m2",
        position: 0,
      },
    ]);

    const readerState = await queries.getReaderSeriesState("dm5:m123");
    const feed = await queries.getPopupFeedSnapshot();

    expect(readerState).toEqual({
      series: {
        site: "dm5",
        comicsID: "m123",
        title: "Demo",
        cover: "cover.jpg",
        url: "https://www.dm5.com/m123/",
        chapterList: ["m2", "m1"],
        chapters: {
          m1: {
            title: "Ch 1",
            href: "https://www.dm5.com/m123/1.html",
          },
          m2: {
            title: "Ch 2",
            href: "https://www.dm5.com/m123/2.html",
          },
        },
        lastRead: "m1",
        read: ["m1"],
      },
      subscribed: true,
    });
    expect(feed.update).toHaveLength(1);
    expect(feed.updateCount).toBe(1);
    expect(feed.update[0].updateChapterID).toBe("m2");
    expect(feed.continueReading?.continueChapterID).toBe("m1");

    await mutations.dismissSeriesUpdate("dm5", "m123", "m2");

    expect(await queries.getUpdateCount()).toBe(0);

    const exported = await compat.exportLibraryDump();
    expect(exported.formatVersion).toBe(2);
    expect(exported.data.series).toHaveLength(1);
    expect(exported.data.updates).toEqual([]);
    expect(exported.data.subscriptions).toEqual([{ seriesKey: "dm5:m123" }]);
    expect(exported.data.history).toEqual(["dm5:m123"]);
    expect(exported.data.series[0]).toEqual(
      expect.objectContaining({
        site: "dm5",
        comicsID: "m123",
        lastRead: "m1",
        read: ["m1"],
        chapters: [
          {
            chapterID: "m2",
            title: "Ch 2",
            href: "https://www.dm5.com/m123/2.html",
          },
          {
            chapterID: "m1",
            title: "Ch 1",
            href: "https://www.dm5.com/m123/1.html",
          },
        ],
      }),
    );
  });

  it("stores a late cover without moving the reading position back", async () => {
    const record = {
      title: "Demo",
      url: "https://www.dm5.com/manhua-demo/",
      cover: "old.jpg",
      chapterList: ["m2", "m1"],
      chapters: {
        m1: { title: "Ch 1", href: "https://www.dm5.com/m1/" },
        m2: { title: "Ch 2", href: "https://www.dm5.com/m2/" },
      },
    };
    await mutations.applyReaderSeriesState("dm5", "demo", record, "m1");
    await mutations.applyReadProgress("dm5", "demo", "m2");
    const before = await queries.getReaderSeriesState("dm5:demo");

    await mutations.applySeriesCover("dm5", "demo", "new.jpg");
    await mutations.applySeriesCover("dm5", "demo", "");
    await mutations.applySeriesCover("dm5", "removed", "new.jpg");

    const after = await queries.getReaderSeriesState("dm5:demo");
    expect(before.series?.lastRead).toBe("m2");
    expect(after).toEqual({
      ...before,
      series: { ...before.series, cover: "new.jpg" },
    });
    const removed = await queries.getReaderSeriesState("dm5:removed");
    expect(removed.series).toBeFalsy();
  });

  it("keeps series metadata unchanged during a background chapter refresh", async () => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 1,
      exportedAt: 1,
      dbSchemaVersion: 1,
      data: {
        series: [
          {
            seriesKey: "dm5:m123",
            site: "dm5",
            comicsID: "m123",
            title: "Persisted title",
            cover: "persisted-cover.jpg",
            url: "https://www.dm5.com/manhua-persisted/",
            lastRead: "m1",
            read: ["m1"],
            updatedAt: 1,
          },
        ],
        chapters: [
          {
            seriesKey: "dm5:m123",
            chapterID: "m1",
            title: "Ch 1",
            href: "https://www.dm5.com/m123/1.html",
            orderIndex: 0,
          },
        ],
        subscriptions: [{ seriesKey: "dm5:m123", position: 0 }],
        history: [{ seriesKey: "dm5:m123", position: 0 }],
        updates: [],
      },
    });

    await mutations.applyBackgroundSeriesRefresh("dm5", "m123", {
      chapterList: ["m2", "m1"],
      chapters: {
        m1: {
          title: "Ch 1",
          href: "https://www.dm5.com/m123/1.html",
        },
        m2: {
          title: "Ch 2",
          href: "https://www.dm5.com/m123/2.html",
        },
      },
    });

    const readerState = await queries.getReaderSeriesState("dm5:m123");
    expect(readerState.series).toMatchObject({
      title: "Persisted title",
      cover: "persisted-cover.jpg",
      url: "https://www.dm5.com/manhua-persisted/",
      lastRead: "m1",
      read: ["m1"],
      chapterList: ["m2", "m1"],
    });
  });

  it("imports plain JSON bytes from the manage file picker flow", async () => {
    const payload = {
      format: "comic-scroller-db-dump" as const,
      formatVersion: 1 as const,
      exportedAt: 1,
      dbSchemaVersion: 1,
      data: {
        series: [
          {
            seriesKey: "dm5:m123",
            site: "dm5" as const,
            comicsID: "m123",
            title: "Demo",
            cover: "cover.jpg",
            url: "https://www.dm5.com/m123/",
            lastRead: "m1",
            read: ["m1"],
            updatedAt: 1,
          },
        ],
        chapters: [
          {
            seriesKey: "dm5:m123",
            chapterID: "m1",
            title: "Ch 1",
            href: "https://www.dm5.com/m123/1.html",
            orderIndex: 0,
          },
        ],
        subscriptions: [{ seriesKey: "dm5:m123", position: 0 }],
        history: [{ seriesKey: "dm5:m123", position: 0 }],
        updates: [],
      },
    };

    await compat.importLibraryDump(
      Uint8Array.from(Buffer.from(JSON.stringify(payload), "utf8")).buffer,
    );

    const feed = await queries.getPopupFeedSnapshot();
    expect(feed.subscribe).toHaveLength(1);
    expect(feed.history).toHaveLength(1);
    expect(feed.subscribe[0].title).toBe("Demo");
  });

  it("exports gzip archives that can be imported again", async () => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 1,
      exportedAt: 1,
      dbSchemaVersion: 1,
      data: {
        series: [
          {
            seriesKey: "dm5:m123",
            site: "dm5",
            comicsID: "m123",
            title: "Demo",
            cover: "cover.jpg",
            url: "https://www.dm5.com/m123/",
            lastRead: "m1",
            read: ["m1"],
            updatedAt: 1,
          },
        ],
        chapters: [
          {
            seriesKey: "dm5:m123",
            chapterID: "m1",
            title: "Ch 1",
            href: "https://www.dm5.com/m123/1.html",
            orderIndex: 0,
          },
        ],
        subscriptions: [{ seriesKey: "dm5:m123", position: 0 }],
        history: [{ seriesKey: "dm5:m123", position: 0 }],
        updates: [],
      },
    });

    const archive = await compat.exportLibraryArchive();
    expect(archive.filename).toBe("comic-scroller-library.json.gz");
    expect(archive.blob.type).toBe("application/gzip");
    const archiveBytes = await archive.blob.arrayBuffer();
    expect(new Uint8Array(archiveBytes).slice(0, 2)).toEqual(
      new Uint8Array([0x1f, 0x8b]),
    );

    await compat.resetLibrary();
    await compat.importLibraryDump(archiveBytes);

    const feed = await queries.getPopupFeedSnapshot();
    expect(feed.subscribe).toHaveLength(1);
    expect(feed.history).toHaveLength(1);
    expect(feed.subscribe[0].lastReadTitle).toBe("Ch 1");
  });

  it.each([
    [
      "a future dump version",
      {
        format: "comic-scroller-db-dump",
        formatVersion: 3,
        data: { series: [] },
      },
    ],
    [
      "a dump without its lists",
      { format: "comic-scroller-db-dump", formatVersion: 2, data: {} },
    ],
    ["an unrelated JSON object", { name: "package", version: "1.0.0" }],
    ["a JSON array", []],
  ])("rejects %s without touching the library", async (_, payload) => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 2,
      exportedAt: 1,
      dbSchemaVersion: 7,
      data: {
        series: [
          {
            site: "dm5",
            comicsID: "m123",
            title: "Demo",
            cover: "",
            url: "https://www.dm5.com/m123/",
            lastRead: "",
            chapters: [],
          },
        ],
        subscriptions: [{ seriesKey: "dm5:m123" }],
        history: [],
        updates: [],
      },
    });

    await expect(
      compat.importLibraryDump(
        Uint8Array.from(Buffer.from(JSON.stringify(payload), "utf8")).buffer,
      ),
    ).rejects.toThrow();

    const feed = await queries.getPopupFeedSnapshot();
    expect(feed.subscribe.map((item) => item.title)).toEqual(["Demo"]);
  });

  it.each([
    ["keeps an explicit checkpoint", { latestChapterID: "c1" }, "c1"],
    ["keeps an explicit missing checkpoint", { latestChapterID: "" }, ""],
    ["infers the newest chapter for older dumps", {}, "c2"],
  ])("%s when importing dump v2", async (_, checkpoint, expected) => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 2,
      exportedAt: 1,
      dbSchemaVersion: 7,
      data: {
        series: [
          {
            site: "dm5",
            comicsID: "m123",
            title: "Demo",
            cover: "",
            url: "https://www.dm5.com/m123/",
            lastRead: "",
            chapters: [
              { chapterID: "c2", title: "Ch 2", href: "c2-url" },
              { chapterID: "c1", title: "Ch 1", href: "c1-url" },
            ],
            ...checkpoint,
          },
        ],
        subscriptions: [{ seriesKey: "dm5:m123" }],
        history: [],
        updates: [],
      },
    });

    const rows = await shared.readRowsFromDb();
    expect(rows.series[0].latestChapterID).toBe(expected);
    expect((await compat.exportLibraryDump()).data.series[0]).toMatchObject({
      latestChapterID: expected,
    });
  });

  it("removes only history entries while preserving subscriptions and series data", async () => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 1,
      exportedAt: 1,
      dbSchemaVersion: 1,
      data: {
        series: [
          {
            seriesKey: "dm5:m123",
            site: "dm5",
            comicsID: "m123",
            title: "Demo",
            cover: "cover.jpg",
            url: "https://www.dm5.com/m123/",
            lastRead: "m1",
            read: ["m1"],
            updatedAt: 1,
          },
        ],
        chapters: [
          {
            seriesKey: "dm5:m123",
            chapterID: "m2",
            title: "Ch 2",
            href: "https://www.dm5.com/m123/2.html",
            orderIndex: 0,
          },
          {
            seriesKey: "dm5:m123",
            chapterID: "m1",
            title: "Ch 1",
            href: "https://www.dm5.com/m123/1.html",
            orderIndex: 1,
          },
        ],
        subscriptions: [{ seriesKey: "dm5:m123", position: 0 }],
        history: [{ seriesKey: "dm5:m123", position: 0 }],
        updates: [
          {
            seriesKey: "dm5:m123",
            chapterID: "m2",
            createdAt: 2,
            position: 0,
          },
        ],
      },
    });

    await mutations.removeSeriesFromHistory("dm5", "m123");

    const readerState = await queries.getReaderSeriesState("dm5:m123");
    const feed = await queries.getPopupFeedSnapshot();

    expect(readerState.series?.title).toBe("Demo");
    expect(readerState.subscribed).toBe(true);
    expect(feed.history).toEqual([]);
    expect(feed.subscribe).toHaveLength(1);
    expect(feed.update).toHaveLength(1);
    expect(feed.updateCount).toBe(1);
    expect(feed.continueReading?.category).toBe("subscribe");
  });

  it("prunes orphaned series cache after removing the last history reference", async () => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 1,
      exportedAt: 1,
      dbSchemaVersion: 1,
      data: {
        series: [
          {
            seriesKey: "dm5:m123",
            site: "dm5",
            comicsID: "m123",
            title: "Demo",
            cover: "cover.jpg",
            url: "https://www.dm5.com/m123/",
            lastRead: "m1",
            read: ["m1"],
          },
        ],
        chapters: [
          {
            seriesKey: "dm5:m123",
            chapterID: "m1",
            title: "Ch 1",
            href: "https://www.dm5.com/m123/1.html",
            orderIndex: 0,
          },
        ],
        subscriptions: [],
        history: [{ seriesKey: "dm5:m123", position: 0 }],
        updates: [],
      },
    });

    await mutations.removeSeriesFromHistory("dm5", "m123");

    await expect(queries.getSeriesSnapshot("dm5:m123")).resolves.toBeNull();
    await expect(queries.getPopupFeedSnapshot()).resolves.toEqual({
      update: [],
      updateCount: 0,
      subscribe: [],
      history: [],
      continueReading: null,
    });
  });

  it("prunes orphaned series cache after dismissing the last update", async () => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 1,
      exportedAt: 1,
      dbSchemaVersion: 1,
      data: {
        series: [
          {
            seriesKey: "dm5:m123",
            site: "dm5",
            comicsID: "m123",
            title: "Demo",
            cover: "cover.jpg",
            url: "https://www.dm5.com/m123/",
            lastRead: "",
            read: [],
          },
        ],
        chapters: [
          {
            seriesKey: "dm5:m123",
            chapterID: "m2",
            title: "Ch 2",
            href: "https://www.dm5.com/m123/2.html",
            orderIndex: 0,
          },
        ],
        subscriptions: [],
        history: [],
        updates: [
          {
            seriesKey: "dm5:m123",
            chapterID: "m2",
            createdAt: 2,
            position: 0,
          },
        ],
      },
    });

    await mutations.dismissSeriesUpdate("dm5", "m123", "m2");

    await expect(queries.getUpdateCount()).resolves.toBe(0);
    await expect(queries.getSeriesSnapshot("dm5:m123")).resolves.toBeNull();
  });

  it("prunes orphaned series cache after unsubscribing the last tracked reference", async () => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 1,
      exportedAt: 1,
      dbSchemaVersion: 1,
      data: {
        series: [
          {
            seriesKey: "dm5:m123",
            site: "dm5",
            comicsID: "m123",
            title: "Demo",
            cover: "cover.jpg",
            url: "https://www.dm5.com/m123/",
            lastRead: "",
            read: [],
          },
        ],
        chapters: [
          {
            seriesKey: "dm5:m123",
            chapterID: "m1",
            title: "Ch 1",
            href: "https://www.dm5.com/m123/1.html",
            orderIndex: 0,
          },
        ],
        subscriptions: [{ seriesKey: "dm5:m123", position: 0 }],
        history: [],
        updates: [],
      },
    });

    await mutations.setSeriesSubscriptionByKey("dm5:m123", false);

    await expect(queries.getSeriesSnapshot("dm5:m123")).resolves.toBeNull();
    await expect(queries.getPopupFeedSnapshot()).resolves.toEqual({
      update: [],
      updateCount: 0,
      subscribe: [],
      history: [],
      continueReading: null,
    });
  });

  it("orders background polling subscriptions by the oldest checkedAt first", async () => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 1,
      exportedAt: 1,
      dbSchemaVersion: 1,
      data: {
        series: [
          {
            seriesKey: "dm5:m-oldest",
            site: "dm5",
            comicsID: "m-oldest",
            title: "Oldest",
            cover: "",
            url: "https://www.dm5.com/m-oldest/",
            lastRead: "",
            read: [],
            updatedAt: 1,
          },
          {
            seriesKey: "dm5:m-newest",
            site: "dm5",
            comicsID: "m-newest",
            title: "Newest",
            cover: "",
            url: "https://www.dm5.com/m-newest/",
            lastRead: "",
            read: [],
            updatedAt: 1,
          },
        ],
        chapters: [],
        subscriptions: [
          { seriesKey: "dm5:m-newest", position: 0 },
          { seriesKey: "dm5:m-oldest", position: 1 },
        ],
        history: [],
        updates: [],
      },
    });

    await mutations.markSubscriptionCheckedByKey("dm5:m-newest", 200);
    await mutations.markSubscriptionCheckedByKey("dm5:m-oldest", 100);

    await expect(queries.listBackgroundRefreshCandidates()).resolves.toEqual([
      expect.objectContaining({ seriesKey: "dm5:m-oldest" }),
      expect.objectContaining({ seriesKey: "dm5:m-newest" }),
    ]);

    // A series that is not due must not use up the batch.
    const minute = 60_000;
    await mutations.markSubscriptionCheckedByKey(
      "dm5:m-oldest",
      minute,
      "blocked",
    );
    await mutations.markSubscriptionCheckedByKey(
      "dm5:m-oldest",
      2 * minute,
      "blocked",
    );
    await mutations.markSubscriptionCheckedByKey(
      "dm5:m-newest",
      3 * minute,
      "success",
    );
    const listDue = async (at: number) =>
      (await queries.listBackgroundRefreshCandidates(1, at * minute)).map(
        ({ seriesKey }) => seriesKey,
      );
    await expect(listDue(20)).resolves.toEqual([]);
    await expect(listDue(33)).resolves.toEqual(["dm5:m-newest"]);
    await expect(listDue(62)).resolves.toEqual(["dm5:m-oldest"]);
  });

  it("keeps check results until the next outcome and through rewrites", async () => {
    const seriesKey = "dm5:m123";
    await mutations.applyReaderSeriesState(
      "dm5",
      "m123",
      { title: "Demo", url: "https://www.dm5.com/m123/" },
      "m1",
    );
    await mutations.setSeriesSubscriptionByKey(seriesKey, true);
    const readCheck = async () =>
      (await queries.getPopupFeedSnapshot()).subscribe[0].check;
    expect(await readCheck()).toBeUndefined();

    await mutations.markSubscriptionCheckedByKey(seriesKey, 100, "success");
    expect(await readCheck()).toEqual({ succeededAt: 100 });

    await mutations.markSubscriptionCheckedByKey(seriesKey, 200, "network");
    await mutations.markSubscriptionCheckedByKey(seriesKey, 300, "unavailable");
    // A local problem says nothing about the site.
    await mutations.markSubscriptionCheckedByKey(seriesKey, 400);
    const failed = {
      succeededAt: 100,
      failure: { kind: "unavailable", count: 2 },
    };
    expect(await readCheck()).toEqual(failed);

    const local = await syncPersistence.readLibrarySyncState();
    await syncPersistence.applyLibrarySyncState(
      local.state,
      local.subscriptionChecksByKey,
    );
    expect(await readCheck()).toEqual(failed);
    expect(syncModel.syncStateToIndexedRows(local.state)[1]).toEqual([1]);

    await mutations.markSubscriptionCheckedByKey(seriesKey, 500, "success");
    expect(await readCheck()).toEqual({ succeededAt: 500 });
  });

  it("keeps the stored library when an import fails halfway", async () => {
    await mutations.applyReaderSeriesState(
      "dm5",
      "m123",
      {
        title: "Demo",
        chapterList: ["m1"],
        chapters: { m1: { title: "Ch 1", href: "https://www.dm5.com/m1/" } },
      },
      "m1",
    );
    const dump = await compat.exportLibraryDump();
    const before = await shared.readRowsFromDb();
    const originalPut = IDBObjectStore.prototype.put;
    const put = jest
      .spyOn(IDBObjectStore.prototype, "put")
      .mockImplementation(function (this: IDBObjectStore, ...args) {
        if (this.name === READS_STORE) throw new Error("write failed");
        return originalPut.apply(this, args);
      });
    try {
      await expect(compat.importLibraryDump(dump)).rejects.toThrow(
        "write failed",
      );
    } finally {
      put.mockRestore();
    }
    expect(await shared.readRowsFromDb()).toEqual(before);
  });

  it("restores every update on a new device and names them on its next check", async () => {
    const snapshot = (chapterList: string[]) => ({
      chapterList,
      chapters: Object.fromEntries(
        chapterList.map((chapterID) => [
          chapterID,
          {
            title: `Title ${chapterID}`,
            href: `https://www.dm5.com/${chapterID}/`,
          },
        ]),
      ),
    });
    const allChapters = snapshot(["m5", "m4", "m3", "m2", "m1"]);
    const readUpdates = async () =>
      (await queries.getPopupFeedSnapshot()).update.map((entry) => [
        entry.chapterID,
        entry.updateChapterTitle,
      ]);
    const named = [
      ["m5", "Title m5"],
      ["m4", "Title m4"],
      ["m3", "Title m3"],
      ["m2", "Title m2"],
    ];
    await mutations.applyReaderSeriesState(
      "dm5",
      "m123",
      { title: "Demo", ...snapshot(["m1"]) },
      "m1",
    );
    await mutations.setSeriesSubscriptionByKey("dm5:m123", true);
    await mutations.applyBackgroundSeriesRefresh("dm5", "m123", allChapters);
    expect(await readUpdates()).toEqual(named);

    const local = await syncPersistence.readLibrarySyncState();
    const received = syncModel.syncIndexedRowsToState(
      syncModel.syncStateToIndexedRows(
        syncModel.withoutUpdateDetails(local.state),
      ),
    );
    await syncPersistence.applyLibrarySyncState(
      received,
      local.subscriptionChecksByKey,
    );
    expect(await readUpdates()).toEqual(named);

    await compat.resetLibrary();
    await syncPersistence.applyLibrarySyncState(received, {});
    expect(await readUpdates()).toEqual([
      ["m5", "Title m5"],
      ["m4", ""],
      ["m3", ""],
      ["m2", "Title m2"],
    ]);

    await mutations.applyBackgroundSeriesRefresh("dm5", "m123", allChapters);
    expect(await readUpdates()).toEqual(named);
  });

  it("clears a failed check once the reader loads the series", async () => {
    const seriesKey = "dm5:m123";
    const load = () =>
      mutations.applyReaderSeriesState(
        "dm5",
        "m123",
        { title: "Demo", url: "https://www.dm5.com/m123/" },
        "m1",
      );
    const readCheck = async () =>
      (await queries.getPopupFeedSnapshot()).subscribe[0].check;
    const listDue = async (at: number) =>
      (await queries.listBackgroundRefreshCandidates(1, at)).length;
    await load();
    await mutations.setSeriesSubscriptionByKey(seriesKey, true);
    for (let count = 0; count < 7; count += 1) {
      await mutations.markSubscriptionCheckedByKey(
        seriesKey,
        Date.now(),
        "blocked",
      );
    }
    const inHalfAnHour = Date.now() + 30 * 60_000;
    expect(await listDue(inHalfAnHour)).toBe(0);

    // Reading on from the cache says nothing about the site.
    await mutations.applyReadProgress("dm5", "m123", "m1");
    expect((await readCheck())?.failure).toEqual({ kind: "blocked", count: 7 });

    await expect(load()).resolves.toMatchObject({ subscribed: true });
    expect(await readCheck()).toEqual({ succeededAt: expect.any(Number) });
    expect(chromeEnv.getStorageState().librarySignal.scopes).toContain(
      "subscriptions",
    );
    expect(await listDue(Date.now())).toBe(0);
    expect(await listDue(inHalfAnHour)).toBe(1);

    await load();
    expect(chromeEnv.getStorageState().librarySignal.scopes).not.toContain(
      "subscriptions",
    );
  });

  describe("moving a renamed series", () => {
    const chapter = (id: string) => ({
      title: id,
      href: `https://www.dm5.com/${id}/`,
    });
    const record = (slug: string, chapterList: string[]) => ({
      title: slug,
      url: `https://www.dm5.com/${slug}/`,
      chapterList,
      chapters: Object.fromEntries(chapterList.map((id) => [id, chapter(id)])),
    });
    const target = {
      comicsID: "manhua-new",
      url: "https://www.dm5.com/manhua-new/",
    };
    const latest = ["m5", "m4", "m3", "m2", "m1"];

    beforeEach(async () => {
      // Read m1 and m2 of three chapters, then m4 arrives as an update.
      const old = record("manhua-old", ["m3", "m2", "m1"]);
      await mutations.applyReaderSeriesState("dm5", "manhua-old", old, "m1");
      await mutations.setSeriesSubscriptionByKey("dm5:manhua-old", true);
      await mutations.applyReadProgress("dm5", "manhua-old", "m2");
      await mutations.applyBackgroundSeriesRefresh(
        "dm5",
        "manhua-old",
        record("manhua-old", ["m4", "m3", "m2", "m1"]),
      );
    });

    it("keeps progress, history, updates and the subscription", async () => {
      await expect(
        mutations.moveSeries("dm5:manhua-old", target, latest),
      ).resolves.toBe(true);
      expect(chromeEnv.getStorageState().librarySignal.movedSeries).toEqual({
        from: "dm5:manhua-old",
        to: "dm5:manhua-new",
      });
      await mutations.applyBackgroundSeriesRefresh(
        "dm5",
        "manhua-new",
        record("manhua-new", latest),
      );

      const { series, subscribed } =
        await queries.getReaderSeriesState("dm5:manhua-new");
      expect(subscribed).toBe(true);
      expect(series).toMatchObject({ ...target, lastRead: "m2" });
      expect([...(series?.read || [])].sort()).toEqual(["m1", "m2"]);
      const feed = await queries.getPopupFeedSnapshot();
      expect(feed.subscribe.map((entry) => entry.comicsID)).toEqual([
        "manhua-new",
      ]);
      expect(feed.history.map((entry) => entry.comicsID)).toEqual([
        "manhua-new",
      ]);
      expect(feed.update.map((entry) => entry.updateChapterID)).toEqual([
        "m5",
        "m4",
      ]);
      await expect(
        queries.getReaderSeriesState("dm5:manhua-old"),
      ).resolves.toEqual({ series: null, subscribed: false });
    });

    it("merges with an entry the reader created under the new ID", async () => {
      await mutations.applyReaderSeriesState(
        "dm5",
        "manhua-new",
        record("manhua-new", latest),
        "m5",
      );
      await mutations.moveSeries("dm5:manhua-old", target, latest);
      await mutations.applyBackgroundSeriesRefresh(
        "dm5",
        "manhua-new",
        record("manhua-new", latest),
      );

      const { series } = await queries.getReaderSeriesState("dm5:manhua-new");
      expect(series?.lastRead).toBe("m5");
      expect([...(series?.read || [])].sort()).toEqual(["m1", "m2", "m5"]);
      const feed = await queries.getPopupFeedSnapshot();
      expect(feed.subscribe).toHaveLength(1);
      expect(feed.history).toHaveLength(1);
      expect(feed.update.map((entry) => entry.updateChapterID)).toEqual(["m4"]);
    });

    it("changes nothing when no chapter matches", async () => {
      const before = await queries.getPopupFeedSnapshot();
      await expect(
        mutations.moveSeries("dm5:manhua-old", target, ["m900"]),
      ).resolves.toBe(false);
      await expect(queries.getPopupFeedSnapshot()).resolves.toEqual(before);
    });

    it("is not undone by a sync with the old ID", async () => {
      const remote = (await syncPersistence.readLibrarySyncState()).state;
      const base = syncModel.createLibrarySyncBase(remote);
      await mutations.moveSeries("dm5:manhua-old", target, latest);
      const local = (await syncPersistence.readLibrarySyncState()).state;
      const merged = syncModel.mergeLibrarySyncStates(
        local,
        syncModel.withoutLocallyRemovedItems(remote, local, base),
        "remote",
      );
      expect(merged.subscriptions).toEqual(["dm5:manhua-new"]);
      expect(merged.history).toEqual(["dm5:manhua-new"]);
    });
  });

  it("round-trips subscription polling metadata through dump v2", async () => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 2,
      exportedAt: 1,
      dbSchemaVersion: LIBRARY_DB_VERSION,
      data: {
        series: [
          {
            site: "dm5",
            comicsID: "m-newest",
            title: "Newest",
            cover: "",
            url: "https://www.dm5.com/m-newest/",
            lastRead: "",
            chapters: [],
          },
          {
            site: "dm5",
            comicsID: "m-oldest",
            title: "Oldest",
            cover: "",
            url: "https://www.dm5.com/m-oldest/",
            lastRead: "",
            chapters: [],
          },
        ],
        subscriptions: [
          { seriesKey: "dm5:m-newest", checkedAt: 200 },
          { seriesKey: "dm5:m-oldest", checkedAt: 100 },
        ],
        history: [],
        updates: [],
      },
    });

    await expect(queries.listBackgroundRefreshCandidates()).resolves.toEqual([
      expect.objectContaining({ seriesKey: "dm5:m-oldest" }),
      expect.objectContaining({ seriesKey: "dm5:m-newest" }),
    ]);
    await expect(compat.exportLibraryDump()).resolves.toMatchObject({
      data: {
        subscriptions: [
          { seriesKey: "dm5:m-newest", checkedAt: 200 },
          { seriesKey: "dm5:m-oldest", checkedAt: 100 },
        ],
      },
    });
  });

  it("persists lastRead as a read even when imported data omits read", async () => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 2,
      exportedAt: 1,
      dbSchemaVersion: LIBRARY_DB_VERSION,
      data: {
        series: [
          {
            site: "dm5",
            comicsID: "m123",
            title: "Demo",
            cover: "",
            url: "https://www.dm5.com/m123/",
            lastRead: "m1",
            chapters: [
              {
                chapterID: "m1",
                title: "Ch 1",
                href: "https://www.dm5.com/m1/",
              },
            ],
          },
        ],
        subscriptions: [],
        history: ["dm5:m123"],
        updates: [],
      },
    });

    await expect(
      queries.getReaderSeriesState("dm5:m123"),
    ).resolves.toMatchObject({
      series: {
        lastRead: "m1",
        read: ["m1"],
      },
    });
    const rows = await shared.readRowsFromDb();
    expect(rows.reads).toEqual([{ seriesKey: "dm5:m123", chapterID: "m1" }]);
  });

  it("rejects missing-series subscriptions and removes dangling references", async () => {
    await expect(
      mutations.setSeriesSubscriptionByKey("dm5:missing", true),
    ).resolves.toBe(false);

    const db = await dbModule.openLibraryDb();
    let transaction = db.transaction([SUBSCRIPTIONS_STORE], "readwrite");
    await dbModule.requestToPromise(
      transaction.objectStore(SUBSCRIPTIONS_STORE).put({
        seriesKey: "dm5:missing",
        position: 0,
        checkedAt: 0,
      }),
    );
    await dbModule.transactionDone(transaction);

    await expect(
      mutations.setSeriesSubscriptionByKey("dm5:missing", false),
    ).resolves.toBe(false);

    transaction = db.transaction([SUBSCRIPTIONS_STORE], "readonly");
    const subscriptions = await dbModule.requestToPromise(
      transaction.objectStore(SUBSCRIPTIONS_STORE).getAll(),
    );
    await dbModule.transactionDone(transaction);
    expect(subscriptions).toEqual([]);
  });

  it("reads and applies lightweight sync projections without replacing chapter caches", async () => {
    await compat.importLibraryDump({
      format: "comic-scroller-db-dump",
      formatVersion: 2,
      exportedAt: 1,
      dbSchemaVersion: LIBRARY_DB_VERSION,
      data: {
        series: [
          {
            site: "dm5",
            comicsID: "m123",
            title: "Local Demo",
            cover: "local.jpg",
            url: "https://www.dm5.com/m123/",
            lastRead: "m1",
            read: ["m1", "m0"],
            chapters: [
              {
                chapterID: "m3",
                title: "Ch 3",
                href: "https://www.dm5.com/m3/",
              },
              {
                chapterID: "m2",
                title: "Ch 2",
                href: "https://www.dm5.com/m2/",
              },
              {
                chapterID: "m1",
                title: "Ch 1",
                href: "https://www.dm5.com/m1/",
              },
              {
                chapterID: "m0",
                title: "Ch 0",
                href: "https://www.dm5.com/m0/",
              },
            ],
          },
          {
            site: "dm5",
            comicsID: "orphan",
            title: "Cache only",
            cover: "",
            url: "",
            lastRead: "",
            chapters: [{ chapterID: "cache", title: "Cache", href: "" }],
          },
        ],
        subscriptions: [{ seriesKey: "dm5:m123", checkedAt: 111 }],
        history: ["dm5:m123"],
        updates: [{ seriesKey: "dm5:m123", chapterID: "m2" }],
      },
    });

    const local = await syncPersistence.readLibrarySyncState();
    expect(Object.keys(local.state.seriesByKey)).toEqual(["dm5:m123"]);
    expect(local.state.seriesByKey["dm5:m123"].readChapterIDs).toEqual(["m1"]);
    expect(local.subscriptionChecksByKey).toEqual({
      "dm5:m123": { checkedAt: 111 },
    });
    expect(
      Object.keys(local.state.seriesByKey["dm5:m123"].chapterSummaries),
    ).toEqual(["m3", "m1", "m2"]);
    expect(
      local.state.seriesByKey["dm5:m123"].chapterSummaries,
    ).not.toHaveProperty("m0");

    const mergedState = syncModel.compactLibrarySyncState(
      syncModel.syncWireRowsToState({
        series: [
          {
            site: "dm5",
            comicsID: "m123",
            title: "Remote Demo",
            cover: "remote.jpg",
            url: "https://www.dm5.com/m123/",
            lastRead: "m1",
            read: ["m1"],
            chapters: [
              {
                chapterID: "m4",
                title: "Ch 4",
                href: "https://www.dm5.com/m4/",
              },
              {
                chapterID: "m3",
                title: "Ch 3",
                href: "https://www.dm5.com/m3/",
              },
              {
                chapterID: "m1",
                title: "Ch 1",
                href: "https://www.dm5.com/m1/",
              },
            ],
          },
          {
            site: "8comic",
            comicsID: "77",
            title: "Remote Only",
            cover: "",
            url: "https://www.8comic.com/html/77.html",
            lastRead: "",
            chapters: [
              {
                chapterID: "online/new-77.html?ch=7",
                title: "Ch 7",
                href: "https://articles.onemoreplace.tw/online/new-77.html?ch=7",
              },
            ],
          },
        ],
        subscriptions: [{ seriesKey: "dm5:m123" }, { seriesKey: "8comic:77" }],
        history: ["dm5:m123"],
        updates: [{ seriesKey: "dm5:m123", chapterID: "m4" }],
      }),
    );

    await syncPersistence.applyLibrarySyncState(
      mergedState,
      local.subscriptionChecksByKey,
    );

    const localState = await queries.getReaderSeriesState("dm5:m123");
    expect(localState.series?.chapterList).toEqual([
      "m4",
      "m3",
      "m2",
      "m1",
      "m0",
    ]);
    expect(localState.series?.title).toBe("Remote Demo");
    expect(localState.series?.read).toEqual(
      expect.arrayContaining(["m1", "m0"]),
    );
    await expect(
      queries.getSeriesSnapshot("dm5:orphan"),
    ).resolves.toMatchObject({ title: "Cache only" });
    await expect(
      queries.getReaderSeriesState("8comic:77"),
    ).resolves.toMatchObject({
      series: {
        title: "Remote Only",
        chapterList: ["online/new-77.html?ch=7"],
      },
      subscribed: true,
    });

    const db = await dbModule.openLibraryDb();
    const transaction = db.transaction([SUBSCRIPTIONS_STORE], "readonly");
    const subscriptionRows = await dbModule.requestToPromise<any[]>(
      transaction.objectStore(SUBSCRIPTIONS_STORE).getAll(),
    );
    await dbModule.transactionDone(transaction);
    expect(subscriptionRows).toEqual(
      expect.arrayContaining([
        { seriesKey: "dm5:m123", position: 0, checkedAt: 111 },
        { seriesKey: "8comic:77", position: 1, checkedAt: 0 },
      ]),
    );

    const syncService = await import("./sync");
    chrome.storage.local.set({
      librarySyncState: { enabled: true, deviceId: "integration-device" },
    });
    const remoteItems: Record<string, unknown> = {};
    let failWrite = true;
    const runtime = chrome.runtime as unknown as {
      lastError?: { message: string };
    };
    Object.assign(chrome.storage, {
      sync: {
        get: (
          _keys: unknown,
          callback: (items: Record<string, unknown>) => void,
        ) => callback(remoteItems),
        set: (items: Record<string, unknown>, callback: () => void) => {
          if (failWrite)
            runtime.lastError = { message: "Chrome sync quota exceeded" };
          else Object.assign(remoteItems, items);
          try {
            callback();
          } finally {
            delete runtime.lastError;
          }
        },
        remove: (_keys: string[], callback: () => void) => callback(),
      },
    });
    const rowsBeforeSync = await shared.readRowsFromDb();
    await expect(syncService.syncLibraryNow()).resolves.toMatchObject({
      lastError: "Chrome sync quota exceeded",
    });
    expect(await shared.readRowsFromDb()).toEqual(rowsBeforeSync);
    failWrite = false;
    await expect(syncService.syncLibraryNow()).resolves.toMatchObject({
      lastError: "",
    });
    expect(await shared.readRowsFromDb()).toEqual(rowsBeforeSync);
  });

  it("migrates legacy chrome.storage data into IndexedDB on first repository query", async () => {
    chromeEnv.setStorageState({
      version: "4.0.52",
      history: [{ site: "dm5", comicsID: "123" }],
      subscribe: [{ site: "dm5", comicsID: "123" }],
      update: [{ site: "dm5", comicsID: "123", chapterID: "m2" }],
      dm5: {
        "123": {
          title: "Legacy Demo",
          cover: "legacy.jpg",
          url: "https://www.dm5.com/m123/",
          lastRead: "m1",
          chapterList: ["m2", "m1"],
          chapters: {
            m1: {
              title: "Ch 1",
              href: "https://www.dm5.com/m123/1.html",
            },
            m2: {
              title: "Ch 2",
              href: "https://www.dm5.com/m123/2.html",
            },
          },
          read: ["m1"],
        },
      },
    });

    const feed = await queries.getPopupFeedSnapshot();
    const readerState = await queries.getReaderSeriesState("dm5:m123");

    expect(feed.subscribe).toHaveLength(1);
    expect(feed.history).toHaveLength(1);
    expect(feed.update).toHaveLength(1);
    expect(feed.updateCount).toBe(1);
    expect(readerState.series?.title).toBe("Legacy Demo");
    expect(readerState.subscribed).toBe(true);
    expect(chromeEnv.getStorageState()).toEqual({});
  });

  it("repairs read and polling invariants when upgrading database v6 to v7", async () => {
    await seedLibraryDbV6WithMissingInvariants();

    await expect(
      queries.getReaderSeriesState("dm5:m123"),
    ).resolves.toMatchObject({
      series: {
        chapterList: ["m2", "m1"],
        lastRead: "m1",
        read: ["m1"],
      },
      subscribed: true,
    });

    const rows = await shared.readRowsFromDb();
    // Rebuilding rows must keep stored checkpoints, not re-infer them.
    expect(rows.series[0]).toMatchObject({
      latestChapterID: "m1",
      latestChapterIDsByGroup: { single: "m1" },
    });
    expect(rows.reads).toEqual([{ seriesKey: "dm5:m123", chapterID: "m1" }]);
    expect(rows.subscriptions).toEqual([
      { seriesKey: "dm5:m123", position: 0, checkedAt: 0 },
    ]);
    expect(rows.history).toEqual([{ seriesKey: "dm5:m123", position: 0 }]);
    expect(rows.updates).toEqual([
      { seriesKey: "dm5:m123", chapterID: "m2", position: 0 },
    ]);
  });

  it("upgrades the IndexedDB schema by restoring active ordering indexes and scrubbing obsolete row fields", async () => {
    await seedLegacyLibraryDbV1();

    await expect(queries.getPopupFeedSnapshot()).resolves.toMatchObject({
      subscribe: [
        expect.objectContaining({ comicsID: "m123", title: "Legacy Demo" }),
      ],
    });

    const db = await dbModule.openLibraryDb();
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
    const seriesStore = transaction.objectStore(SERIES_STORE);
    const chaptersStore = transaction.objectStore(CHAPTERS_STORE);
    const readsStore = transaction.objectStore(READS_STORE);
    const subscriptionsStore = transaction.objectStore(SUBSCRIPTIONS_STORE);
    const historyStore = transaction.objectStore(HISTORY_STORE);
    const updatesStore = transaction.objectStore(UPDATES_STORE);

    const [seriesRows, chapterRows, updateRows, metaRow] = await Promise.all([
      dbModule.requestToPromise<any[]>(seriesStore.getAll()),
      dbModule.requestToPromise<any[]>(chaptersStore.getAll()),
      dbModule.requestToPromise<any[]>(updatesStore.getAll()),
      dbModule.requestToPromise<any>(
        db
          .transaction([META_STORE], "readonly")
          .objectStore(META_STORE)
          .get(LIBRARY_META_KEY),
      ),
    ]);

    await dbModule.transactionDone(transaction);

    expect(seriesRows).toEqual([
      expect.objectContaining({
        lastReadTitle: "Ch 1",
        lastReadHref: "https://www.dm5.com/m123/1.html",
        latestChapterID: "m1",
        latestChapterTitle: "Ch 1",
        latestChapterHref: "https://www.dm5.com/m123/1.html",
      }),
    ]);
    expect(seriesRows[0]).not.toHaveProperty("updatedAt");
    expect(chapterRows).toEqual([
      expect.not.objectContaining({ chapter: expect.anything() }),
    ]);
    expect(updateRows).toEqual([
      expect.not.objectContaining({ createdAt: expect.anything() }),
    ]);
    expect(readsStore.indexNames.contains("seriesKey")).toBe(true);
    expect(subscriptionsStore.indexNames.contains("position")).toBe(true);
    expect(subscriptionsStore.indexNames.contains("checkedAtPosition")).toBe(
      true,
    );
    expect(historyStore.indexNames.contains("position")).toBe(true);
    expect(updatesStore.indexNames.contains("position")).toBe(true);
    expect(updatesStore.indexNames.contains("createdAt")).toBe(false);
    expect(metaRow?.value?.dbSchemaVersion).toBe(LIBRARY_DB_VERSION);
  });
});
