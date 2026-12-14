import Content from "@components/Content";
import ReleaseNoticeToast from "@components/ReleaseNoticeToast";
import Tabs, { getTabPanelProps } from "@components/Tabs";
import { getNoticeAutoDismissMs, Toast, ToastRegion } from "@components/Toast";
import {
  clearExportConfig,
  clearPopupNotice,
  requestCleanupUnsubscribedSeries,
  requestDismissExtensionReleaseNotice,
  requestExportConfig,
  requestImportConfig,
  requestPopupData,
  requestRemoveCard,
  requestResetConfig,
  requestSetLibrarySyncEnabled,
  requestSyncLibraryNow,
} from "@domain/actions/popup";
import {
  createEmptyLibrarySyncStatus,
  type PopupFeedEntry,
} from "@domain/library";
import {
  type PopupViewProps,
  selectPopupView,
} from "@domain/selectors/popupView";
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

import { ManageConfirmDialog } from "./ManageConfirmDialog";
import { ManageDataPanel } from "./ManageDataPanel";
import ManageDeveloperPanel from "./ManageDeveloperPanel";
import { ManageFeedList } from "./ManageFeedList";
import { matchesManageSearchQuery, normalizeManageSearchQuery } from "./search";
import {
  getInitialTab,
  getManageTabLabel,
  getManageTabOptions,
  getRowsForManageTab,
  renderTabLabel,
} from "./tabs";
import type { ManageDialogState, ManageFeedTab, ManageTab } from "./types";

type ManageAppProps = PopupViewProps & {
  requestCleanupUnsubscribedSeries: typeof requestCleanupUnsubscribedSeries;
  clearExportConfig: typeof clearExportConfig;
  clearPopupNotice: typeof clearPopupNotice;
  requestDismissExtensionReleaseNotice: typeof requestDismissExtensionReleaseNotice;
  requestExportConfig: typeof requestExportConfig;
  requestImportConfig: typeof requestImportConfig;
  requestPopupData: typeof requestPopupData;
  requestRemoveCard: typeof requestRemoveCard;
  requestResetConfig: typeof requestResetConfig;
  requestSetLibrarySyncEnabled: typeof requestSetLibrarySyncEnabled;
  requestSyncLibraryNow: typeof requestSyncLibraryNow;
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
    requestDismissExtensionReleaseNotice:
      requestDismissExtensionReleaseNoticeProp,
    requestPopupData: requestPopupDataProp,
    requestExportConfig: requestExportConfigProp,
    requestImportConfig: requestImportConfigProp,
    requestResetConfig: requestResetConfigProp,
    requestCleanupUnsubscribedSeries: requestCleanupUnsubscribedSeriesProp,
    requestSetLibrarySyncEnabled: requestSetLibrarySyncEnabledProp = () =>
      undefined,
    requestSyncLibraryNow: requestSyncLibraryNowProp = () => undefined,
    requestRemoveCard: requestRemoveCardProp,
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

  const currentRows = useMemo(
    () =>
      getRowsForManageTab(selectedTab, {
        updates: update,
        following: subscribe,
        history,
      }),
    [history, selectedTab, subscribe, update],
  );

  const filteredRows = useMemo(() => {
    if (!normalizedSearchQuery) {
      return currentRows;
    }
    return currentRows.filter((item) =>
      matchesManageSearchQuery(item, normalizedSearchQuery),
    );
  }, [currentRows, normalizedSearchQuery]);

  const isSearching = normalizedSearchQuery.length > 0;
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
      <header className="manage-topbar">
        <h1 className="manage-title">書庫</h1>
      </header>

      <Tabs
        id={tabsId}
        value={selectedTab}
        onValueChange={(value) => setSelectedTab(value as ManageTab)}
      >
        <Tabs.List
          ariaLabel="書庫分類"
          variant="manage"
          className="manage-tabbar"
        >
          {getManageTabOptions().map((tab) => (
            <Tabs.Trigger
              key={tab}
              variant="manage"
              className="manage-tab"
              value={tab}
            >
              {renderTabLabel(getManageTabLabel(tab), tabCounts[tab])}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs>

      <Content
        {...getTabPanelProps(tabsId, selectedTab)}
        variant="manage"
        className={`manage-content ${
          isSettingsTab ? "overflow-y-auto" : "overflow-hidden"
        }`}
      >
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
            <div className="manage-search-row">
              <label className="manage-search-field">
                <span className="sr-only">搜尋作品名或 ID</span>
                <input
                  type="search"
                  className="manage-search-input"
                  placeholder="搜尋作品名或 ID"
                  value={searchQuery}
                  disabled={isLoading}
                  onChange={handleSearchQueryChange}
                />
              </label>
              <div className="manage-search-count" aria-live="polite">
                {isSearching
                  ? `${filteredRows.length} / ${currentRows.length}`
                  : `${currentRows.length} 筆`}
              </div>
            </div>
            <ManageFeedList
              busy={busy}
              currentRows={currentRows}
              filteredRows={filteredRows}
              isLoading={isLoading}
              isSearching={isSearching}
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
})(ManageAppComponent);
