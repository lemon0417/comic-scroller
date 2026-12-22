import { IS_DEVELOPMENT_BUILD } from "@utils/buildMode";

import type { ManageFeedTab, ManageTab } from "./types";

export function getManageTabOptions(): ManageTab[] {
  return [
    "updates",
    "following",
    "history",
    "data",
    ...(IS_DEVELOPMENT_BUILD ? ["developer" as const] : []),
  ];
}

type TabConfig = {
  label: string;
  emptyTitle?: string;
  emptyDescription?: string;
};
export const MANAGE_TAB_CONFIG: Record<ManageFeedTab | "data", TabConfig> = {
  updates: {
    label: "更新",
    emptyTitle: "目前沒有更新",
    emptyDescription: "已追蹤作品目前沒有新章節。",
  },
  following: {
    label: "追蹤",
    emptyTitle: "尚未追蹤作品",
    emptyDescription: "在閱讀頁追蹤作品後會顯示於此。",
  },
  history: {
    label: "紀錄",
    emptyTitle: "尚無閱讀紀錄",
    emptyDescription: "開始閱讀後會顯示於此。",
  },
  data: {
    label: "選項",
  },
};

export function getManageTabLabel(tab: ManageTab) {
  if (IS_DEVELOPMENT_BUILD && tab === "developer") return "開發者";
  return tab === "developer" ? "" : MANAGE_TAB_CONFIG[tab].label;
}

export function renderTabLabel(label: string, count?: number) {
  return (
    <span className="manage-tab-label">
      <span>{label}</span>
      {typeof count === "number" ? (
        <span className="manage-tab-count">{count}</span>
      ) : null}
    </span>
  );
}

export function getInitialTab(): ManageTab {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get("tab");
  return getManageTabOptions().includes(tab as ManageTab)
    ? (tab as ManageTab)
    : "following";
}

type ManageCounts = {
  failedFollowingCount: number;
  followingCount: number;
  historyCount: number;
  updateCount: number;
  updatedFollowingCount: number;
  updatedSeriesCount: number;
};

export function getManagePageSummary(tab: ManageTab, counts: ManageCounts) {
  switch (tab) {
    case "updates":
      return `${counts.updatedSeriesCount} 部作品，${counts.updateCount} 個新章節`;
    case "following":
      return [
        `${counts.followingCount} 部作品`,
        counts.updatedFollowingCount > 0
          ? `${counts.updatedFollowingCount} 部有新章節`
          : "",
        counts.failedFollowingCount > 0
          ? `${counts.failedFollowingCount} 部檢查失敗`
          : "",
      ]
        .filter(Boolean)
        .join("，");
    case "history":
      return `${counts.historyCount} 部作品`;
    case "data":
      return "同步、備份與清理";
    default:
      return "";
  }
}
