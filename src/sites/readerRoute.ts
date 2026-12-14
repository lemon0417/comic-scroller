import type { SiteKey } from "@domain/library";

import { READER_REDIRECT_BYPASS_PARAM } from "./native";
import { listSiteAdapters } from "./registry";

/**
 * The reader page (`app.html`) is addressed by `?site=<SiteKey>&chapter=<id>`.
 * This module owns that contract in both directions.
 */
export const READER_PAGE_PATH = "app.html";

export type ReaderRoute = {
  site: SiteKey;
  chapter: string;
};

export function buildReaderPageSearch(route: ReaderRoute) {
  return new URLSearchParams({
    site: route.site,
    chapter: route.chapter,
  }).toString();
}

/**
 * Resolves a native chapter page URL to the reader route it should open, or
 * `null` when no adapter claims it (or the user asked for the native page).
 */
export function matchReaderRoute(url: string): ReaderRoute | null {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return null;
  }
  if (parsedUrl.searchParams.get(READER_REDIRECT_BYPASS_PARAM) === "1") {
    return null;
  }
  for (const adapter of listSiteAdapters()) {
    const chapter = adapter.matchReaderURL(parsedUrl);
    if (chapter) return { site: adapter.key, chapter };
  }
  return null;
}

/**
 * Picks the reader site from `app.html` query params. An explicit `site=` wins;
 * otherwise legacy chapter-only URLs are matched against adapters that opted in.
 */
export function inferReaderSite(siteParam: string, chapterParam: string) {
  if (siteParam) return siteParam;
  const adapter = listSiteAdapters().find((candidate) =>
    candidate.matchLegacyChapterParam?.(chapterParam),
  );
  return adapter?.key ?? "";
}

export type ReaderPageParams = {
  site: string;
  chapter: string;
};

export function parseReaderPageSearch(search: string): ReaderPageParams {
  const params = new URLSearchParams(search);
  const chapter = params.get("chapter") || "";
  return {
    site: inferReaderSite(params.get("site") || "", chapter),
    chapter,
  };
}
