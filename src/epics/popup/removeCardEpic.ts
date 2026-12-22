import {
  finishLibraryRemoval,
  hydratePopupFeed,
  type RemoveCardPayload,
  REQUEST_CLEANUP_UNSUBSCRIBED_SERIES,
  REQUEST_DISMISS_ALL_UPDATES,
  REQUEST_REMOVE_CARD,
  setLibrarySyncStatus,
  setPopupNotice,
} from "@domain/actions/popup";
import {
  buildSeriesKey,
  createEmptyLibrarySyncStatus,
  getPopupUpdateCount,
} from "@domain/library";
import {
  cleanupUnsubscribedSeries,
  dismissAllUpdates,
  dismissSeriesUpdate,
  getPopupFeedSnapshot,
  pushLibrarySyncIfEnabled,
  removeSeriesFromHistory,
  unsubscribeSeriesByKey,
} from "@infra/services/library/popup";
import { ofType } from "redux-observable";
import { defer, from } from "rxjs";
import { catchError, exhaustMap, mergeMap } from "rxjs/operators";

import type { PopupEpic } from "../types";

function getRemoveErrorMessage(payload: RemoveCardPayload | null) {
  if (payload?.category === "history") {
    return "移除閱讀紀錄失敗，請稍後再試。";
  }
  if (payload?.category === "subscribe") {
    return payload.clearSeriesData
      ? "清除作品資料失敗，請稍後再試。"
      : "取消追蹤失敗，請稍後再試。";
  }
  return "略過更新失敗，請稍後再試。";
}

function getCleanupMessage(removedSeriesCount: number) {
  return removedSeriesCount
    ? `已清理 ${removedSeriesCount} 部未追蹤作品。`
    : "沒有需要清理的未追蹤作品。";
}

function getDismissAllMessage(dismissedCount: number) {
  return dismissedCount
    ? `已略過 ${dismissedCount} 個新章節。`
    : "沒有需要略過的更新。";
}

const removeCardEpic: PopupEpic = (action$, state$) =>
  action$.pipe(
    ofType(
      REQUEST_REMOVE_CARD,
      REQUEST_CLEANUP_UNSUBSCRIBED_SERIES,
      REQUEST_DISMISS_ALL_UPDATES,
    ),
    exhaustMap((action) => {
      const payload =
        action.type === REQUEST_REMOVE_CARD ? action.payload : null;
      const { category, comicsID, chapterID, clearSeriesData, site } =
        payload ?? {};

      if (payload && (!category || !comicsID || !site)) {
        return [finishLibraryRemoval()];
      }

      return defer(async () => {
        let successMessage = "";
        if (action.type === REQUEST_CLEANUP_UNSUBSCRIBED_SERIES) {
          const { removedSeriesCount } = await cleanupUnsubscribedSeries();
          successMessage = getCleanupMessage(removedSeriesCount);
        } else if (action.type === REQUEST_DISMISS_ALL_UPDATES) {
          successMessage = getDismissAllMessage(await dismissAllUpdates());
        } else if (site && comicsID) {
          if (category === "history") {
            await removeSeriesFromHistory(site, comicsID);
          } else if (category === "subscribe") {
            await unsubscribeSeriesByKey(buildSeriesKey(site, comicsID), {
              clearSeriesData: clearSeriesData === true,
            });
          } else {
            await dismissSeriesUpdate(site, comicsID, chapterID);
          }
        }
        const librarySyncStatus = await pushLibrarySyncIfEnabled().catch(() =>
          createEmptyLibrarySyncStatus({
            ...state$?.value?.popup?.librarySyncStatus,
            lastError: "同步失敗，請稍後再試。",
          }),
        );
        const feed = await getPopupFeedSnapshot();
        const count = getPopupUpdateCount(feed);
        await chrome.action.setBadgeText({ text: count ? String(count) : "" });
        return [
          hydratePopupFeed(feed, "load"),
          setLibrarySyncStatus(librarySyncStatus),
          finishLibraryRemoval(),
          ...(successMessage
            ? [setPopupNotice(successMessage, "success")]
            : []),
        ];
      }).pipe(
        mergeMap((actions) => from(actions)),
        catchError(() =>
          from([
            finishLibraryRemoval(),
            setPopupNotice(
              action.type === REQUEST_CLEANUP_UNSUBSCRIBED_SERIES
                ? "清理未追蹤作品失敗，請稍後再試。"
                : getRemoveErrorMessage(payload),
            ),
          ]),
        ),
      );
    }),
  );

export default removeCardEpic;
