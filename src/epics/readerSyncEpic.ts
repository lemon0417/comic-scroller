import type { ReaderAction } from "@domain/actions/reader";
import {
  fetchImgList,
  finishReaderSubscription,
  invalidateReaderPersistence,
  syncReaderSeriesState,
  updateComicsID,
  updateSubscribe,
} from "@domain/actions/reader";
import { parseSeriesKey } from "@domain/library";
import type { RootState } from "@domain/reducers";
import { projectReaderSeriesState } from "@domain/reducers/comics";
import {
  getReaderSeriesState,
  getReaderSeriesSyncState,
  subscribeToLibrarySignal,
} from "@infra/services/library/reader";
import { devLog } from "@utils/devLog";
import { closeCurrentTab } from "@utils/navigation";
import { concat, defer, EMPTY, from, of } from "rxjs";
import { catchError, filter, map, switchMap } from "rxjs/operators";

import { observeLibrarySignals } from "./librarySignal";
import type { AppEpic } from "./types";

type ReaderLibrarySignal = Parameters<
  Parameters<typeof subscribeToLibrarySignal>[0]
>[0];

function coversSeries(signal: ReaderLibrarySignal, seriesKey: string) {
  const seriesKeys = Array.isArray(signal.seriesKeys) ? signal.seriesKeys : [];
  return seriesKeys.length === 0 || seriesKeys.includes(seriesKey);
}

export function isReaderLibrarySignalRelevant(
  signal: ReaderLibrarySignal,
  seriesKey: string,
) {
  if (!seriesKey || !signal || !Array.isArray(signal.scopes)) {
    return false;
  }

  return (
    coversSeries(signal, seriesKey) || signal.scopes.includes("subscriptions")
  );
}

function closeMissingSeries(subscriptionPending: boolean) {
  return concat(
    of(invalidateReaderPersistence()),
    subscriptionPending
      ? EMPTY
      : defer(() => from(closeCurrentTab())).pipe(
          catchError((error: unknown) => {
            devLog("reader:close-missing-series-failed", error);
            return EMPTY;
          }),
          switchMap(() => EMPTY),
        ),
  );
}

/** Points the reader at the new key, so its progress is saved there. */
function followMovedSeries(
  comics: RootState["comics"],
  nextKey: string,
): ReaderAction[] {
  return [
    updateComicsID(parseSeriesKey(nextKey).comicsID),
    // The pending request was for the old key and can no longer finish.
    ...(comics.subscriptionPending
      ? [
          finishReaderSubscription(
            nextKey,
            comics.subscribe ? "取消追蹤失敗，請稍後再試。" : "",
            true,
          ),
        ]
      : []),
  ];
}

function getLiveChapterPreloadActions(
  comics: RootState["comics"],
  projectedComics: RootState["comics"],
): ReaderAction[] {
  if (
    comics.pendingChapterGate ||
    !comics.canPreloadPreviousChapter ||
    comics.chapterList.length === 0 ||
    comics.imageList.result.length === 0
  ) {
    return [];
  }

  const previousFrontierIndex =
    comics.chapterLatestIndex >= 0 ? comics.chapterLatestIndex : 0;
  const frontierChapterID = comics.chapterList[previousFrontierIndex] || "";
  const nextFrontierIndex =
    projectedComics.chapterList.indexOf(frontierChapterID);
  if (nextFrontierIndex <= previousFrontierIndex) {
    return [];
  }

  const preloadIndex = nextFrontierIndex - 1;
  const preloadChapterID = projectedComics.chapterList[preloadIndex] || "";
  const alreadyLoaded = comics.imageList.result.some(
    (imageID) => comics.imageList.entity[imageID]?.chapter === preloadChapterID,
  );
  if (!preloadChapterID || alreadyLoaded) {
    return [];
  }

  return [fetchImgList(preloadIndex)];
}

const readerSyncEpic: AppEpic = (_action$, state$) => {
  let needsFullHydration = false;

  return observeLibrarySignals(subscribeToLibrarySignal).pipe(
    map((signal) => ({
      signal,
      seriesKey: String(state$.value.comics.seriesKey || ""),
    })),
    filter(({ signal, seriesKey }) =>
      isReaderLibrarySignalRelevant(signal, seriesKey),
    ),
    map(({ signal, seriesKey }) => {
      needsFullHydration =
        needsFullHydration ||
        // Series that a batched signal does not list kept their chapters.
        (signal.scopes.includes("chapters") && coversSeries(signal, seriesKey));
      const movedTo =
        signal.movedSeries?.from === seriesKey ? signal.movedSeries.to : "";
      return { needsFullHydration, movedTo, seriesKey: movedTo || seriesKey };
    }),
    switchMap(({ needsFullHydration: shouldHydrate, movedTo, seriesKey }) => {
      if (!shouldHydrate) {
        return defer(() => from(getReaderSeriesSyncState(seriesKey))).pipe(
          switchMap(({ exists, subscribed }) => {
            if (state$.value.comics.seriesKey !== seriesKey) {
              return EMPTY;
            }
            if (exists) {
              return of(updateSubscribe(subscribed));
            }
            return closeMissingSeries(
              Boolean(state$.value.comics.subscriptionPending),
            );
          }),
          catchError((error: unknown) => {
            devLog("reader:library-sync-failed", error);
            return EMPTY;
          }),
        );
      }

      const hydrate$ = defer(() => from(getReaderSeriesState(seriesKey))).pipe(
        switchMap(({ series, subscribed }) => {
          if (state$.value.comics.seriesKey !== seriesKey) {
            return EMPTY;
          }

          needsFullHydration = false;
          if (!series) {
            return closeMissingSeries(
              Boolean(state$.value.comics.subscriptionPending),
            );
          }

          const comics = state$.value.comics;
          const readerSeries = {
            title: series.title || "",
            chapterList: series.chapterList,
            chapters: Object.fromEntries(
              Object.entries(series.chapters).map(([chapterID, chapter]) => [
                chapterID,
                { title: chapter.title || "" },
              ]),
            ),
            read: series.read,
            subscribed,
          };
          const projectedComics = projectReaderSeriesState(
            comics,
            readerSeries,
          );
          return from([
            syncReaderSeriesState(readerSeries),
            ...getLiveChapterPreloadActions(comics, projectedComics),
          ] as ReaderAction[]);
        }),
        catchError((error: unknown) => {
          devLog("reader:library-sync-failed", error);
          return EMPTY;
        }),
      );
      return movedTo
        ? concat(followMovedSeries(state$.value.comics, movedTo), hydrate$)
        : hydrate$;
    }),
  );
};

export default readerSyncEpic;
