import {
  createByteStream,
  decodeUtf8,
  encodeUtf8,
  readStreamToArrayBuffer,
} from "./byteStreams";
import { openLibraryDb, requestToPromise, transactionDone } from "./db";
import {
  getDumpSeriesCheckpointsByKey,
  isLibraryDumpV1,
  isLibraryDumpV2,
  LIBRARY_DUMP_FORMAT,
  migrateCompactDump,
  migrateDump,
  snapshotToCompactDumpRows,
} from "./dumpCodec";
import type { LibraryDumpV2 } from "./schema";
import {
  createEmptyLibrarySnapshot,
  getExtensionVersion,
  LEGACY_STORAGE_KEYS,
  LIBRARY_DB_VERSION,
  LIBRARY_META_KEY,
  LIBRARY_SCHEMA_VERSION,
  META_STORE,
  SITE_KEYS,
} from "./schema";
import {
  ensureLibraryReady,
  getSeriesCheckpointsByKey,
  getSubscriptionCheckedAtByKey,
  migrateLibrary,
  persistSnapshot,
  readRowsFromDb,
  rowsToSnapshot,
} from "./shared";

async function loadLibrary() {
  await ensureLibraryReady();
  const rows = await readRowsFromDb();
  return {
    snapshot: rowsToSnapshot(rows),
    subscriptionCheckedAtByKey: getSubscriptionCheckedAtByKey(
      rows.subscriptions,
    ),
    seriesCheckpointsByKey: getSeriesCheckpointsByKey(rows.series),
  };
}

function hasGzipMagic(bytes: Uint8Array) {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

function toUint8Array(raw: unknown) {
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  const tag = Object.prototype.toString.call(raw);
  if (tag === "[object ArrayBuffer]" || tag === "[object SharedArrayBuffer]") {
    return new Uint8Array(raw as ArrayBufferLike);
  }
  return null;
}

async function decodeJsonText(bytes: Uint8Array) {
  return JSON.parse(decodeUtf8(bytes).replace(/^\uFEFF/, ""));
}

async function gzipJson(text: string) {
  if (typeof CompressionStream !== "function") {
    return {
      blob: new Blob([text], { type: "application/json" }),
      filename: "comic-scroller-library.json",
    };
  }

  const compressed = await readStreamToArrayBuffer(
    createByteStream(encodeUtf8(text)).pipeThrough(
      new CompressionStream("gzip"),
    ),
  );

  return {
    blob: new Blob([compressed], { type: "application/gzip" }),
    filename: "comic-scroller-library.json.gz",
  };
}

async function decodeImportPayload(raw: unknown) {
  if (typeof raw === "string") {
    return JSON.parse(raw);
  }

  if (raw instanceof Blob) {
    return decodeImportPayload(await raw.arrayBuffer());
  }

  const bytes = toUint8Array(raw);
  if (!bytes) {
    return raw;
  }

  if (hasGzipMagic(bytes)) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("Gzip import is not supported in this environment.");
    }

    const decompressed = await readStreamToArrayBuffer(
      createByteStream(Uint8Array.from(bytes)).pipeThrough(
        new DecompressionStream("gzip"),
      ),
    );
    return decodeJsonText(new Uint8Array(decompressed));
  }

  return decodeJsonText(bytes);
}

export async function resetLibrary() {
  await ensureLibraryReady();
  const initial = createEmptyLibrarySnapshot();
  return persistSnapshot(initial, {
    cleanupLegacy: true,
    emitSignal: true,
    signalSource: "resetLibrary",
    scopes: ["series", "chapters", "subscriptions", "history", "updates"],
  });
}

export async function exportLibraryDump(): Promise<LibraryDumpV2> {
  const { snapshot, subscriptionCheckedAtByKey, seriesCheckpointsByKey } =
    await loadLibrary();
  return {
    format: LIBRARY_DUMP_FORMAT,
    formatVersion: 2,
    exportedAt: Date.now(),
    dbSchemaVersion: LIBRARY_DB_VERSION,
    data: snapshotToCompactDumpRows(
      snapshot,
      subscriptionCheckedAtByKey,
      seriesCheckpointsByKey,
    ),
  };
}

export async function exportLibraryArchive() {
  const dump = await exportLibraryDump();
  return gzipJson(JSON.stringify(dump));
}

// Legacy keys that carry library data; version markers alone do not.
const LEGACY_DATA_KEYS = [
  ...LEGACY_STORAGE_KEYS.filter(
    (key) => key !== "version" && key !== "schemaVersion",
  ),
  ...SITE_KEYS,
];

// Import replaces the whole library, so anything not positively recognized
// must be rejected instead of migrating into an empty snapshot.
function assertImportableLibrary(parsed: unknown) {
  if (isLibraryDumpV2(parsed) || isLibraryDumpV1(parsed)) return;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("無法辨識的備份檔。");
  }
  if ((parsed as Record<string, unknown>).format === LIBRARY_DUMP_FORMAT) {
    throw new Error("備份檔版本不受支援或內容不完整，請更新 Comic Scroller。");
  }
  if (!LEGACY_DATA_KEYS.some((key) => Object.hasOwn(parsed, key))) {
    throw new Error("無法辨識的備份檔。");
  }
}

export async function importLibraryDump(raw: unknown) {
  const parsed = await decodeImportPayload(raw);
  assertImportableLibrary(parsed);
  const dump =
    isLibraryDumpV2(parsed) || isLibraryDumpV1(parsed) ? parsed : null;
  const snapshot = isLibraryDumpV2(parsed)
    ? migrateCompactDump(parsed)
    : isLibraryDumpV1(parsed)
      ? migrateDump(parsed)
      : migrateLibrary(parsed);
  return persistSnapshot(snapshot, {
    cleanupLegacy: true,
    emitSignal: true,
    signalSource: "importLibrary",
    scopes: ["series", "chapters", "subscriptions", "history", "updates"],
    seriesKeys: Object.keys(snapshot.seriesByKey || {}),
    subscriptionCheckedAtByKey: dump
      ? getSubscriptionCheckedAtByKey(dump.data.subscriptions)
      : {},
    seriesCheckpointsByKey: dump
      ? getDumpSeriesCheckpointsByKey(dump.data.series)
      : {},
  });
}

export async function setLibraryVersion(version: string) {
  await ensureLibraryReady();
  const db = await openLibraryDb();
  const transaction = db.transaction([META_STORE], "readwrite");
  const done = transactionDone(transaction);
  const metaStore = transaction.objectStore(META_STORE);
  const existing = (await requestToPromise<
    | {
        key: string;
        value: {
          initialized?: boolean;
          version?: string;
          schemaVersion?: number;
          dbSchemaVersion?: number;
          updatedAt?: number;
        };
      }
    | undefined
  >(metaStore.get(LIBRARY_META_KEY))) || {
    key: LIBRARY_META_KEY,
    value: {
      initialized: true,
      version: getExtensionVersion(),
      schemaVersion: LIBRARY_SCHEMA_VERSION,
      dbSchemaVersion: LIBRARY_DB_VERSION,
      updatedAt: Date.now(),
    },
  };
  await requestToPromise(
    metaStore.put({
      key: LIBRARY_META_KEY,
      value: {
        ...existing.value,
        initialized: true,
        version,
        updatedAt: Date.now(),
      },
    }),
  );
  await done;
}
