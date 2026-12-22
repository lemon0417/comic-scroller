import type { ComicsImageType } from "@domain/reducers/comics";

export const READER_HEADER_HEIGHT = 48;
export const READER_IMAGE_GAP = 0;
const READER_MAX_WIDTH = 1120;
/** Height / width assumed for a page until its real dimensions are known. */
const READER_PLACEHOLDER_RATIO = 1.5;
const READER_END_MARKER_HEIGHT = 72;
const READER_PAYWALL_MIN_HEIGHT = 320;
export const READER_IMAGE_SCALE_DEFAULT = 1;
export const READER_IMAGE_SCALE_MIN = 0.5;
export const READER_IMAGE_SCALE_MAX = 1.25;
export const READER_IMAGE_SCALE_STEP = 0.1;

type ImageLayoutInput = {
  type?: ComicsImageType;
  naturalWidth?: number;
  naturalHeight?: number;
  innerWidth?: number;
  innerHeight?: number;
  imageScale?: number;
};

type ImageRenderMetrics = {
  height: number;
  type: ComicsImageType;
  width: number;
};

export function getReaderHeaderHeight(innerWidth = 0) {
  return innerWidth > 0 && innerWidth < 640
    ? READER_HEADER_HEIGHT * 2
    : READER_HEADER_HEIGHT;
}

function getReaderSidePadding(innerWidth = 0) {
  if (innerWidth >= 1280) return 32;
  if (innerWidth >= 768) return 24;
  return 12;
}

function getReaderRailWidth(innerWidth = 0) {
  const viewportWidth = Math.max(innerWidth, 320);
  const gutter = getReaderSidePadding(viewportWidth) * 2;
  return Math.max(240, Math.min(READER_MAX_WIDTH, viewportWidth - gutter));
}

export function clampReaderImageScale(scale = READER_IMAGE_SCALE_DEFAULT) {
  const roundedScale = Math.round(scale * 100) / 100;
  return Math.min(
    READER_IMAGE_SCALE_MAX,
    Math.max(READER_IMAGE_SCALE_MIN, roundedScale),
  );
}

export function getReaderImageScalePercent(scale = READER_IMAGE_SCALE_DEFAULT) {
  return Math.round(clampReaderImageScale(scale) * 100);
}

function getReaderScaledWidth(
  baseWidth: number,
  innerWidth = 0,
  imageScale?: number,
) {
  const viewportWidth = Math.max(innerWidth, 320);
  const scaledWidth = baseWidth * clampReaderImageScale(imageScale);
  return Math.max(120, Math.min(viewportWidth, scaledWidth));
}

function getWideImageMaxHeight(innerHeight = 0, innerWidth = 0) {
  const viewportHeight = Math.max(innerHeight, 320);
  return Math.max(240, viewportHeight - getReaderHeaderHeight(innerWidth) - 40);
}

export function getImageRenderMetrics({
  type,
  naturalWidth,
  naturalHeight,
  innerWidth,
  innerHeight,
  imageScale,
}: ImageLayoutInput): ImageRenderMetrics {
  const railWidth = getReaderRailWidth(innerWidth);

  if (type === "end") {
    return {
      width: railWidth,
      height: READER_END_MARKER_HEIGHT,
      type: "end",
    };
  }

  if (type === "paywall") {
    return {
      width: railWidth,
      height: Math.max(
        READER_PAYWALL_MIN_HEIGHT,
        getWideImageMaxHeight(innerHeight, innerWidth),
      ),
      type: "paywall",
    };
  }

  if (!naturalWidth || !naturalHeight) {
    const width = getReaderScaledWidth(railWidth, innerWidth, imageScale);
    return {
      width: Math.round(width),
      height: Math.round(width * READER_PLACEHOLDER_RATIO),
      type: type || "image",
    };
  }

  // A wide image fits one screen at 100%; zoom then scales that fitted size, so
  // every zoom step stays visible instead of being absorbed by the height cap.
  const isWide = naturalWidth > naturalHeight;
  const baseWidth = isWide
    ? Math.min(
        railWidth,
        (getWideImageMaxHeight(innerHeight, innerWidth) * naturalWidth) /
          naturalHeight,
      )
    : railWidth;
  const width = getReaderScaledWidth(baseWidth, innerWidth, imageScale);

  return {
    width: Math.round(width),
    height: Math.round((width * naturalHeight) / naturalWidth),
    type: isWide ? "wide" : "natural",
  };
}

export function getReaderImageRowHeight(input: ImageLayoutInput) {
  return getImageRenderMetrics(input).height + READER_IMAGE_GAP * 2;
}
