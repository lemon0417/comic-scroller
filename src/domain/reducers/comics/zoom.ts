import {
  clampReaderImageScale,
  getImageRenderMetrics,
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
    height: record.height,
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

function getRecalculatedImageRecord(
  state: ComicsState,
  imageId: number,
  record: ComicsImageRecord,
) {
  if (
    !record.naturalWidth ||
    !record.naturalHeight ||
    record.type === "end" ||
    record.type === "paywall"
  ) {
    return record;
  }

  const layout = getImageRenderMetrics({
    type: record.type,
    height: record.height,
    naturalWidth: record.naturalWidth,
    naturalHeight: record.naturalHeight,
    innerWidth: state.innerWidth,
    innerHeight: state.innerHeight,
    imageScale: getReaderImageScaleForImage(state, imageId),
  });
  if (layout.height === record.height && layout.type === record.type) {
    return record;
  }
  return {
    ...record,
    height: layout.height,
    type: layout.type,
  };
}

function recalculateReaderImageHeights(
  state: ComicsState,
  shouldUpdateImage: (imageId: number) => boolean,
) {
  let nextEntity = state.imageList.entity;
  let hasChanged = false;

  for (let index = 0; index < state.imageList.result.length; index += 1) {
    const imageId = state.imageList.result[index];
    const record = state.imageList.entity[imageId];
    if (!record || !shouldUpdateImage(imageId)) {
      continue;
    }
    const nextRecord = getRecalculatedImageRecord(state, imageId, record);
    if (nextRecord === record) {
      continue;
    }
    if (!hasChanged) {
      nextEntity = { ...state.imageList.entity };
      hasChanged = true;
    }
    nextEntity[imageId] = nextRecord;
  }

  if (!hasChanged) {
    return state;
  }
  return {
    ...state,
    imageList: {
      ...state.imageList,
      entity: nextEntity,
    },
  };
}

export function updateReaderGlobalScale(state: ComicsState, nextScale: number) {
  const readerGlobalScale = clampReaderImageScale(nextScale);
  if (readerGlobalScale === state.readerGlobalScale) {
    return state;
  }
  const nextState = {
    ...state,
    readerGlobalScale,
  };
  return recalculateReaderImageHeights(
    nextState,
    (imageId) => typeof nextState.imageScaleOverrides[imageId] !== "number",
  );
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
  const nextState = {
    ...state,
    imageScaleOverrides: {
      ...state.imageScaleOverrides,
      [selectedImageId]: imageScale,
    },
  };
  return recalculateReaderImageHeights(
    nextState,
    (imageId) => imageId === selectedImageId,
  );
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
  const nextState = {
    ...state,
    imageScaleOverrides,
  };
  return recalculateReaderImageHeights(
    nextState,
    (imageId) => imageId === selectedImageId,
  );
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
