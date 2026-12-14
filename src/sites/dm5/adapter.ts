import type { SiteAdapter } from "../types";
import { fetchMeta$ } from "./meta";
import { dm5ChapterURL } from "./url";

const DM5_READER_HOSTNAMES = ["www.dm5.com", "tel.dm5.com"];

const dm5Adapter: SiteAdapter = {
  key: "dm5",
  baseURL: "https://www.dm5.com",
  fetchMeta: fetchMeta$,
  getChapterURL: dm5ChapterURL,
  matchReaderURL(url) {
    if (!DM5_READER_HOSTNAMES.includes(url.hostname)) return null;
    return /^\/(m\d+)\/?$/.exec(url.pathname)?.[1] ?? null;
  },
  matchLegacyChapterParam: (chapterParam) => /^m\d+$/i.test(chapterParam),
};

export default dm5Adapter;
