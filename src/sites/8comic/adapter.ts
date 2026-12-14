import type { SiteAdapter } from "../types";
import { fetchMeta$ } from "./meta";
import {
  EIGHT_COMIC_BASE_URL,
  EIGHT_COMIC_READER_URL,
  eightComicChapterURL,
  parseEightComicChapterID,
} from "./url";

const eightComicAdapter: SiteAdapter = {
  key: "8comic",
  baseURL: EIGHT_COMIC_BASE_URL,
  fetchMeta: fetchMeta$,
  getChapterURL: eightComicChapterURL,
  matchReaderURL(url) {
    if (
      url.origin !== EIGHT_COMIC_READER_URL ||
      !/^\/online\/new-[1-9]\d*\.html$/.test(url.pathname) ||
      url.searchParams.getAll("ch").length !== 1
    ) {
      return null;
    }
    try {
      return parseEightComicChapterID(
        `${url.pathname.slice(1)}?ch=${url.searchParams.get("ch")}`,
      ).chapterID;
    } catch {
      return null;
    }
  },
  matchLegacyChapterParam: (chapterParam) =>
    /^online\/new-\d+\.html\?ch=\d+[a-z]?(?:-\d+)?$/.test(chapterParam),
};

export default eightComicAdapter;
