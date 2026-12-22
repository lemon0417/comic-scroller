import {
  getReportableFailure,
  type SeriesCheckFailureKind,
  type SeriesCheckState,
} from "@domain/library";

import { formatShortTime } from "./syncText";

const FAILURE_TEXT: Record<
  SeriesCheckFailureKind,
  { label: string; description: string }
> = {
  unavailable: {
    label: "可能已下架",
    description: "網站找不到這部作品，可能已下架",
  },
  moved: {
    label: "網址已變更",
    description: "作品換了網址，但無法確認是同一部，請到作品頁確認",
  },
  blocked: {
    label: "網站拒絕存取",
    description: "網站拒絕存取，請到作品頁確認",
  },
  network: { label: "連線失敗", description: "連續多次連不上網站" },
  unreadable: {
    label: "無法讀取",
    description: "無法辨識網站回傳的內容",
  },
};

export function getCheckFailureText(check: SeriesCheckState | undefined) {
  const kind = getReportableFailure(check);
  return kind ? FAILURE_TEXT[kind] : undefined;
}

export function getCheckTimeText(
  check: SeriesCheckState | undefined,
  now?: Date,
) {
  const failed = Boolean(getReportableFailure(check));
  if (!check?.succeededAt) return failed ? "尚未成功檢查" : "等待檢查";
  const time = formatShortTime(check.succeededAt, now);
  return failed ? `上次成功 ${time}` : `上次檢查 ${time}`;
}
