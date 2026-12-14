import type { SiteAdapter } from "../types";
import { fetchMeta$ } from "./meta";
import {
  BAOZIMH_BASE_URL,
  BAOZIMH_READER_URL,
  baozimhChapterURL,
  parseBaozimhChapterURL,
} from "./url";

const baozimhAdapter: SiteAdapter = {
  key: "baozimh",
  baseURL: BAOZIMH_BASE_URL,
  fetchMeta: fetchMeta$,
  getChapterURL: baozimhChapterURL,
  matchReaderURL(url) {
    if (![BAOZIMH_BASE_URL, BAOZIMH_READER_URL].includes(url.origin)) {
      return null;
    }
    try {
      return parseBaozimhChapterURL(url.href).chapterID;
    } catch {
      return null;
    }
  },
};

export default baozimhAdapter;
