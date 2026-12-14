import {
  REQUEST_DISMISS_EXTENSION_RELEASE_NOTICE,
  setExtensionReleaseNotice,
} from "@domain/actions/popup";
import {
  dismissExtensionReleaseNotice,
  getExtensionReleaseNotice,
} from "@infra/services/extensionRelease";
import { ofType } from "redux-observable";
import { from, of } from "rxjs";
import { catchError, mergeMap } from "rxjs/operators";

import type { PopupEpic } from "../types";

const releaseNoticeEpic: PopupEpic = (action$) =>
  action$.pipe(
    ofType(REQUEST_DISMISS_EXTENSION_RELEASE_NOTICE),
    mergeMap((action) => {
      const latestVersion = action.payload.latestVersion;
      if (!latestVersion) {
        return [];
      }

      return from(dismissExtensionReleaseNotice(latestVersion)).pipe(
        mergeMap(() =>
          from(getExtensionReleaseNotice()).pipe(
            mergeMap((notice) => [setExtensionReleaseNotice(notice)]),
          ),
        ),
        catchError(() => of(setExtensionReleaseNotice(null))),
      );
    }),
  );

export default releaseNoticeEpic;
