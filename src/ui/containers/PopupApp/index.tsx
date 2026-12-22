import Button from "@components/Button";
import Content from "@components/Content";
import CountBadge from "@components/CountBadge";
import EmptyState from "@components/EmptyState";
import Icon from "@components/Icon";
import LoadingRows from "@components/LoadingRows";
import ReleaseNoticeToast from "@components/ReleaseNoticeToast";
import SeriesCover from "@components/SeriesCover";
import { getNoticeAutoDismissMs, Toast, ToastRegion } from "@components/Toast";
import {
  clearPopupNotice,
  POPUP_UPDATE_LIMIT,
  requestDismissExtensionReleaseNotice,
  requestPopupData,
} from "@domain/actions/popup";
import {
  getPopupUpdateCount,
  getUpdateChapterTitle,
  groupUpdatesBySeries,
  type SeriesUpdateGroup,
} from "@domain/library";
import {
  type PopupViewProps,
  selectPopupView,
} from "@domain/selectors/popupView";
import {
  getLastReadText,
  openContinueReading,
  openUpdateChapter,
} from "@ui/feedEntry";
import { openManagePage } from "@utils/navigation";
import { useEffect, useMemo } from "react";
import { connect } from "react-redux";

function PopupUpdateRow({ group }: { group: SeriesUpdateGroup }) {
  const { earliest, latest } = group;
  return (
    <button
      type="button"
      className="popup-update-row"
      title={`從 ${getUpdateChapterTitle(earliest)} 開始閱讀`}
      onClick={() => openUpdateChapter(earliest)}
    >
      <SeriesCover
        className="popup-update-row__cover"
        cover={latest.cover}
        title={latest.title}
      />
      <span className="popup-update-row__copy">
        <span className="popup-update-row__title">{latest.title}</span>
        <span className="popup-update-row__meta">
          更新到 {getUpdateChapterTitle(latest)}
        </span>
      </span>
      <span className="popup-update-row__site">{latest.siteLabel}</span>
    </button>
  );
}

type PopupAppProps = Pick<
  PopupViewProps,
  | "continueReading"
  | "extensionReleaseNotice"
  | "hydrationStatus"
  | "notice"
  | "update"
  | "updatesTruncated"
> & {
  updateCount?: number;
  clearPopupNotice: typeof clearPopupNotice;
  requestDismissExtensionReleaseNotice: typeof requestDismissExtensionReleaseNotice;
  requestPopupData: typeof requestPopupData;
};

function PopupAppComponent(props: PopupAppProps) {
  const {
    hydrationStatus,
    update,
    updateCount,
    updatesTruncated,
    continueReading,
    extensionReleaseNotice,
    notice,
    clearPopupNotice: clearPopupNoticeProp,
    requestDismissExtensionReleaseNotice:
      requestDismissExtensionReleaseNoticeProp,
    requestPopupData: requestPopupDataProp,
  } = props;
  const displayUpdateCount =
    typeof updateCount === "number"
      ? updateCount
      : getPopupUpdateCount({ update });

  useEffect(() => {
    requestPopupDataProp("popup");
  }, [requestPopupDataProp]);

  const isLoading = hydrationStatus !== "ready";
  const hasFeed = Boolean(continueReading) || update.length > 0;
  const loadFailed = notice?.tone === "error" && !hasFeed;

  const retryHandler = () => {
    clearPopupNoticeProp();
    requestPopupDataProp("popup");
  };

  const updateGroups = useMemo(() => groupUpdatesBySeries(update), [update]);
  const showHero = !isLoading && !loadFailed && continueReading;
  const openLibrary = () => openManagePage("following");

  return (
    <div className="popup-shell">
      {showHero ? (
        <header className="popup-hero">
          <h1 className="sr-only">更新</h1>
          <SeriesCover
            className="popup-hero__cover"
            cover={continueReading.cover}
            title={continueReading.title}
          />
          <div className="popup-hero__copy">
            <h2 className="popup-hero__title">
              <a
                className="popup-hero__link"
                href={continueReading.url}
                target="_blank"
                rel="noreferrer"
              >
                {continueReading.title}
              </a>
            </h2>
            <p className="popup-hero__meta">
              {getLastReadText(continueReading)}
            </p>
            <p className="popup-hero__meta">
              最新 {continueReading.lastChapterTitle}
            </p>
            <div className="popup-hero__actions">
              <Button
                variant="primary"
                className="popup-hero__continue"
                onClick={() => openContinueReading(continueReading)}
              >
                繼續閱讀
              </Button>
              <Button variant="secondary" onClick={openLibrary}>
                書庫
              </Button>
            </div>
          </div>
        </header>
      ) : (
        <header className="popup-header">
          <h1 className="popup-title">更新</h1>
          <Button variant="secondary" onClick={openLibrary}>
            書庫
          </Button>
        </header>
      )}
      <Content variant="popup">
        {isLoading ? (
          <LoadingRows variant="popup" count={5} />
        ) : loadFailed ? (
          <EmptyState
            role="alert"
            title="無法載入書庫"
            description={notice?.message}
            action={
              <Button variant="secondary" onClick={retryHandler}>
                重試
              </Button>
            }
          />
        ) : updateGroups.length > 0 ? (
          <section>
            <div className="popup-section-header">
              <h2 className="popup-section-title">有新章節</h2>
              <CountBadge aria-label={`更新數：${displayUpdateCount}`}>
                共 {displayUpdateCount} 章
              </CountBadge>
            </div>
            {updateGroups.map((group) => (
              <PopupUpdateRow key={group.key} group={group} />
            ))}
            {updatesTruncated ? (
              <p className="popup-note">
                僅顯示最新 {POPUP_UPDATE_LIMIT} 筆，請前往書庫查看全部。
              </p>
            ) : null}
          </section>
        ) : continueReading ? (
          <EmptyState
            title="目前沒有新章節"
            description="可繼續上次閱讀，或前往書庫查看追蹤的作品。"
          />
        ) : (
          <EmptyState title="尚無更新" description="可先到閱讀頁追蹤作品。" />
        )}
      </Content>
      {!isLoading && updateGroups.length > 0 ? (
        <button
          type="button"
          className="popup-footer"
          onClick={() => openManagePage("updates")}
        >
          查看全部更新
          <Icon name="next" size={16} />
        </button>
      ) : null}
      <ToastRegion>
        {extensionReleaseNotice ? (
          <ReleaseNoticeToast
            density="popup"
            notice={extensionReleaseNotice}
            onDismiss={requestDismissExtensionReleaseNoticeProp}
          />
        ) : null}
        {notice && !loadFailed ? (
          <Toast
            key={`${notice.tone}:${notice.message}`}
            tone={notice.tone}
            title={notice.message}
            autoDismissMs={getNoticeAutoDismissMs(notice.tone)}
            onDismiss={clearPopupNoticeProp}
          />
        ) : null}
      </ToastRegion>
    </div>
  );
}

function selectPopupAppView(state: Parameters<typeof selectPopupView>[0]) {
  return {
    ...selectPopupView(state),
    updateCount: getPopupUpdateCount(state.popup.feed),
  };
}

export default connect(selectPopupAppView, {
  clearPopupNotice,
  requestDismissExtensionReleaseNotice,
  requestPopupData,
})(PopupAppComponent);
