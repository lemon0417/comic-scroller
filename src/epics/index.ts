import { devLog } from "@utils/devLog";
import { combineEpics } from "redux-observable";
import { EMPTY } from "rxjs";

import imageRetryEpic from "./imageRetryEpic";
import navigationEpic from "./navigationEpic";
import pendingChapterGateEpic from "./pendingChapterGateEpic";
import readerLocationEpic from "./readerLocationEpic";
import readerPreferencesEpic from "./readerPreferencesEpic";
import readerSyncEpic from "./readerSyncEpic";
import resizeEpic from "./resizeEpic";
import scrollEpic from "./scrollEpic";
import { getSiteReaderEpics } from "./sites/registry";
import subscribeEpic from "./subscribeEpic";
import type { AppEpic } from "./types";

const noopEpic: AppEpic = () => EMPTY;

export function createRootEpic(site: string) {
  const readerEpics = getSiteReaderEpics(site);
  devLog("reader:createRootEpic", {
    site,
    hasReaderEpics: Boolean(readerEpics),
  });
  const {
    fetchChapterEpic = noopEpic,
    fetchImgSrcEpic = noopEpic,
    fetchImgListEpic = noopEpic,
    updateReadEpic = noopEpic,
  } = readerEpics ?? {};

  return combineEpics(
    fetchChapterEpic,
    fetchImgSrcEpic,
    imageRetryEpic,
    pendingChapterGateEpic,
    scrollEpic,
    resizeEpic,
    navigationEpic,
    subscribeEpic,
    readerLocationEpic,
    readerSyncEpic,
    readerPreferencesEpic,
    fetchImgListEpic,
    updateReadEpic,
  );
}
