import Button from "@components/Button";
import SwitchField from "@components/SwitchField";
import type { LibrarySyncStatus } from "@domain/library";

import { formatSyncTime } from "./syncText";

type ManageDataPanelProps = {
  busy: boolean;
  librarySyncStatus: LibrarySyncStatus;
  onExportClick: () => void;
  onImportClick: () => void;
  onResetClick: () => void;
  onCleanupClick: () => void;
  onSyncNow: () => void;
  onSyncToggle: (enabled: boolean) => void;
};

function formatPayloadSize(bytes?: number) {
  if (!bytes) {
    return "無遠端資料";
  }
  return `${Math.ceil(bytes / 1024)} KiB（${bytes.toLocaleString("zh-TW")} bytes）`;
}

export function ManageDataPanel({
  busy,
  librarySyncStatus,
  onExportClick,
  onImportClick,
  onResetClick,
  onCleanupClick,
  onSyncNow,
  onSyncToggle,
}: ManageDataPanelProps) {
  const syncDisabled = busy || !librarySyncStatus.available;

  return (
    <div className="manage-settings-stack">
      <section className="manage-settings-section">
        <div className="manage-settings-copy">
          <h2 className="manage-section-title">Chrome 同步</h2>
          <p className="manage-section-desc">
            使用 Chrome 帳號同步追蹤、最近 50
            筆閱讀紀錄、最後閱讀位置與更新提醒；完整已讀明細與章節快取只保留在本機。
          </p>
          <p className="manage-section-desc">
            使用同步的所有裝置都需要更新擴充功能，才能讀取新的同步資料。
          </p>
        </div>
        <div className="manage-settings-controls">
          <SwitchField
            id="manage-library-sync-toggle"
            label="同步精簡書庫"
            description={`上次同步：${formatSyncTime(librarySyncStatus.lastSyncedAt)}`}
            checked={librarySyncStatus.enabled}
            disabled={syncDisabled}
            onToggle={() => onSyncToggle(!librarySyncStatus.enabled)}
          />
          {librarySyncStatus.lastError ? (
            <p
              role="alert"
              className="manage-sync-message text-comic-danger-text"
            >
              {librarySyncStatus.lastError}
            </p>
          ) : null}
          {!librarySyncStatus.available ? (
            <p role="status" className="manage-sync-message">
              目前無法存取 Chrome Sync，請確認 extension storage
              權限與瀏覽器環境。
            </p>
          ) : null}
          <div className="manage-settings-actions">
            <Button
              variant="secondary"
              disabled={syncDisabled || !librarySyncStatus.enabled}
              onClick={onSyncNow}
            >
              立即同步
            </Button>
          </div>
          <details
            className="manage-sync-disclosure"
            open={Boolean(librarySyncStatus.lastError)}
          >
            <summary>同步詳細資料</summary>
            <dl className="manage-sync-details">
              <dt>遠端更新</dt>
              <dd>{formatSyncTime(librarySyncStatus.remoteUpdatedAt)}</dd>
              <dt>上次成功的原始資料大小</dt>
              <dd>{formatPayloadSize(librarySyncStatus.payloadBytes)}</dd>
              <dt>上次成功的同步儲存大小</dt>
              <dd>{formatPayloadSize(librarySyncStatus.storageBytes)}</dd>
              {librarySyncStatus.pendingPayloadBytes !== undefined ? (
                <>
                  <dt>本次失敗的原始資料大小</dt>
                  <dd>
                    {formatPayloadSize(librarySyncStatus.pendingPayloadBytes)}
                  </dd>
                </>
              ) : null}
              {librarySyncStatus.pendingStorageBytes !== undefined ? (
                <>
                  <dt>本次失敗的同步儲存大小</dt>
                  <dd>
                    {formatPayloadSize(librarySyncStatus.pendingStorageBytes)}
                  </dd>
                </>
              ) : null}
              {librarySyncStatus.quotaBytes !== undefined ? (
                <>
                  <dt>同步儲存上限</dt>
                  <dd>{formatPayloadSize(librarySyncStatus.quotaBytes)}</dd>
                </>
              ) : null}
            </dl>
          </details>
        </div>
      </section>
      <section className="manage-settings-section">
        <div className="manage-settings-copy">
          <h2 className="manage-section-title">備份</h2>
          <p className="manage-section-desc">匯出整份書庫，或從備份檔還原。</p>
        </div>
        <div className="manage-settings-controls">
          <div className="manage-settings-actions">
            <Button variant="secondary" disabled={busy} onClick={onExportClick}>
              匯出設定
            </Button>
            <Button variant="secondary" disabled={busy} onClick={onImportClick}>
              匯入設定
            </Button>
          </div>
        </div>
      </section>
      <section className="manage-settings-section">
        <div className="manage-settings-copy">
          <h2 className="manage-section-title">清理未追蹤作品</h2>
          <p className="manage-section-desc">
            清除未追蹤作品的閱讀紀錄、更新提醒與快取；已追蹤作品會保留。
          </p>
        </div>
        <div className="manage-settings-controls">
          <div className="manage-settings-actions">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={onCleanupClick}
            >
              清理未追蹤作品
            </Button>
          </div>
        </div>
      </section>
      <section className="manage-settings-section">
        <div className="manage-settings-copy">
          <h2 className="manage-section-title">重置資料</h2>
          <p className="manage-section-desc">
            刪除更新、追蹤、閱讀紀錄與作品快取。
          </p>
        </div>
        <div className="manage-settings-controls">
          <div className="manage-settings-actions">
            <Button variant="danger" disabled={busy} onClick={onResetClick}>
              重置資料
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
