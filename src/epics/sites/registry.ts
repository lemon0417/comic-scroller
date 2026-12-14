import { isSiteKey, type SiteKey } from "@domain/library";
import type { AppEpic } from "@epics/types";

import * as eightComic from "./8comic";
import * as baozimh from "./baozimh";
import * as dm5 from "./dm5";
import * as manhuagui from "./manhuagui";
import * as myComic from "./mycomic";

type SiteReaderEpics = {
  fetchChapterEpic: AppEpic;
  fetchImgSrcEpic: AppEpic;
  fetchImgListEpic: AppEpic;
  updateReadEpic: AppEpic;
};

const readerEpicsBySite: Readonly<Record<SiteKey, SiteReaderEpics>> = {
  mycomic: {
    fetchChapterEpic: myComic.fetchChapterEpic,
    fetchImgSrcEpic: myComic.fetchImgSrcEpic,
    fetchImgListEpic: myComic.fetchImgListEpic,
    updateReadEpic: myComic.updateReadEpic,
  },
  baozimh: {
    fetchChapterEpic: baozimh.fetchChapterEpic,
    fetchImgSrcEpic: baozimh.fetchImgSrcEpic,
    fetchImgListEpic: baozimh.fetchImgListEpic,
    updateReadEpic: baozimh.updateReadEpic,
  },
  manhuagui: {
    fetchChapterEpic: manhuagui.fetchChapterEpic,
    fetchImgSrcEpic: manhuagui.fetchImgSrcEpic,
    fetchImgListEpic: manhuagui.fetchImgListEpic,
    updateReadEpic: manhuagui.updateReadEpic,
  },
  dm5: {
    fetchChapterEpic: dm5.fetchChapterEpic,
    fetchImgSrcEpic: dm5.fetchImgSrcEpic,
    fetchImgListEpic: dm5.fetchImgListEpic,
    updateReadEpic: dm5.updateReadEpic,
  },
  "8comic": {
    fetchChapterEpic: eightComic.fetchChapterEpic,
    fetchImgSrcEpic: eightComic.fetchImgSrcEpic,
    fetchImgListEpic: eightComic.fetchImgListEpic,
    updateReadEpic: eightComic.updateReadEpic,
  },
};

export function getSiteReaderEpics(site: string): SiteReaderEpics | undefined {
  return isSiteKey(site) ? readerEpicsBySite[site] : undefined;
}
