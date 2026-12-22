import type {
  ComicsChapterRecord,
  ComicsImageSource,
  ComicsImageType,
  PendingChapterGateRecord,
  ReaderSeriesSyncPayload,
  ReaderZoomTarget,
} from "@domain/reducers/comics/types";
import type { ReaderBackground } from "@domain/uiPreferences";

export const FETCH_CHAPTER = "FETCH_CHAPTER";
export const FETCH_IMAGE_SRC = "FETCH_IMAGE_SRC";
export const FETCH_IMG_LIST = "FETCH_IMG_LIST";
export const UPDATE_READ = "UPDATE_READ";
export const NAVIGATE_CHAPTER = "NAVIGATE_CHAPTER";
export const TOGGLE_SUBSCRIBE = "TOGGLE_SUBSCRIBE";
export const REQUEST_UNSUBSCRIBE_SERIES = "REQUEST_UNSUBSCRIBE_SERIES";
export const FINISH_READER_SUBSCRIPTION = "FINISH_READER_SUBSCRIPTION";
export const INVALIDATE_READER_PERSISTENCE = "INVALIDATE_READER_PERSISTENCE";
export const CLEAR_READER_SUBSCRIPTION_NOTICE =
  "CLEAR_READER_SUBSCRIPTION_NOTICE";
export const UPDATE_VISIBLE_IMAGE_RANGE = "UPDATE_VISIBLE_IMAGE_RANGE";
export const IMAGE_LOAD_FAILED = "IMAGE_LOAD_FAILED";
export const RETRY_IMAGE = "RETRY_IMAGE";

export type ReaderImageFailureStage = "image" | "resolve";

export function fetchChapter(chapter: string) {
  return { type: FETCH_CHAPTER, chapter } as const;
}

export function fetchImgSrc(begin: number, end: number) {
  return { type: FETCH_IMAGE_SRC, begin, end } as const;
}

export function fetchImgList(index: number) {
  return { type: FETCH_IMG_LIST, index } as const;
}

export function updateRead(index: number) {
  return { type: UPDATE_READ, index } as const;
}

export function navigateChapter(index: number) {
  return { type: NAVIGATE_CHAPTER, index } as const;
}

export function toggleSubscribe() {
  return { type: TOGGLE_SUBSCRIBE } as const;
}

export function requestUnsubscribeSeries(
  seriesKey: string,
  clearSeriesData: boolean,
) {
  return {
    type: REQUEST_UNSUBSCRIBE_SERIES,
    seriesKey,
    clearSeriesData,
  } as const;
}

export function finishReaderSubscription(
  seriesKey: string,
  message = "",
  restorePersistence = false,
) {
  return {
    type: FINISH_READER_SUBSCRIPTION,
    seriesKey,
    message,
    restorePersistence,
  } as const;
}

export function invalidateReaderPersistence() {
  return { type: INVALIDATE_READER_PERSISTENCE } as const;
}

export function clearReaderSubscriptionNotice() {
  return { type: CLEAR_READER_SUBSCRIPTION_NOTICE } as const;
}

export function updateVisibleImageRange(begin: number, end: number) {
  return { type: UPDATE_VISIBLE_IMAGE_RANGE, begin, end } as const;
}

export function imageLoadFailed(index: number, stage: ReaderImageFailureStage) {
  return { type: IMAGE_LOAD_FAILED, index, stage } as const;
}

export function retryImage(index: number) {
  return { type: RETRY_IMAGE, index } as const;
}

export const UPDATE_COMICS_ID = "UPDATE_COMICS_ID";
export const UPDATE_SUBSCRIBE = "UPDATE_SUBSCRIBE";
export const UPDATE_TITLE = "UPDATE_TITLE";
export const UPDATE_CHAPTERS = "UPDATE_CHAPTERS";
export const UPDATE_CHAPTER_LIST = "UPDATE_CHAPTER_LIST";
export const SYNC_READER_SERIES_STATE = "SYNC_READER_SERIES_STATE";
export const UPDATE_CHAPTER_LATEST_INDEX = "UPDATE_CHAPTER_LATEST_INDEX";
export const UPDATE_CHAPTER_NOW_INDEX = "UPDATE_CHAPTER_NOW_INDEX";
export const UPDATE_CAN_PRELOAD_PREVIOUS_CHAPTER =
  "UPDATE_CAN_PRELOAD_PREVIOUS_CHAPTER";
export const UPDATE_READ_CHAPTERS = "UPDATE_READ_CHAPTERS";
export const CONCAT_IMAGE_LIST = "CONCAT_IMAGE_LIST";
export const LOAD_IMAGE_SRC = "LOAD_IMAGE_SRC";
export const UPDATE_IMAGE_TYPE = "UPDATE_IMAGE_TYPE";
export const UPDATE_INNER_HEIGHT = "UPDATE_INNER_HEIGHT";
export const UPDATE_INNER_WIDTH = "UPDATE_INNER_WIDTH";
export const RESET_IMAGE = "RESET_IMAGE";
export const SET_CHAPTER_LOAD_FAILED = "SET_CHAPTER_LOAD_FAILED";
export const EVICT_LEADING_IMAGE_CHAPTERS = "EVICT_LEADING_IMAGE_CHAPTERS";
export const UPDATE_SITE_INFO = "UPDATE_SITE_INFO";
export const START_PENDING_CHAPTER_GATE = "START_PENDING_CHAPTER_GATE";
export const RECEIVE_PENDING_CHAPTER_GATE = "RECEIVE_PENDING_CHAPTER_GATE";
export const APPEND_PENDING_CHAPTER_GATE = "APPEND_PENDING_CHAPTER_GATE";
export const CLEAR_PENDING_CHAPTER_GATE = "CLEAR_PENDING_CHAPTER_GATE";
export const CLEAR_LEADING_EVICTION_RESTORE = "CLEAR_LEADING_EVICTION_RESTORE";
export const SET_READER_ZOOM_TARGET = "SET_READER_ZOOM_TARGET";
export const ADJUST_READER_IMAGE_SCALE = "ADJUST_READER_IMAGE_SCALE";
export const RESET_READER_IMAGE_SCALE = "RESET_READER_IMAGE_SCALE";
export const SET_READER_BACKGROUND = "SET_READER_BACKGROUND";
export const HYDRATE_READER_BACKGROUND = "HYDRATE_READER_BACKGROUND";

export function updateTitle(data: string) {
  return { type: UPDATE_TITLE, data } as const;
}

export function updateComicsID(data: string) {
  return { type: UPDATE_COMICS_ID, data } as const;
}

export function updateSubscribe(data: boolean) {
  return { type: UPDATE_SUBSCRIBE, data } as const;
}

export function updateReadChapters(data: string[]) {
  return { type: UPDATE_READ_CHAPTERS, data } as const;
}

export function updateChapters(data: Record<string, ComicsChapterRecord>) {
  return { type: UPDATE_CHAPTERS, data } as const;
}

export function updateChapterList(data: string[]) {
  return { type: UPDATE_CHAPTER_LIST, data } as const;
}

export function syncReaderSeriesState(readerSeries: ReaderSeriesSyncPayload) {
  return { type: SYNC_READER_SERIES_STATE, readerSeries } as const;
}

export function updateChapterLatestIndex(data: number) {
  return { type: UPDATE_CHAPTER_LATEST_INDEX, data } as const;
}

export function updateChapterNowIndex(data: number) {
  return { type: UPDATE_CHAPTER_NOW_INDEX, data } as const;
}

export function updateCanPreloadPreviousChapter(data: boolean) {
  return { type: UPDATE_CAN_PRELOAD_PREVIOUS_CHAPTER, data } as const;
}

export function concatImageList(data: ComicsImageSource[]) {
  return { type: CONCAT_IMAGE_LIST, data } as const;
}

export function loadImgSrc(src: string, index: number) {
  return { type: LOAD_IMAGE_SRC, src, index } as const;
}

export function updateImgType(
  height: number,
  index: number,
  imgType: ComicsImageType,
  naturalWidth?: number,
  naturalHeight?: number,
) {
  return {
    type: UPDATE_IMAGE_TYPE,
    height,
    index,
    imgType,
    naturalWidth,
    naturalHeight,
  } as const;
}

export function resetImg() {
  return { type: RESET_IMAGE } as const;
}

export function updateInnerHeight(innerHeight: number) {
  return { type: UPDATE_INNER_HEIGHT, innerHeight } as const;
}

export function updateInnerWidth(innerWidth: number) {
  return { type: UPDATE_INNER_WIDTH, innerWidth } as const;
}

export function setReaderZoomTarget(zoomTarget: ReaderZoomTarget) {
  return { type: SET_READER_ZOOM_TARGET, zoomTarget } as const;
}

export function adjustReaderImageScale(scaleDelta: number) {
  return { type: ADJUST_READER_IMAGE_SCALE, scaleDelta } as const;
}

export function resetReaderImageScale(zoomTarget?: ReaderZoomTarget) {
  return { type: RESET_READER_IMAGE_SCALE, zoomTarget } as const;
}

/** The reader picked a background; this choice is saved. */
export function setReaderBackground(background: ReaderBackground) {
  return { type: SET_READER_BACKGROUND, background } as const;
}

/** Applies the saved background when the reader page opens. */
export function hydrateReaderBackground(background: ReaderBackground) {
  return { type: HYDRATE_READER_BACKGROUND, background } as const;
}

export function updateSiteInfo(
  site: string,
  baseURL: string,
  comicUrl?: string,
): {
  readonly type: typeof UPDATE_SITE_INFO;
  readonly site: string;
  readonly baseURL: string;
  readonly comicUrl?: string;
} {
  return {
    type: UPDATE_SITE_INFO,
    site,
    baseURL,
    ...(comicUrl !== undefined ? { comicUrl } : {}),
  };
}

export function setChapterLoadFailed() {
  return { type: SET_CHAPTER_LOAD_FAILED } as const;
}

export function evictLeadingImageChapters(data: number) {
  return { type: EVICT_LEADING_IMAGE_CHAPTERS, data } as const;
}

export function startPendingChapterGate(gate: PendingChapterGateRecord) {
  return { type: START_PENDING_CHAPTER_GATE, gate } as const;
}

export function receivePendingChapterGate(gate: PendingChapterGateRecord) {
  return { type: RECEIVE_PENDING_CHAPTER_GATE, gate } as const;
}

export function appendPendingChapterGate() {
  return { type: APPEND_PENDING_CHAPTER_GATE } as const;
}

export function clearPendingChapterGate() {
  return { type: CLEAR_PENDING_CHAPTER_GATE } as const;
}

export function clearLeadingEvictionRestore(sequence: number) {
  return { type: CLEAR_LEADING_EVICTION_RESTORE, data: sequence } as const;
}

/** Every action the reader store can dispatch; the reducer and epics narrow on `type`. */
export type ReaderAction =
  | ReturnType<typeof fetchChapter>
  | ReturnType<typeof fetchImgSrc>
  | ReturnType<typeof fetchImgList>
  | ReturnType<typeof updateRead>
  | ReturnType<typeof navigateChapter>
  | ReturnType<typeof toggleSubscribe>
  | ReturnType<typeof requestUnsubscribeSeries>
  | ReturnType<typeof finishReaderSubscription>
  | ReturnType<typeof invalidateReaderPersistence>
  | ReturnType<typeof clearReaderSubscriptionNotice>
  | ReturnType<typeof updateVisibleImageRange>
  | ReturnType<typeof imageLoadFailed>
  | ReturnType<typeof retryImage>
  | ReturnType<typeof updateTitle>
  | ReturnType<typeof updateComicsID>
  | ReturnType<typeof updateSubscribe>
  | ReturnType<typeof updateReadChapters>
  | ReturnType<typeof updateChapters>
  | ReturnType<typeof updateChapterList>
  | ReturnType<typeof syncReaderSeriesState>
  | ReturnType<typeof updateChapterLatestIndex>
  | ReturnType<typeof updateChapterNowIndex>
  | ReturnType<typeof updateCanPreloadPreviousChapter>
  | ReturnType<typeof concatImageList>
  | ReturnType<typeof loadImgSrc>
  | ReturnType<typeof updateImgType>
  | ReturnType<typeof resetImg>
  | ReturnType<typeof updateInnerHeight>
  | ReturnType<typeof updateInnerWidth>
  | ReturnType<typeof setReaderZoomTarget>
  | ReturnType<typeof adjustReaderImageScale>
  | ReturnType<typeof resetReaderImageScale>
  | ReturnType<typeof setReaderBackground>
  | ReturnType<typeof hydrateReaderBackground>
  | ReturnType<typeof updateSiteInfo>
  | ReturnType<typeof setChapterLoadFailed>
  | ReturnType<typeof evictLeadingImageChapters>
  | ReturnType<typeof startPendingChapterGate>
  | ReturnType<typeof receivePendingChapterGate>
  | ReturnType<typeof appendPendingChapterGate>
  | ReturnType<typeof clearPendingChapterGate>
  | ReturnType<typeof clearLeadingEvictionRestore>;
