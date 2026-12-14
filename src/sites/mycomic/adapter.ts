import type { SiteAdapter } from "../types";
import { fetchMeta$ } from "./meta";
import {
  MYCOMIC_BASE_URL,
  myComicChapterURL,
  parseMyComicChapterURL,
} from "./url";

const myComicAdapter: SiteAdapter = {
  key: "mycomic",
  baseURL: MYCOMIC_BASE_URL,
  fetchMeta: fetchMeta$,
  getChapterURL: myComicChapterURL,
  matchReaderURL(url) {
    if (url.origin !== MYCOMIC_BASE_URL) return null;
    try {
      return parseMyComicChapterURL(url.href);
    } catch {
      return null;
    }
  },
};

export default myComicAdapter;
