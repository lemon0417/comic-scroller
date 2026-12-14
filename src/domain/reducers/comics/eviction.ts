import { buildChapterIndexMap } from "./chapters";
import type { ComicsState } from "./types";
import { getReaderImageRecordRowHeight } from "./zoom";

/**
 * Drops the head chapter's images once it falls behind `chapterIndexLimit`,
 * recording how much scroll height was removed so the view can restore its
 * offset without reusing image IDs.
 */
export function evictLeadingChapter(
  state: ComicsState,
  chapterIndexLimit: number,
): ComicsState {
  if (state.imageList.result.length === 0) {
    return state;
  }

  const chapterIndexMap = buildChapterIndexMap(state.chapterList);
  const headImageID = state.imageList.result[0];
  const headChapterID = state.imageList.entity[headImageID]?.chapter || "";
  const headChapterIndex = chapterIndexMap[headChapterID];
  if (
    typeof headChapterIndex !== "number" ||
    headChapterIndex <= chapterIndexLimit
  ) {
    return state;
  }

  let removeCount = 0;
  while (removeCount < state.imageList.result.length) {
    const imageID = state.imageList.result[removeCount];
    if (state.imageList.entity[imageID]?.chapter !== headChapterID) {
      break;
    }
    removeCount += 1;
  }

  if (removeCount <= 0) {
    return state;
  }

  const nextResult = state.imageList.result.slice(removeCount);
  const nextEntity = { ...state.imageList.entity };
  const nextImageScaleOverrides = { ...state.imageScaleOverrides };
  let didRemoveImageScaleOverride = false;
  let didRemoveSelectedImage = false;
  let removedScrollHeight = 0;
  for (let index = 0; index < removeCount; index += 1) {
    const imageID = state.imageList.result[index];
    removedScrollHeight += getReaderImageRecordRowHeight(
      state,
      imageID,
      nextEntity[imageID],
    );
    delete nextEntity[imageID];
    if (typeof nextImageScaleOverrides[imageID] === "number") {
      delete nextImageScaleOverrides[imageID];
      didRemoveImageScaleOverride = true;
    }
    if (state.selectedImageId === imageID) {
      didRemoveSelectedImage = true;
    }
  }
  const firstRetainedImageId = nextResult[0];
  const nextRestoreSequence = state.leadingEvictionRestoreSequence + 1;
  const nextReadyChapters = { ...state.readyChapters };
  const didRemoveReadyChapter = Boolean(nextReadyChapters[headChapterID]);
  delete nextReadyChapters[headChapterID];

  return {
    ...state,
    leadingEvictionRestoreSequence: nextRestoreSequence,
    leadingEvictionRestore:
      typeof firstRetainedImageId === "number" && removedScrollHeight > 0
        ? {
            sequence: nextRestoreSequence,
            firstRetainedImageId,
            removedScrollHeight,
          }
        : null,
    imageList: {
      result: nextResult,
      entity: nextEntity,
    },
    imageScaleOverrides: didRemoveImageScaleOverride
      ? nextImageScaleOverrides
      : state.imageScaleOverrides,
    readyChapters: didRemoveReadyChapter
      ? nextReadyChapters
      : state.readyChapters,
    selectedImageId: didRemoveSelectedImage ? null : state.selectedImageId,
    readerZoomTarget: didRemoveSelectedImage ? "all" : state.readerZoomTarget,
  };
}
