import Icon from "@components/Icon";
import IconButton from "@components/IconButton";
import { Toast, ToastRegion } from "@components/Toast";
import UnsubscribeSeriesDialog from "@components/UnsubscribeSeriesDialog";
import ChapterList from "@containers/ChapterList";
import ImageContainer from "@containers/ImageContainer";
import {
  adjustReaderImageScale,
  clearReaderSubscriptionNotice,
  fetchChapter,
  navigateChapter,
  requestUnsubscribeSeries,
  resetReaderImageScale,
  setReaderBackground,
  setReaderZoomTarget,
  toggleSubscribe,
} from "@domain/actions/reader";
import {
  type ComicsState,
  getReaderZoomScaleForTarget,
  type ReaderZoomTarget,
} from "@domain/reducers/comics";
import {
  DEFAULT_READER_BACKGROUND,
  READER_BACKGROUNDS,
  type ReaderBackground,
} from "@domain/uiPreferences";
import {
  getReaderHeaderHeight,
  getReaderImageScalePercent,
  READER_IMAGE_SCALE_MAX,
  READER_IMAGE_SCALE_MIN,
  READER_IMAGE_SCALE_STEP,
} from "@domain/utils/readerLayout";
import { devLog } from "@utils/devLog";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { connect } from "react-redux";

type AppStateProps = {
  innerWidth: number;
  chapterList: string[];
  chapterNowIndex: number;
  chapterTitle: string;
  comicsID: string;
  nextable: boolean;
  prevable: boolean;
  seriesKey: string;
  site: string;
  subscribe: boolean;
  subscriptionPending: boolean;
  subscriptionNotice: string;
  persistenceInvalidated: boolean;
  title: string;
  url: string;
  canDecreaseReaderZoom: boolean;
  canIncreaseReaderZoom: boolean;
  canUseSelectedReaderZoom: boolean;
  readerZoomPercent: number;
  readerZoomTarget: ReaderZoomTarget;
  readerBackground: ReaderBackground;
};

type AppDispatchProps = {
  clearReaderSubscriptionNotice: typeof clearReaderSubscriptionNotice;
  adjustReaderImageScale: typeof adjustReaderImageScale;
  fetchChapter: typeof fetchChapter;
  navigateChapter: typeof navigateChapter;
  resetReaderImageScale: typeof resetReaderImageScale;
  setReaderBackground: typeof setReaderBackground;
  setReaderZoomTarget: typeof setReaderZoomTarget;
  toggleSubscribe: typeof toggleSubscribe;
  requestUnsubscribeSeries: typeof requestUnsubscribeSeries;
};

type AppOwnProps = {
  /** Chapter ID from the reader page URL; fetched once on mount. */
  initialChapter?: string;
};

type AppProps = AppOwnProps & AppStateProps & AppDispatchProps;

const READER_BACKGROUND_LABELS: Record<ReaderBackground, string> = {
  white: "白",
  gray: "灰",
  black: "黑",
};

const READER_DISPLAY_SETTINGS_ID = "reader-display-settings";

function App(props: AppProps) {
  const hasFetchedInitialChapterRef = useRef(false);
  const displayTriggerRef = useRef<HTMLButtonElement | null>(null);
  const displayPopoverRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(() =>
    Boolean(document.fullscreenElement),
  );
  const [showChapterList, setShowChapterList] = useState(false);
  const [showDisplaySettings, setShowDisplaySettings] = useState(false);
  const [unsubscribeDialog, setUnsubscribeDialog] = useState<{
    seriesKey: string;
    title: string;
    clearSeriesData: boolean;
  } | null>(null);
  const {
    innerWidth = 0,
    chapterList,
    chapterNowIndex,
    chapterTitle,
    comicsID,
    adjustReaderImageScale: adjustReaderImageScaleProp = () => undefined,
    canDecreaseReaderZoom = true,
    canIncreaseReaderZoom = true,
    canUseSelectedReaderZoom = false,
    fetchChapter: fetchChapterProp,
    initialChapter = "",
    navigateChapter: navigateChapterProp,
    nextable,
    prevable,
    readerZoomPercent = 100,
    readerZoomTarget = "all",
    readerBackground = DEFAULT_READER_BACKGROUND,
    resetReaderImageScale: resetReaderImageScaleProp = () => undefined,
    seriesKey,
    site,
    setReaderBackground: setReaderBackgroundProp = () => undefined,
    setReaderZoomTarget: setReaderZoomTargetProp = () => undefined,
    subscribe,
    subscriptionPending = false,
    subscriptionNotice = "",
    persistenceInvalidated = false,
    clearReaderSubscriptionNotice: clearReaderSubscriptionNoticeProp,
    requestUnsubscribeSeries: requestUnsubscribeSeriesProp,
    title,
    toggleSubscribe: toggleSubscribeProp,
    url,
  } = props;

  useEffect(() => {
    if (hasFetchedInitialChapterRef.current) {
      return;
    }
    hasFetchedInitialChapterRef.current = true;

    devLog("reader:mount", {
      chapter: initialChapter,
      propsSite: site,
      propsComicsID: comicsID,
      propsSeriesKey: seriesKey,
    });
    if (initialChapter && fetchChapterProp) {
      fetchChapterProp(initialChapter);
    }
  }, [comicsID, fetchChapterProp, initialChapter, seriesKey, site]);

  useEffect(() => {
    const body = document.body;
    if (!(body instanceof HTMLElement)) {
      return;
    }
    if (showChapterList) {
      body.style.overflowY = "hidden";
    } else {
      body.style.removeProperty("overflow-y");
    }
    return () => {
      body.style.removeProperty("overflow-y");
    };
  }, [showChapterList]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  const closeDisplaySettings = useCallback(() => {
    setShowDisplaySettings(false);
    displayTriggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!showDisplaySettings) {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.preventDefault();
      closeDisplaySettings();
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (
        displayPopoverRef.current?.contains(target) ||
        displayTriggerRef.current?.contains(target)
      ) {
        return;
      }
      setShowDisplaySettings(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [closeDisplaySettings, showDisplaySettings]);

  const showChapterListHandler = useCallback(() => {
    setShowDisplaySettings(false);
    setShowChapterList((prevState) => !prevState);
  }, []);

  const prevChapterHandler = useCallback(() => {
    const index = chapterNowIndex + 1;
    navigateChapterProp(index);
  }, [chapterNowIndex, navigateChapterProp]);

  const nextChapterHandler = useCallback(() => {
    const index = chapterNowIndex - 1;
    navigateChapterProp(index);
  }, [chapterNowIndex, navigateChapterProp]);

  const subscribeHandler = useCallback(() => {
    if (subscriptionPending || persistenceInvalidated) return;
    if (subscribe) {
      setUnsubscribeDialog({ seriesKey, title, clearSeriesData: true });
      return;
    }
    toggleSubscribeProp();
  }, [
    persistenceInvalidated,
    seriesKey,
    subscribe,
    subscriptionPending,
    title,
    toggleSubscribeProp,
  ]);

  const fullscreenHandler = useCallback(() => {
    if (document.fullscreenElement) {
      if (typeof document.exitFullscreen !== "function") {
        return;
      }
      void document.exitFullscreen().catch((error: unknown) => {
        devLog("reader:fullscreen-exit-failed", error);
      });
      return;
    }

    if (typeof document.documentElement.requestFullscreen !== "function") {
      return;
    }

    void document.documentElement
      .requestFullscreen()
      .catch((error: unknown) => {
        devLog("reader:fullscreen-enter-failed", error);
      });
  }, []);

  const setAllZoomTargetHandler = useCallback(() => {
    setReaderZoomTargetProp("all");
  }, [setReaderZoomTargetProp]);

  const setSelectedZoomTargetHandler = useCallback(() => {
    setReaderZoomTargetProp("selected");
  }, [setReaderZoomTargetProp]);

  const decreaseZoomHandler = useCallback(() => {
    adjustReaderImageScaleProp(-READER_IMAGE_SCALE_STEP);
  }, [adjustReaderImageScaleProp]);

  const increaseZoomHandler = useCallback(() => {
    adjustReaderImageScaleProp(READER_IMAGE_SCALE_STEP);
  }, [adjustReaderImageScaleProp]);

  const resetZoomHandler = useCallback(() => {
    resetReaderImageScaleProp(readerZoomTarget);
  }, [readerZoomTarget, resetReaderImageScaleProp]);

  const toggleDisplaySettingsHandler = useCallback(() => {
    setShowDisplaySettings((prevState) => !prevState);
  }, []);

  return (
    <div
      className="reader-shell"
      data-background={readerBackground}
      data-compact={innerWidth > 0 && innerWidth < 640}
      style={
        {
          "--cs-reader-header-height": `${getReaderHeaderHeight(innerWidth)}px`,
        } as CSSProperties
      }
    >
      <header className="reader-toolbar">
        <div className="reader-info">
          <button
            type="button"
            className="reader-tool reader-tool--chapters"
            aria-label="開啟章節列表"
            aria-haspopup="dialog"
            aria-expanded={showChapterList}
            onClick={showChapterListHandler}
          >
            <Icon name="chapters" size={20} />
            <span>章節</span>
          </button>
          <div className="reader-title">
            <a
              className="reader-title-link"
              target="_blank"
              rel="noreferrer"
              href={url}
            >{`${title}`}</a>
            <span className="reader-chapter-title">
              {chapterList.length > 0 ? chapterTitle : "載入中..."}
            </span>
          </div>
        </div>
        <div className="reader-actions">
          <button
            type="button"
            className="reader-tool"
            aria-label="上一章"
            disabled={!prevable}
            onClick={prevChapterHandler}
          >
            <Icon name="previous" />
            <span className="reader-tool__label">上一章</span>
          </button>
          <button
            type="button"
            className="reader-tool"
            aria-label="下一章"
            disabled={!nextable}
            onClick={nextChapterHandler}
          >
            <span className="reader-tool__label">下一章</span>
            <Icon name="next" />
          </button>
          <button
            type="button"
            className="reader-tool"
            ref={displayTriggerRef}
            aria-controls={READER_DISPLAY_SETTINGS_ID}
            aria-expanded={showDisplaySettings}
            onClick={toggleDisplaySettingsHandler}
          >
            顯示 {readerZoomPercent}%
          </button>
          {showDisplaySettings ? (
            <div
              ref={displayPopoverRef}
              id={READER_DISPLAY_SETTINGS_ID}
              className="reader-display-popover"
              role="group"
              aria-label="顯示設定"
            >
              <div className="reader-display-popover__heading">
                <span>圖片大小</span>
                <IconButton
                  ariaLabel="關閉顯示設定"
                  onClickHandler={closeDisplaySettings}
                >
                  <Icon name="close" />
                </IconButton>
              </div>
              <div
                className="reader-display-popover__controls"
                role="toolbar"
                aria-label="圖片縮放工具"
              >
                <button
                  type="button"
                  className="reader-option"
                  aria-pressed={readerZoomTarget === "all"}
                  onClick={setAllZoomTargetHandler}
                >
                  全部
                </button>
                <button
                  type="button"
                  className="reader-option"
                  aria-pressed={readerZoomTarget === "selected"}
                  disabled={!canUseSelectedReaderZoom}
                  onClick={setSelectedZoomTargetHandler}
                >
                  本頁
                </button>
                <button
                  type="button"
                  className="reader-option"
                  aria-label="縮小圖片"
                  disabled={!canDecreaseReaderZoom}
                  onClick={decreaseZoomHandler}
                >
                  <Icon name="minus" />
                </button>
                <button
                  type="button"
                  className="reader-option reader-option--value"
                  aria-label={`重設圖片縮放，目前 ${readerZoomPercent}%`}
                  title="重設為 100%"
                  onClick={resetZoomHandler}
                >
                  {readerZoomPercent}%
                </button>
                <button
                  type="button"
                  className="reader-option"
                  aria-label="放大圖片"
                  disabled={!canIncreaseReaderZoom}
                  onClick={increaseZoomHandler}
                >
                  <Icon name="plus" />
                </button>
              </div>
              <div className="reader-display-popover__heading">閱讀背景</div>
              <div
                className="reader-display-popover__controls"
                role="group"
                aria-label="閱讀背景"
              >
                {READER_BACKGROUNDS.map((background) => (
                  <button
                    key={background}
                    type="button"
                    className={`reader-swatch reader-swatch--${background}`}
                    aria-pressed={readerBackground === background}
                    onClick={() => setReaderBackgroundProp(background)}
                  >
                    {READER_BACKGROUND_LABELS[background]}
                  </button>
                ))}
              </div>
            </div>
          ) : undefined}
          <button
            type="button"
            className="reader-tool"
            aria-label={subscribe ? "已追蹤，取消追蹤" : "追蹤作品"}
            disabled={
              chapterTitle === "" ||
              subscriptionPending ||
              persistenceInvalidated
            }
            onClick={subscribeHandler}
          >
            <span className={subscribe ? "text-comic-accent" : undefined}>
              <Icon name="bookmark" filled={subscribe} />
            </span>
            <span className="reader-tool__label">
              {subscribe ? "已追蹤" : "追蹤"}
            </span>
          </button>
          <button
            type="button"
            className="reader-tool"
            aria-label={isFullscreen ? "離開全螢幕" : "進入全螢幕"}
            onClick={fullscreenHandler}
          >
            <Icon
              name={isFullscreen ? "fullscreen-exit" : "fullscreen"}
              size={20}
            />
          </button>
        </div>
      </header>
      <ImageContainer />
      <ChapterList
        show={showChapterList}
        showChapterListHandler={showChapterListHandler}
      />
      <UnsubscribeSeriesDialog
        open={
          unsubscribeDialog !== null &&
          unsubscribeDialog.seriesKey === seriesKey &&
          subscribe
        }
        title={unsubscribeDialog?.title || ""}
        clearSeriesData={unsubscribeDialog?.clearSeriesData ?? true}
        busy={subscriptionPending}
        onClearSeriesDataChange={(checked) =>
          setUnsubscribeDialog((current) =>
            current ? { ...current, clearSeriesData: checked } : null,
          )
        }
        onClose={() => {
          if (!subscriptionPending) setUnsubscribeDialog(null);
        }}
        onConfirm={() => {
          if (
            subscriptionPending ||
            !unsubscribeDialog ||
            unsubscribeDialog.seriesKey !== seriesKey ||
            !subscribe
          )
            return;
          requestUnsubscribeSeriesProp(
            unsubscribeDialog.seriesKey,
            unsubscribeDialog.clearSeriesData,
          );
          setUnsubscribeDialog(null);
        }}
      />
      <ToastRegion>
        {subscriptionNotice ? (
          <Toast
            key={subscriptionNotice}
            tone="error"
            title={subscriptionNotice}
            onDismiss={clearReaderSubscriptionNoticeProp}
          />
        ) : null}
      </ToastRegion>
    </div>
  );
}

function mapStateToProps({ comics }: { comics: ComicsState }): AppStateProps {
  const {
    title,
    currentChapterTitle,
    chapterNowIndex,
    chapterList,
    subscribe,
    subscriptionPending,
    subscriptionNotice,
    persistenceInvalidated,
    site,
    comicsID,
    seriesKey,
    baseURL,
    comicUrl,
  } = comics;
  const activeReaderZoomScale = getReaderZoomScaleForTarget(comics);
  return {
    innerWidth: comics.innerWidth,
    title,
    chapterTitle: currentChapterTitle,
    site,
    chapterList,
    prevable: chapterNowIndex < chapterList.length - 1,
    nextable: chapterNowIndex > 0,
    chapterNowIndex,
    comicsID,
    seriesKey,
    subscribe,
    subscriptionPending,
    subscriptionNotice,
    persistenceInvalidated,
    url: comicUrl || `${baseURL}/${comicsID}`,
    canDecreaseReaderZoom: activeReaderZoomScale > READER_IMAGE_SCALE_MIN,
    canIncreaseReaderZoom: activeReaderZoomScale < READER_IMAGE_SCALE_MAX,
    canUseSelectedReaderZoom: typeof comics.selectedImageId === "number",
    readerZoomPercent: getReaderImageScalePercent(activeReaderZoomScale),
    readerZoomTarget: comics.readerZoomTarget,
    readerBackground: comics.readerBackground,
  };
}

const connectedApp = connect(mapStateToProps, {
  clearReaderSubscriptionNotice,
  adjustReaderImageScale,
  fetchChapter,
  navigateChapter,
  resetReaderImageScale,
  setReaderBackground,
  setReaderZoomTarget,
  toggleSubscribe,
  requestUnsubscribeSeries,
})(App);

export default connectedApp;
