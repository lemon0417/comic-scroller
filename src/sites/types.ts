import type { SeriesChapterSnapshot, SiteKey } from "@domain/library";
import type { Observable } from "rxjs";

export type FetchMetaOptions = {
  includeCover?: boolean;
  deferCover?: boolean;
};

export type SiteMeta = {
  title?: string;
  cover?: string;
} & SeriesChapterSnapshot;

export type SiteChapterSnapshot = SeriesChapterSnapshot;

/** With `deferCover`, a second emission may follow that only adds the cover. */
export type SiteMetaFetcher = (
  url: string,
  options?: FetchMetaOptions,
) => Observable<SiteMeta>;

export type SiteChapterFetcher = (
  url: string,
) => Observable<SiteChapterSnapshot>;

export type SiteAdapter = {
  key: SiteKey;
  baseURL: string;
  fetchMeta: SiteMetaFetcher;
  getChapterURL: (chapterID: string) => string;
  /**
   * Maps a native chapter page URL to the reader chapter ID, or `null` when
   * the URL is not a chapter page of this site. Used by the background
   * redirect, so it must not depend on DOM APIs.
   */
  matchReaderURL: (url: URL) => string | null;
  /**
   * Legacy fallback for reader URLs saved before `site=` was always present.
   * Only sites that existed in that era need to implement it.
   */
  matchLegacyChapterParam?: (chapterParam: string) => boolean;
};
