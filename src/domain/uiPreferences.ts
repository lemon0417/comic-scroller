/** Small per-device display settings. They never hold library data. */
export const READER_BACKGROUNDS = ["white", "gray", "black"] as const;
export type ReaderBackground = (typeof READER_BACKGROUNDS)[number];
export const DEFAULT_READER_BACKGROUND: ReaderBackground = "gray";

export const FOLLOWING_VIEWS = ["covers", "list"] as const;
export type FollowingView = (typeof FOLLOWING_VIEWS)[number];
export const DEFAULT_FOLLOWING_VIEW: FollowingView = "covers";

export function normalizeReaderBackground(value: unknown): ReaderBackground {
  return (
    READER_BACKGROUNDS.find((item) => item === value) ??
    DEFAULT_READER_BACKGROUND
  );
}

export function normalizeFollowingView(value: unknown): FollowingView {
  return (
    FOLLOWING_VIEWS.find((item) => item === value) ?? DEFAULT_FOLLOWING_VIEW
  );
}
