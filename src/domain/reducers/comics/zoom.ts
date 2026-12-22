import {
  clampReaderImageScale,
  getReaderImageRowHeight,
} from "@domain/utils/readerLayout";

import type { ComicsImageRecord, ComicsState } from "./types";

export function getReaderImageRecordRowHeight(
  state: ComicsState,
  imageId: number,
  record?: ComicsImageRecord,
) {
  if (!record) {
    return 0;
  }
  return getReaderImageRowHeight({
    type: record.type,
    naturalWidth: record.naturalWidth,
    naturalHeight: record.naturalHeight,
    innerWidth: state.innerWidth,
    innerHeight: state.innerHeight,
    imageScale: getReaderImageScaleForImage(state, imageId),
  });
}

function isReaderZoomTargetImage(record?: ComicsImageRecord) {
  return Boolean(record && record.type !== "end" && record.type !== "paywall");
}

function resolveVisibleReaderImageId(input: {
  begin: number;
  end: number;
  imageList: ComicsState["imageList"];
}) {
  const { begin, end, imageList } = input;
  if (imageList.result.length === 0) {
    return null;
  }

  const startIndex = Math.max(0, begin);
  const endIndex = Math.min(imageList.result.length - 1, end);
  if (startIndex > endIndex) {
    return null;
  }

  for (let index = startIndex; index <= endIndex; index += 1) {
    const imageId = imageList.result[index];
    if (
      typeof imageId === "number" &&
      isReaderZoomTargetImage(imageList.entity[imageId])
    ) {
      return imageId;
    }
  }
  return null;
}

export function getReaderImageScaleForImage(
  state: Pick<ComicsState, "imageScaleOverrides" | "readerGlobalScale">,
  imageId: number,
) {
  const overrideScale = state.imageScaleOverrides[imageId];
  return clampReaderImageScale(
    typeof overrideScale === "number" ? overrideScale : state.readerGlobalScale,
  );
}

export function getReaderZoomScaleForTarget(
  state: Pick<
    ComicsState,
    | "imageScaleOverrides"
    | "readerGlobalScale"
    | "readerZoomTarget"
    | "selectedImageId"
  >,
) {
  if (
    state.readerZoomTarget === "selected" &&
    typeof state.selectedImageId === "number"
  ) {
    return getReaderImageScaleForImage(state, state.selectedImageId);
  }
  return clampReaderImageScale(state.readerGlobalScale);
}

export function updateReaderGlobalScale(state: ComicsState, nextScale: number) {
  const readerGlobalScale = clampReaderImageScale(nextScale);
  if (readerGlobalScale === state.readerGlobalScale) {
    return state;
  }
  return { ...state, readerGlobalScale };
}

export function updateSelectedImageScale(
  state: ComicsState,
  nextScale: number,
) {
  if (typeof state.selectedImageId !== "number") {
    return state;
  }
  const selectedImageId = state.selectedImageId;
  const imageScale = clampReaderImageScale(nextScale);
  if (state.imageScaleOverrides[selectedImageId] === imageScale) {
    return state;
  }
  return {
    ...state,
    imageScaleOverrides: {
      ...state.imageScaleOverrides,
      [selectedImageId]: imageScale,
    },
  };
}

export function resetSelectedImageScale(state: ComicsState) {
  if (typeof state.selectedImageId !== "number") {
    return state;
  }
  const selectedImageId = state.selectedImageId;
  if (typeof state.imageScaleOverrides[selectedImageId] !== "number") {
    return state;
  }
  const imageScaleOverrides = { ...state.imageScaleOverrides };
  delete imageScaleOverrides[selectedImageId];
  return {
    ...state,
    imageScaleOverrides,
  };
}

export function updateReaderVisibleRange(
  state: ComicsState,
  action: { begin?: number; end?: number },
) {
  const renderBeginIndex =
    typeof action.begin === "number" ? action.begin : state.renderBeginIndex;
  const renderEndIndex =
    typeof action.end === "number" ? action.end : state.renderEndIndex;
  const visibleImageId = resolveVisibleReaderImageId({
    begin: renderBeginIndex,
    end: renderEndIndex,
    imageList: state.imageList,
  });
  const selectedImageId =
    typeof visibleImageId === "number" ? visibleImageId : state.selectedImageId;

  if (
    renderBeginIndex === state.renderBeginIndex &&
    renderEndIndex === state.renderEndIndex &&
    selectedImageId === state.selectedImageId
  ) {
    return state;
  }

  return {
    ...state,
    renderBeginIndex,
    renderEndIndex,
    selectedImageId,
  };
}
