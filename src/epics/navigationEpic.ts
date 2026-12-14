import {
  fetchImgList,
  NAVIGATE_CHAPTER,
  resetImg,
  updateChapterLatestIndex,
  updateRead,
} from "@domain/actions/reader";
import { ofType } from "redux-observable";
import { mergeMap } from "rxjs/operators";

import type { AppEpic } from "./types";

const navigationEpic: AppEpic = (action$) =>
  action$.pipe(
    ofType(NAVIGATE_CHAPTER),
    mergeMap((action) => {
      const { index } = action as { index: number };
      return [
        resetImg(),
        updateRead(index),
        updateChapterLatestIndex(index),
        fetchImgList(index),
      ];
    }),
  );

export default navigationEpic;
