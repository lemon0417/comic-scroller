import Button from "@components/Button";
import Content from "@components/Content";
import Icon from "@components/Icon";
import ReleaseNoticeToast from "@components/ReleaseNoticeToast";
import Tabs, { getTabPanelProps } from "@components/Tabs";
import { getNoticeAutoDismissMs, Toast, ToastRegion } from "@components/Toast";
import {
  clearExportConfig,
  clearPopupNotice,
  requestCleanupUnsubscribedSeries,
  requestDismissAllUpdates,
  requestDismissExtensionReleaseNotice,
  requestExportConfig,
  requestImportConfig,
  requestPopupData,
  requestRemoveCard,
  requestResetConfig,
  requestSetLibrarySyncEnabled,
  requestSyncLibraryNow,
  setFollowingView,
} from "@domain/actions/popup";
import {
  createEmptyLibrarySyncStatus,
  groupUpdatesBySeries,
  type PopupFeedEntry,
} from "@domain/library";
import {
  type PopupViewProps,
  selectPopupView,
} from "@domain/selectors/popupView";
import { DEFAULT_FOLLOWING_VIEW } from "@domain/uiPreferences";
import { IS_DEVELOPMENT_BUILD } from "@utils/buildMode";
import type { ChangeEventHandler } from "react";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { connect } from "react-redux";

import {
  filterFollowingRows,
  FOLLOWING_FILTER_ALL,
  FOLLOWING_FILTER_FAILED,
  FOLLOWING_FILTER_UPDATED,
  getFollowingFilterOptions,
} from "./filters";
import { ManageConfirmDialog } from "./ManageConfirmDialog";
import { ManageDataPanel } from "./ManageDataPanel";
import ManageDeveloperPanel from "./ManageDeveloperPanel";
import { ManageFeedList } from "./ManageFeedList";
import { matchesManageSearchQuery, normalizeManageSearchQuery } from "./search";
import { getSyncSummary } from "./syncText";
import {
  getInitialTab,
  getManagePageSummary,
  getManageTabLabel,
  getManageTabOptions,
  renderTabLabel,
} from "./tabs";
import type { ManageDialogState, ManageFeedTab, ManageTab } from "./types";

type ManageAppProps = PopupViewProps & {
  requestCleanupUnsubscribedSeries: typeof requestCleanupUnsubscribedSeries;
  clearExportConfig: typeof clearExportConfig;
  clearPopupNotice: typeof clearPopupNotice;
  requestDismissAllUpdates: typeof requestDismissAllUpdates;
  requestDismissExtensionReleaseNotice: typeof requestDismissExtensionReleaseNotice;
  requestExportConfig: typeof requestExportConfig;
  requestImportConfig: typeof requestImportConfig;
  requestPopupData: typeof requestPopupData;
  requestRemoveCard: typeof requestRemoveCard;
  requestResetConfig: typeof requestResetConfig;
  requestSetLibrarySyncEnabled: typeof requestSetLibrarySyncEnabled;
  requestSyncLibraryNow: typeof requestSyncLibraryNow;
  setFollowingView: typeof setFollowingView;
};

function ManageAppComponent(props: ManageAppProps) {
  const {
    hydrationStatus,
    activeAction,
    developerCheckRunning = false,
    notice,
    extensionReleaseNotice,
    exportUrl,
    exportFilename,
    librarySyncStatus = createEmptyLibrarySyncStatus(),
    update,
    subscribe,
    history,
    followingView = DEFAULT_FOLLOWING_VIEW,
    requestDismissExtensionReleaseNotice:
      requestDismissExtensionReleaseNoticeProp,
    requestPopupData: requestPopupDataProp,
    requestExportConfig: requestExportConfigProp,
    requestImportConfig: requestImportConfigProp,
    requestResetConfig: requestResetConfigProp,
    requestCleanupUnsubscribedSeries: requestCleanupUnsubscribedSeriesProp,
    requestDismissAllUpdates: requestDismissAllUpdatesProp,
    requestSetLibrarySyncEnabled: requestSetLibrarySyncEnabledProp = () =>
      undefined,
    requestSyncLibraryNow: requestSyncLibraryNowProp = () => undefined,
    requestRemoveCard: requestRemoveCardProp,
    setFollowingView: setFollowingViewProp = () => undefined,
    clearExportConfig: clearExportConfigProp,
    clearPopupNotice: clearPopupNoticeProp,
  } = props;

  const tabsId = useId();
  const [selectedTab, setSelectedTab] = useState<ManageTab>(getInitialTab);
  const [dialogState, setDialogState] = useState<ManageDialogState>({
    kind: "closed",
  });
  const [localError, setLocalError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState(FOLLOWING_FILTER_ALL);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const normalizedSearchQuery = useMemo(
    () => normalizeManageSearchQuery(deferredSearchQuery),
    [deferredSearchQuery],
  );
  const downloadRef = useRef<HTMLAnchorElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    requestPopupDataProp("manage");
  }, [requestPopupDataProp]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set("tab", selectedTab);
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, "", nextUrl);
  }, [selectedTab]);

  useEffect(() => {
    if (!exportUrl) return;
    const link = downloadRef.current;
    if (!link) return;
    link.href = exportUrl;
    link.download = exportFilename || "comic-scroller-library.json.gz";
    link.click();
    window.URL.revokeObjectURL(exportUrl);
    clearExportConfigProp();
  }, [clearExportConfigProp, exportFilename, exportUrl]);

  const busy = activeAction !== null || developerCheckRunning;
  const isLoading = hydrationStatus !== "ready";
  const isDataTab = selectedTab === "data";
  const isDeveloperTab = IS_DEVELOPMENT_BUILD && selectedTab === "developer";
  const isSettingsTab = isDataTab || isDeveloperTab;
  const tabCounts: Partial<Record<ManageTab, number>> = {
    updates: update.length,
    following: subscribe.length,
    history: history.length,
  };

  const updateGroups = useMemo(() => groupUpdatesBySeries(update), [update]);
  const updatesByKey = useMemo(
    () => new Map(updateGroups.map((group) => [group.key, group])),
    [updateGroups],
  );
  const filterOptions = useMemo(
    () => getFollowingFilterOptions(subscribe),
    [subscribe],
  );
  // The last series of a site can be removed while its filter is selected.
  const followingFilter = filterOptions.some(
    (option) => option.value === selectedFilter,
  )
    ? selectedFilter
    : FOLLOWING_FILTER_ALL;

  const visibleGroups = useMemo(
    () =>
      updateGroups.filter((group) =>
        matchesManageSearchQuery(group.latest, normalizedSearchQuery),
      ),
    [normalizedSearchQuery, updateGroups],
  );
  const visibleRows = useMemo(() => {
    const rows =
      selectedTab === "following"
        ? filterFollowingRows(subscribe, followingFilter, updatesByKey)
        : history;
    return rows.filter((item) =>
      matchesManageSearchQuery(item, normalizedSearchQuery),
    );
  }, [
    followingFilter,
    history,
    normalizedSearchQuery,
    selectedTab,
    subscribe,
    updatesByKey,
  ]);

  const isUpdatesTab = selectedTab === "updates";
  const isFollowingTab = selectedTab === "following";
  const totalCount = isUpdatesTab
    ? updateGroups.length
    : isFollowingTab
      ? subscribe.length
      : history.length;
  const visibleCount = isUpdatesTab ? visibleGroups.length : visibleRows.length;
  const isSearching = normalizedSearchQuery.length > 0;
  const updatedFollowingCount = useMemo(
    () =>
      filterFollowingRows(subscribe, FOLLOWING_FILTER_UPDATED, updatesByKey)
        .length,
    [subscribe, updatesByKey],
  );
  const failedFollowingCount = useMemo(
    () =>
      filterFollowingRows(subscribe, FOLLOWING_FILTER_FAILED, updatesByKey)
        .length,
    [subscribe, updatesByKey],
  );
  const pageSummary = getManagePageSummary(selectedTab, {
    failedFollowingCount,
    followingCount: subscribe.length,
    historyCount: history.length,
    updateCount: update.length,
    updatedSeriesCount: updateGroups.length,
    updatedFollowingCount,
  });
  const actionNotice = localError
    ? { tone: "error" as const, message: localError }
    : notice;

  const handleSearchQueryChange: ChangeEventHandler<HTMLInputElement> =
    useCallback((event) => {
      setSearchQuery(event.currentTarget.value);
    }, []);

  const handleFileChange: ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.currentTarget.files?.item(0);
    if (!file) return;
    const input = event.currentTarget;

    void file
      .arrayBuffer()
      .then((raw) => {
        setLocalError("");
        clearPopupNoticeProp();
        requestImportConfigProp(raw);
      })
      .catch(() => {
        setLocalError("目前無法讀取設定檔。");
      })
      .finally(() => {
        input.value = "";
      });
  };

  const closeDialog = useCallback(() => {
    if (busy) {
      return;
    }
    setDialogState({ kind: "closed" });
  }, [busy]);

  const openResetDialog = useCallback(() => {
    setDialogState({ kind: "reset" });
  }, []);

  const openHistoryRemovalDialog = useCallback((item: PopupFeedEntry) => {
    setDialogState({
      kind: "history",
      item,
    });
  }, []);

  const openAbandonSeriesDialog = useCallback((item: PopupFeedEntry) => {
    setDialogState({
      kind: "subscribe",
      item,
      clearSeriesData: true,
    });
  }, []);

  const handleSubscribeClearSeriesDataChange = useCallback(
    (checked: boolean) => {
      setDialogState((currentState) =>
        currentState.kind === "subscribe"
          ? {
              ...currentState,
              clearSeriesData: checked,
            }
          : currentState,
      );
    },
    [],
  );

  const handleDialogConfirm = useCallback(() => {
    if (busy || dialogState.kind === "closed") {
      return;
    }

    setLocalError("");
    clearPopupNoticeProp();

    if (dialogState.kind === "cleanup") {
      requestCleanupUnsubscribedSeriesProp();
      setDialogState({ kind: "closed" });
      return;
    }

    if (dialogState.kind === "dismissAll") {
      requestDismissAllUpdatesProp();
      setDialogState({ kind: "closed" });
      return;
    }

    if (dialogState.kind === "reset") {
      requestResetConfigProp();
      setDialogState({ kind: "closed" });
      return;
    }

    if (dialogState.kind === "history") {
      requestRemoveCardProp({
        category: "history",
        index: dialogState.item.index,
        comicsID: dialogState.item.comicsID,
        site: dialogState.item.site,
      });
      setDialogState({ kind: "closed" });
      return;
    }

    requestRemoveCardProp({
      category: "subscribe",
      index: dialogState.item.index,
      comicsID: dialogState.item.comicsID,
      site: dialogState.item.site,
      clearSeriesData: dialogState.clearSeriesData,
    });
    setDialogState({ kind: "closed" });
  }, [
    busy,
    clearPopupNoticeProp,
    dialogState,
    requestRemoveCardProp,
    requestResetConfigProp,
    requestCleanupUnsubscribedSeriesProp,
    requestDismissAllUpdatesProp,
  ]);

  const handleExportClick = useCallback(() => {
    setLocalError("");
    clearPopupNoticeProp();
    requestExportConfigProp();
  }, [clearPopupNoticeProp, requestExportConfigProp]);

  const handleSyncToggle = useCallback(
    (enabled: boolean) => {
      setLocalError("");
      clearPopupNoticeProp();
      requestSetLibrarySyncEnabledProp(enabled);
    },
    [clearPopupNoticeProp, requestSetLibrarySyncEnabledProp],
  );

  const handleSyncNow = useCallback(() => {
    setLocalError("");
    clearPopupNoticeProp();
    requestSyncLibraryNowProp();
  }, [clearPopupNoticeProp, requestSyncLibraryNowProp]);

  return (
    <div className="manage-shell">
      <div className="manage-sidebar">
        <p className="manage-brand">書庫</p>
        <Tabs
          id={tabsId}
          value={selectedTab}
          onValueChange={(value) => setSelectedTab(value as ManageTab)}
        >
          <Tabs.List ariaLabel="書庫分類">
            {getManageTabOptions().map((tab) => (
              <Tabs.Trigger key={tab} value={tab}>
                {renderTabLabel(getManageTabLabel(tab), tabCounts[tab])}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </Tabs>
        {isLoading ? null : (
          <button
            type="button"
            className="manage-sync-status"
            onClick={() => setSelectedTab("data")}
          >
            <Icon name="sync" size={16} />
            {getSyncSummary(librarySyncStatus)}
          </button>
        )}
      </div>

      <Content
        {...getTabPanelProps(tabsId, selectedTab)}
        variant="manage"
        className={isSettingsTab ? "overflow-y-auto" : "overflow-hidden"}
      >
        <header className="manage-header">
          <div className="manage-header__copy">
            <h1 className="manage-title">{getManageTabLabel(selectedTab)}</h1>
            {isLoading && !isSettingsTab ? null : (
              <p className="manage-subtitle">{pageSummary}</p>
            )}
          </div>
          {isSettingsTab ? null : (
            <div className="manage-tools">
              {isSearching ? (
                <span className="manage-search-count" aria-live="polite">
                  {visibleCount} / {totalCount}
                </span>
              ) : null}
              <label className="ds-search manage-search">
                <Icon name="search" />
                <span className="sr-only">搜尋作品名或 ID</span>
                <input
                  type="search"
                  className="ds-search__input"
                  placeholder="搜尋作品名或 ID"
                  value={searchQuery}
                  disabled={isLoading}
                  onChange={handleSearchQueryChange}
                />
              </label>
              {/* It ignores the search, so it is not offered during one. */}
              {isUpdatesTab && !isLoading && !isSearching && update.length ? (
                <Button
                  variant="secondary"
                  className="flex-none whitespace-nowrap"
                  disabled={busy}
                  onClick={() => setDialogState({ kind: "dismissAll" })}
                >
                  略過所有更新
                </Button>
              ) : null}
              {isFollowingTab ? (
                <div
                  className="manage-view-toggle"
                  role="group"
                  aria-label="顯示方式"
                >
                  <button
                    type="button"
                    className="manage-view-toggle__button"
                    aria-label="封面"
                    aria-pressed={followingView === "covers"}
                    onClick={() => setFollowingViewProp("covers")}
                  >
                    <Icon name="covers" />
                  </button>
                  <button
                    type="button"
                    className="manage-view-toggle__button"
                    aria-label="清單"
                    aria-pressed={followingView === "list"}
                    onClick={() => setFollowingViewProp("list")}
                  >
                    <Icon name="list" />
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </header>
        {isDataTab ? (
          <ManageDataPanel
            busy={busy}
            librarySyncStatus={librarySyncStatus}
            onExportClick={handleExportClick}
            onImportClick={() => fileInputRef.current?.click()}
            onResetClick={openResetDialog}
            onCleanupClick={() => setDialogState({ kind: "cleanup" })}
            onSyncNow={handleSyncNow}
            onSyncToggle={handleSyncToggle}
          />
        ) : // Test the imported flag here, not only `isDeveloperTab`: the
        // bundler folds it at bundle time and drops the panel module from
        // release builds (checked by `verify-build-features`).
        IS_DEVELOPMENT_BUILD && isDeveloperTab ? (
          <ManageDeveloperPanel busy={busy} />
        ) : (
          <div className="manage-list-layout">
            {isFollowingTab && !isLoading && subscribe.length > 0 ? (
              <div
                className="manage-filters"
                role="group"
                aria-label="篩選追蹤作品"
              >
                {filterOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className="manage-filter"
                    aria-pressed={option.value === followingFilter}
                    onClick={() => setSelectedFilter(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            ) : null}
            <ManageFeedList
              busy={busy}
              totalCount={totalCount}
              rows={visibleRows}
              updateGroups={visibleGroups}
              updatesByKey={updatesByKey}
              isLoading={isLoading}
              isSearching={isSearching}
              followingFilter={followingFilter}
              followingView={followingView}
              searchKey={normalizedSearchQuery}
              selectedTab={selectedTab as ManageFeedTab}
              onRemoveCard={requestRemoveCardProp}
              onRequestAbandonSeries={openAbandonSeriesDialog}
              onRequestHistoryRemoval={openHistoryRemovalDialog}
            />
          </div>
        )}
      </Content>
      <a ref={downloadRef} className="hidden">
        匯出設定
      </a>
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={handleFileChange}
      />
      <ManageConfirmDialog
        busy={busy}
        dialogState={dialogState}
        updateCount={update.length}
        updatedSeriesCount={updateGroups.length}
        onClearSeriesDataChange={handleSubscribeClearSeriesDataChange}
        onClose={closeDialog}
        onConfirm={handleDialogConfirm}
      />
      <ToastRegion>
        {extensionReleaseNotice ? (
          <ReleaseNoticeToast
            density="manage"
            notice={extensionReleaseNotice}
            onDismiss={requestDismissExtensionReleaseNoticeProp}
          />
        ) : null}
        {actionNotice ? (
          <Toast
            key={`${actionNotice.tone}:${actionNotice.message}`}
            tone={actionNotice.tone}
            title={actionNotice.message}
            autoDismissMs={getNoticeAutoDismissMs(actionNotice.tone)}
            onDismiss={
              localError ? () => setLocalError("") : clearPopupNoticeProp
            }
          />
        ) : null}
      </ToastRegion>
    </div>
  );
}

export default connect(selectPopupView, {
  requestCleanupUnsubscribedSeries,
  requestDismissAllUpdates,
  clearExportConfig,
  clearPopupNotice,
  requestDismissExtensionReleaseNotice,
  requestExportConfig,
  requestImportConfig,
  requestPopupData,
  requestRemoveCard,
  requestResetConfig,
  requestSetLibrarySyncEnabled,
  requestSyncLibraryNow,
  setFollowingView,
})(ManageAppComponent);
