import type { LibrarySyncStatus } from "@domain/library";

export function formatSyncTime(timestamp?: number) {
  if (!timestamp) {
    return "尚未同步";
  }
  return new Date(timestamp).toLocaleString("zh-TW", {
    hour12: false,
  });
}

/** Short time for the sidebar: the date is dropped for today. */
export function formatShortTime(timestamp: number, now = new Date()) {
  const date = new Date(timestamp);
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
  return date.toDateString() === now.toDateString()
    ? `今天 ${time}`
    : `${date.getMonth() + 1}/${date.getDate()} ${time}`;
}

export function getSyncSummary(status: LibrarySyncStatus) {
  if (!status.available) return "無法使用 Chrome 同步";
  if (!status.enabled) return "Chrome 同步未開啟";
  if (status.lastError) return "同步失敗";
  if (!status.lastSyncedAt) return "尚未同步";
  return `已同步，${formatShortTime(status.lastSyncedAt)}`;
}
