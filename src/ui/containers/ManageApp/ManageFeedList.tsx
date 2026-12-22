import EmptyState from "@components/EmptyState";
import LoadingRows from "@components/LoadingRows";
import type { requestRemoveCard } from "@domain/actions/popup";
import type { PopupFeedEntry, SeriesUpdateGroup } from "@domain/library";
import type { FollowingView } from "@domain/uiPreferences";

import { ManageFollowingCovers } from "./ManageFollowingCovers";
import { ManageSeriesList } from "./ManageSeriesList";
import { ManageUpdateList } from "./ManageUpdateList";
import { MANAGE_TAB_CONFIG } from "./tabs";
import type { ManageFeedTab } from "./types";

type ManageFeedListProps = {
  busy: boolean;
  /** Series in the tab before search and filters. */
  totalCount: number;
  rows: PopupFeedEntry[];
  updateGroups: SeriesUpdateGroup[];
  updatesByKey: ReadonlyMap<string, SeriesUpdateGroup>;
  isLoading: boolean;
  isSearching: boolean;
  followingFilter: string;
  followingView: FollowingView;
  searchKey: string;
  selectedTab: ManageFeedTab;
  onRemoveCard: typeof requestRemoveCard;
  onRequestAbandonSeries: (item: PopupFeedEntry) => void;
  onRequestHistoryRemoval: (item: PopupFeedEntry) => void;
};

export function ManageFeedList({
  busy,
  totalCount,
  rows,
  updateGroups,
  updatesByKey,
  isLoading,
  isSearching,
  followingFilter,
  followingView,
  searchKey,
  selectedTab,
  onRemoveCard,
  onRequestAbandonSeries,
  onRequestHistoryRemoval,
}: ManageFeedListProps) {
  if (isLoading) {
    return <LoadingRows count={5} />;
  }

  if (totalCount === 0) {
    const config = MANAGE_TAB_CONFIG[selectedTab];
    return (
      <EmptyState
        title={config.emptyTitle || ""}
        description={config.emptyDescription || ""}
      />
    );
  }

  const visibleCount =
    selectedTab === "updates" ? updateGroups.length : rows.length;
  if (visibleCount === 0) {
    return (
      <EmptyState
        title="找不到符合的作品"
        description={
          isSearching
            ? "請用作品名或作品 ID 搜尋。"
            : "這個篩選條件目前沒有作品。"
        }
      />
    );
  }

  if (selectedTab === "updates") {
    return (
      <ManageUpdateList
        busy={busy}
        groups={updateGroups}
        searchKey={searchKey}
        onRemoveCard={onRemoveCard}
      />
    );
  }

  if (selectedTab === "following" && followingView === "covers") {
    return (
      <ManageFollowingCovers
        busy={busy}
        rows={rows}
        updatesByKey={updatesByKey}
        onRequestAbandonSeries={onRequestAbandonSeries}
      />
    );
  }

  const isFollowing = selectedTab === "following";
  return (
    <ManageSeriesList
      // Separate lists: each tab starts at its own top.
      key={selectedTab}
      busy={busy}
      listKey={`${selectedTab}:${isFollowing ? followingFilter : ""}:${searchKey}`}
      showChecks={isFollowing}
      removeLabel={isFollowing ? "取消追蹤" : "移除紀錄"}
      rows={rows}
      updatesByKey={updatesByKey}
      onRequestRemoval={
        isFollowing ? onRequestAbandonSeries : onRequestHistoryRemoval
      }
    />
  );
}
