import {
  hydrateFollowingView,
  REQUEST_POPUP_DATA,
  SET_FOLLOWING_VIEW,
} from "@domain/actions/popup";
import {
  loadFollowingView,
  saveFollowingView,
} from "@infra/services/uiPreferences";
import { ofType } from "redux-observable";
import { defer, EMPTY, merge } from "rxjs";
import {
  catchError,
  concatMap,
  filter,
  ignoreElements,
  map,
  switchMap,
  take,
  takeUntil,
} from "rxjs/operators";

import type { PopupEpic } from "../types";

const preferencesEpic: PopupEpic = (action$) => {
  const change$ = action$.pipe(ofType(SET_FOLLOWING_VIEW));
  return merge(
    // Only the manage page shows this setting.
    action$.pipe(
      ofType(REQUEST_POPUP_DATA),
      filter((action) => action.payload?.view === "manage"),
      take(1),
      switchMap(() =>
        defer(loadFollowingView).pipe(
          map(hydrateFollowingView),
          catchError(() => EMPTY),
        ),
      ),
      takeUntil(change$),
    ),
    change$.pipe(
      concatMap((action) =>
        defer(() => saveFollowingView(action.view)).pipe(
          ignoreElements(),
          catchError(() => EMPTY),
        ),
      ),
    ),
  );
};

export default preferencesEpic;
