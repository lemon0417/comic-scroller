import {
  ADJUST_READER_IMAGE_SCALE,
  APPEND_PENDING_CHAPTER_GATE,
  CLEAR_LEADING_EVICTION_RESTORE,
  CLEAR_PENDING_CHAPTER_GATE,
  CLEAR_READER_SUBSCRIPTION_NOTICE,
  CONCAT_IMAGE_LIST,
  EVICT_LEADING_IMAGE_CHAPTERS,
  FETCH_CHAPTER,
  FINISH_READER_SUBSCRIPTION,
  HYDRATE_READER_BACKGROUND,
  IMAGE_LOAD_FAILED,
  INVALIDATE_READER_PERSISTENCE,
  LOAD_IMAGE_SRC,
  type ReaderAction,
  RECEIVE_PENDING_CHAPTER_GATE,
  REQUEST_UNSUBSCRIBE_SERIES,
  RESET_IMAGE,
  RESET_READER_IMAGE_SCALE,
  RETRY_IMAGE,
  SET_CHAPTER_LOAD_FAILED,
  SET_READER_BACKGROUND,
  SET_READER_ZOOM_TARGET,
  START_PENDING_CHAPTER_GATE,
  SYNC_READER_SERIES_STATE,
  TOGGLE_SUBSCRIBE,
  UPDATE_CAN_PRELOAD_PREVIOUS_CHAPTER,
  UPDATE_CHAPTER_LATEST_INDEX,
  UPDATE_CHAPTER_LIST,
  UPDATE_CHAPTER_NOW_INDEX,
  UPDATE_CHAPTERS,
  UPDATE_COMICS_ID,
  UPDATE_IMAGE_TYPE,
  UPDATE_INNER_HEIGHT,
  UPDATE_INNER_WIDTH,
  UPDATE_READ,
  UPDATE_READ_CHAPTERS,
  UPDATE_SITE_INFO,
  UPDATE_SUBSCRIBE,
  UPDATE_TITLE,
  UPDATE_VISIBLE_IMAGE_RANGE,
} from "@domain/actions/reader";
import { buildSeriesKey } from "@domain/library";
import { DEFAULT_READER_BACKGROUND } from "@domain/uiPreferences";
import {
  READER_IMAGE_SCALE_DEFAULT,
  READER_IMAGE_SCALE_STEP,
} from "@domain/utils/readerLayout";
import type { UnknownAction } from "redux";

import {
  projectReaderSeriesState,
  resolveCurrentChapterTitle,
} from "./chapters";
import { evictLeadingChapter } from "./eviction";
import {
  appendImageListToState,
  appendPendingChapterToState,
  syncReadyChapter,
} from "./imageList";
import type { ComicsState } from "./types";
import {
  getReaderImageScaleForImage,
  resetSelectedImageScale,
  updateReaderGlobalScale,
  updateReaderVisibleRange,
  updateSelectedImageScale,
} from "./zoom";

export { projectReaderSeriesState } from "./chapters";
export * from "./types";
export {
  getReaderImageScaleForImage,
  getReaderZoomScaleForTarget,
} from "./zoom";

export const MAX_IMAGE_AUTO_RETRY_COUNT = 2;

export const initialComicsState: ComicsState = {
  innerHeight: 0,
  innerWidth: 0,
  site: "",
  seriesKey: "",
  comicsID: "",
  title: "",
  currentChapterTitle: "",
  chapterLatestIndex: 0,
  chapterNowIndex: 0,
  canPreloadPreviousChapter: true,
  baseURL: "",
  comicUrl: "",
  subscribe: false,
  subscriptionPending: false,
  subscriptionNotice: "",
  persistenceInvalidated: false,
  chapterLoadStatus: "idle",
  chapters: {},
  chapterList: [],
  requestedChapter: "",
  readyChapters: {},
  pendingChapterGate: null,
  leadingEvictionRestore: null,
  leadingEvictionRestoreSequence: 0,
  nextImageId: 0,
  readerGeneration: 0,
  readerGlobalScale: READER_IMAGE_SCALE_DEFAULT,
  readerZoomTarget: "all",
  readerBackground: DEFAULT_READER_BACKGROUND,
  read: [],
  renderBeginIndex: 0,
  renderEndIndex: 0,
  selectedImageId: null,
  imageScaleOverrides: {},
  imageList: {
    result: [],
    entity: {},
  },
};

export default function comics(
  state: ComicsState = initialComicsState,
  incomingAction: UnknownAction,
): ComicsState {
  // The store also delivers Redux-internal actions (e.g. `@@redux/INIT`);
  // anything that is not a ReaderAction falls through to `default`.
  const action = incomingAction as ReaderAction;
  switch (action.type) {
    case TOGGLE_SUBSCRIBE:
      if (state.subscriptionPending || state.persistenceInvalidated)
        return state;
      return { ...state, subscriptionPending: true, subscriptionNotice: "" };
    case REQUEST_UNSUBSCRIBE_SERIES:
      if (state.subscriptionPending || action.seriesKey !== state.seriesKey)
        return state;
      return {
        ...state,
        subscriptionPending: true,
        subscriptionNotice: "",
        persistenceInvalidated: Boolean(action.clearSeriesData),
        readerGeneration:
          state.readerGeneration + (action.clearSeriesData ? 1 : 0),
      };
    case FINISH_READER_SUBSCRIPTION:
      if (action.seriesKey !== state.seriesKey) return state;
      return {
        ...state,
        subscriptionPending: false,
        subscriptionNotice: action.message || "",
        persistenceInvalidated: action.restorePersistence
          ? false
          : state.persistenceInvalidated,
      };
    case INVALIDATE_READER_PERSISTENCE:
      return {
        ...state,
        persistenceInvalidated: true,
        readerGeneration: state.readerGeneration + 1,
      };
    case CLEAR_READER_SUBSCRIPTION_NOTICE:
      return { ...state, subscriptionNotice: "" };
    case FETCH_CHAPTER:
      return {
        ...state,
        chapterLoadStatus: "loading",
        persistenceInvalidated: false,
        readyChapters: {},
        pendingChapterGate: null,
        leadingEvictionRestore: null,
        leadingEvictionRestoreSequence: 0,
        readerGeneration: state.readerGeneration + 1,
        requestedChapter:
          typeof action.chapter === "string"
            ? action.chapter
            : state.requestedChapter,
      };
    case LOAD_IMAGE_SRC:
      if (typeof action.index === "number" && action.index >= 0) {
        const currentRecord = state.imageList.entity[action.index];
        if (!currentRecord) {
          return state;
        }
        return {
          ...state,
          imageList: {
            ...state.imageList,
            entity: {
              ...state.imageList.entity,
              [action.index]: {
                ...currentRecord,
                src: action.src || "",
                loading: false,
              },
            },
          },
        };
      }
      return state;
    case UPDATE_IMAGE_TYPE:
      if (typeof action.index === "number" && action.index >= 0) {
        const currentRecord = state.imageList.entity[action.index];
        if (!currentRecord) {
          return state;
        }
        const nextImageList = {
          ...state.imageList,
          entity: {
            ...state.imageList.entity,
            [action.index]: {
              ...currentRecord,
              autoRetryCount: 0,
              height:
                typeof action.height === "number"
                  ? action.height
                  : currentRecord.height,
              loadError: null,
              type: action.imgType || currentRecord.type,
              naturalWidth:
                typeof action.naturalWidth === "number"
                  ? action.naturalWidth
                  : currentRecord.naturalWidth,
              naturalHeight:
                typeof action.naturalHeight === "number"
                  ? action.naturalHeight
                  : currentRecord.naturalHeight,
            },
          },
        };
        return {
          ...state,
          readyChapters: syncReadyChapter(
            state.readyChapters,
            nextImageList,
            currentRecord.chapter,
          ),
          imageList: nextImageList,
        };
      }
      return state;
    case CONCAT_IMAGE_LIST:
      if (Array.isArray(action.data) && action.data.length > 0) {
        return appendImageListToState(state, action.data);
      }
      return state;
    case START_PENDING_CHAPTER_GATE:
      if (
        !action.gate ||
        action.gate.readerGeneration !== state.readerGeneration
      ) {
        return state;
      }
      return {
        ...state,
        pendingChapterGate: action.gate,
      };
    case RECEIVE_PENDING_CHAPTER_GATE:
      if (
        !action.gate ||
        action.gate.readerGeneration !== state.readerGeneration
      ) {
        return state;
      }
      if (
        state.readyChapters[action.gate.blockingChapterId] &&
        action.gate.imgList?.length
      ) {
        return appendImageListToState(
          {
            ...state,
            canPreloadPreviousChapter:
              action.gate.canPreloadPreviousChapter !== false,
            pendingChapterGate: null,
          },
          action.gate.imgList,
        );
      }
      return {
        ...state,
        pendingChapterGate: action.gate,
      };
    case APPEND_PENDING_CHAPTER_GATE:
      return appendPendingChapterToState(state);
    case CLEAR_PENDING_CHAPTER_GATE:
      return {
        ...state,
        pendingChapterGate: null,
      };
    case IMAGE_LOAD_FAILED: {
      if (typeof action.index !== "number" || action.index < 0) {
        return state;
      }
      if (!action.stage) {
        return state;
      }
      const currentRecord = state.imageList.entity[action.index];
      if (
        !currentRecord ||
        currentRecord.type === "end" ||
        currentRecord.type === "paywall"
      ) {
        return state;
      }
      if (currentRecord.autoRetryCount < MAX_IMAGE_AUTO_RETRY_COUNT) {
        const nextImageList = {
          ...state.imageList,
          entity: {
            ...state.imageList.entity,
            [action.index]: {
              ...currentRecord,
              autoRetryCount: currentRecord.autoRetryCount + 1,
              loadError: null,
              loading: true,
              src: currentRecord.requestSrc,
            },
          },
        };
        return {
          ...state,
          readyChapters: syncReadyChapter(
            state.readyChapters,
            nextImageList,
            currentRecord.chapter,
          ),
          imageList: nextImageList,
        };
      }
      const nextImageList = {
        ...state.imageList,
        entity: {
          ...state.imageList.entity,
          [action.index]: {
            ...currentRecord,
            loadError: action.stage,
            loading: false,
            src: currentRecord.requestSrc,
          },
        },
      };
      return {
        ...state,
        readyChapters: syncReadyChapter(
          state.readyChapters,
          nextImageList,
          currentRecord.chapter,
        ),
        imageList: nextImageList,
      };
    }
    case RETRY_IMAGE: {
      if (typeof action.index !== "number" || action.index < 0) {
        return state;
      }
      if (!state.imageList.entity[action.index]) {
        return state;
      }
      const currentRecord = state.imageList.entity[action.index];
      const nextImageList = {
        ...state.imageList,
        entity: {
          ...state.imageList.entity,
          [action.index]: {
            ...currentRecord,
            autoRetryCount: 0,
            loadError: null,
            loading: true,
            src: currentRecord.requestSrc,
          },
        },
      };
      return {
        ...state,
        readyChapters: syncReadyChapter(
          state.readyChapters,
          nextImageList,
          currentRecord.chapter,
        ),
        imageList: nextImageList,
      };
    }
    case UPDATE_CHAPTER_LATEST_INDEX:
      if (typeof action.data !== "number") return state;
      return {
        ...state,
        chapterLatestIndex: action.data,
      };
    case UPDATE_CHAPTER_NOW_INDEX: {
      if (typeof action.data !== "number") return state;
      const chapterNowIndex = action.data;
      return {
        ...state,
        chapterNowIndex,
        currentChapterTitle: resolveCurrentChapterTitle({
          chapterList: state.chapterList,
          chapters: state.chapters,
          chapterNowIndex,
        }),
      };
    }
    case UPDATE_READ: {
      if (typeof action.index !== "number") return state;
      const chapterNowIndex = action.index;
      return {
        ...state,
        chapterNowIndex,
        currentChapterTitle: resolveCurrentChapterTitle({
          chapterList: state.chapterList,
          chapters: state.chapters,
          chapterNowIndex,
        }),
      };
    }
    case UPDATE_CAN_PRELOAD_PREVIOUS_CHAPTER:
      if (typeof action.data !== "boolean") return state;
      return {
        ...state,
        canPreloadPreviousChapter: action.data,
      };
    case UPDATE_VISIBLE_IMAGE_RANGE:
      return updateReaderVisibleRange(state, action);
    case SET_READER_BACKGROUND:
    case HYDRATE_READER_BACKGROUND:
      return { ...state, readerBackground: action.background };
    case SET_READER_ZOOM_TARGET:
      if (action.zoomTarget === "selected" && state.selectedImageId === null) {
        return state;
      }
      if (action.zoomTarget !== "all" && action.zoomTarget !== "selected") {
        return state;
      }
      return {
        ...state,
        readerZoomTarget: action.zoomTarget,
      };
    case ADJUST_READER_IMAGE_SCALE: {
      const scaleDelta =
        typeof action.scaleDelta === "number"
          ? action.scaleDelta
          : READER_IMAGE_SCALE_STEP;
      if (state.readerZoomTarget === "selected") {
        if (typeof state.selectedImageId !== "number") {
          return state;
        }
        return updateSelectedImageScale(
          state,
          getReaderImageScaleForImage(state, state.selectedImageId) +
            scaleDelta,
        );
      }
      return updateReaderGlobalScale(
        state,
        state.readerGlobalScale + scaleDelta,
      );
    }
    case RESET_READER_IMAGE_SCALE:
      if ((action.zoomTarget || state.readerZoomTarget) === "selected") {
        return resetSelectedImageScale(state);
      }
      return updateReaderGlobalScale(state, READER_IMAGE_SCALE_DEFAULT);
    case UPDATE_READ_CHAPTERS:
      if (!Array.isArray(action.data)) return state;
      return {
        ...state,
        read: action.data,
      };
    case UPDATE_CHAPTERS: {
      if (
        !action.data ||
        typeof action.data !== "object" ||
        Array.isArray(action.data)
      ) {
        return state;
      }
      const chapters = action.data;
      return {
        ...state,
        chapters,
        currentChapterTitle: resolveCurrentChapterTitle({
          chapterList: state.chapterList,
          chapters,
          chapterNowIndex: state.chapterNowIndex,
        }),
      };
    }
    case UPDATE_CHAPTER_LIST: {
      if (!Array.isArray(action.data)) return state;
      const chapterList = action.data;
      return {
        ...state,
        chapterList,
        currentChapterTitle: resolveCurrentChapterTitle({
          chapterList,
          chapters: state.chapters,
          chapterNowIndex: state.chapterNowIndex,
        }),
      };
    }
    case SYNC_READER_SERIES_STATE:
      if (!action.readerSeries) return state;
      return projectReaderSeriesState(state, action.readerSeries);
    case UPDATE_COMICS_ID:
      if (typeof action.data !== "string") return state;
      return {
        ...state,
        comicsID: action.data,
        comicUrl: action.data === state.comicsID ? state.comicUrl : "",
        seriesKey:
          state.site && typeof action.data === "string"
            ? buildSeriesKey(state.site, action.data)
            : "",
      };
    case UPDATE_SUBSCRIBE:
      if (typeof action.data !== "boolean") return state;
      return {
        ...state,
        subscribe: action.data,
      };
    case UPDATE_TITLE:
      if (typeof action.data !== "string") return state;
      return {
        ...state,
        title: action.data,
      };
    case SET_CHAPTER_LOAD_FAILED:
      return {
        ...state,
        chapterLoadStatus: "failed",
      };
    case EVICT_LEADING_IMAGE_CHAPTERS:
      if (typeof action.data !== "number") return state;
      return evictLeadingChapter(state, action.data);
    case CLEAR_LEADING_EVICTION_RESTORE:
      if (
        typeof action.data !== "number" ||
        state.leadingEvictionRestore?.sequence !== action.data
      ) {
        return state;
      }
      return {
        ...state,
        leadingEvictionRestore: null,
      };
    case RESET_IMAGE:
      return {
        ...state,
        readyChapters: {},
        pendingChapterGate: null,
        leadingEvictionRestore: null,
        leadingEvictionRestoreSequence: 0,
        readerGeneration: state.readerGeneration + 1,
        readerGlobalScale: READER_IMAGE_SCALE_DEFAULT,
        readerZoomTarget: "all",
        selectedImageId: null,
        imageScaleOverrides: {},
        imageList: {
          result: [],
          entity: {},
        },
      };
    case UPDATE_INNER_HEIGHT:
      return {
        ...state,
        innerHeight:
          typeof action.innerHeight === "number"
            ? action.innerHeight
            : state.innerHeight,
      };
    case UPDATE_INNER_WIDTH:
      return {
        ...state,
        innerWidth:
          typeof action.innerWidth === "number"
            ? action.innerWidth
            : state.innerWidth,
      };
    case UPDATE_SITE_INFO:
      return {
        ...state,
        site: typeof action.site === "string" ? action.site : state.site,
        seriesKey:
          typeof action.site === "string" && state.comicsID
            ? buildSeriesKey(action.site, state.comicsID)
            : "",
        baseURL:
          typeof action.baseURL === "string" ? action.baseURL : state.baseURL,
        comicUrl:
          typeof action.comicUrl === "string"
            ? action.comicUrl
            : action.site && action.site !== state.site
              ? ""
              : state.comicUrl,
      };
    default:
      return state;
  }
}
