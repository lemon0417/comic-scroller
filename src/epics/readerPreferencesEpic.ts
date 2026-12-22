import {
  hydrateReaderBackground,
  SET_READER_BACKGROUND,
} from "@domain/actions/reader";
import {
  loadReaderBackground,
  saveReaderBackground,
} from "@infra/services/uiPreferences";
import { ofType } from "redux-observable";
import { defer, EMPTY, merge } from "rxjs";
import {
  catchError,
  concatMap,
  ignoreElements,
  map,
  takeUntil,
} from "rxjs/operators";

import type { AppEpic } from "./types";

const readerPreferencesEpic: AppEpic = (action$) => {
  const change$ = action$.pipe(ofType(SET_READER_BACKGROUND));
  return merge(
    // A choice made before the stored value arrives must win.
    defer(loadReaderBackground).pipe(
      map(hydrateReaderBackground),
      takeUntil(change$),
      catchError(() => EMPTY),
    ),
    change$.pipe(
      concatMap((action) =>
        defer(() => saveReaderBackground(action.background)).pipe(
          ignoreElements(),
          catchError(() => EMPTY),
        ),
      ),
    ),
  );
};

export default readerPreferencesEpic;
