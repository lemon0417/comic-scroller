import type { SiteAdapter } from "../types";
import { fetchMeta$ } from "./meta";
import { MANHUAGUI_BASE_URL, manhuaguiChapterURL } from "./url";

const MANHUAGUI_CHAPTER_PATH = /^\/comic\/\d+\/\d+\.html$/;

const manhuaguiAdapter: SiteAdapter = {
  key: "manhuagui",
  baseURL: MANHUAGUI_BASE_URL,
  fetchMeta: fetchMeta$,
  getChapterURL: manhuaguiChapterURL,
  matchReaderURL(url) {
    if (
      url.origin !== MANHUAGUI_BASE_URL ||
      !MANHUAGUI_CHAPTER_PATH.test(url.pathname)
    ) {
      return null;
    }
    return url.pathname.slice(1);
  },
  matchLegacyChapterParam: (chapterParam) =>
    /^comic\/\d+\/\d+\.html$/.test(chapterParam),
};

export default manhuaguiAdapter;
