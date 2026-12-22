import type { ReaderImageFailureStage } from "@domain/actions/reader";
import type { ReaderBackground } from "@domain/uiPreferences";

export type ComicsChapterRecord = {
  title: string;
};

export type ComicsImageType = "end" | "image" | "natural" | "paywall" | "wide";

export type ComicsImageSource = {
  chapter: string;
  href?: string;
  src: string;
  cid?: string;
  key?: string;
  type?: ComicsImageType;
};

export type ComicsImageRecord = ComicsImageSource & {
  autoRetryCount: number;
  height: number;
  loadError: ReaderImageFailureStage | null;
  loading: boolean;
  naturalHeight: number;
  naturalWidth: number;
  requestSrc: string;
  type: ComicsImageType;
};

export type PendingChapterGateStatus = "fetching" | "queued";
export type ReaderZoomTarget = "all" | "selected";

export type PendingChapterGateRecord = {
  blockingChapterId: string;
  chapterId: string;
  chapterIndex: number;
  readerGeneration: number;
  status: PendingChapterGateStatus;
  imgList?: ComicsImageSource[];
  canPreloadPreviousChapter?: boolean;
};

export type LeadingEvictionRestoreRecord = {
  sequence: number;
  firstRetainedImageId: number;
  removedScrollHeight: number;
};

export type ReaderSeriesSyncPayload = {
  title: string;
  chapterList: string[];
  chapters: Record<string, ComicsChapterRecord>;
  read: string[];
  subscribed: boolean;
};

export type ComicsState = {
  innerHeight: number;
  innerWidth: number;
  site: string;
  seriesKey: string;
  comicsID: string;
  title: string;
  currentChapterTitle: string;
  chapterLatestIndex: number;
  chapterNowIndex: number;
  canPreloadPreviousChapter: boolean;
  baseURL: string;
  comicUrl: string;
  subscribe: boolean;
  subscriptionPending: boolean;
  subscriptionNotice: string;
  persistenceInvalidated: boolean;
  chapterLoadStatus: "failed" | "idle" | "loading" | "ready";
  chapters: Record<string, ComicsChapterRecord>;
  chapterList: string[];
  requestedChapter: string;
  readyChapters: Record<string, true>;
  pendingChapterGate: PendingChapterGateRecord | null;
  leadingEvictionRestore: LeadingEvictionRestoreRecord | null;
  leadingEvictionRestoreSequence: number;
  nextImageId: number;
  readerGeneration: number;
  readerGlobalScale: number;
  readerZoomTarget: ReaderZoomTarget;
  readerBackground: ReaderBackground;
  read: string[];
  renderBeginIndex: number;
  renderEndIndex: number;
  selectedImageId: number | null;
  imageScaleOverrides: Record<number, number>;
  imageList: {
    result: number[];
    entity: Record<number, ComicsImageRecord>;
  };
};
