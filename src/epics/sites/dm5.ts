import {
  FETCH_IMAGE_SRC,
  imageLoadFailed,
  loadImgSrc,
} from "@domain/actions/reader";
import { buildSeriesKey } from "@domain/library";
import { getSeriesCover } from "@infra/services/library/reader";
import { parseDm5ChapterPage, resolveDm5ImageUrl } from "@sites/dm5/chapter";
import { fetchMeta$ } from "@sites/dm5/meta";
import { devLog } from "@utils/devLog";
import { ofType } from "redux-observable";
import { EMPTY, from, of, timeout } from "rxjs";
import { ajax } from "rxjs/ajax";
import {
  catchError,
  finalize,
  mergeMap,
  filter as rxFilter,
  map as rxMap,
} from "rxjs/operators";

import type { AppEpic } from "../types";
import {
  createFetchChapterEpic,
  createFetchImgListEpic,
  createUpdateReadEpic,
  getRequestedImageIds,
} from "./readerFlow";

const baseURL = "https://www.dm5.com";
export const DM5_CHAPTER_REQUEST_TIMEOUT_MS = 10000;
export const DM5_IMAGE_REQUEST_TIMEOUT_MS = 10000;
const isDm5PaywalledImageList = (imgList: Array<{ type?: string }>) =>
  imgList[0]?.type === "paywall";
const inFlightImageSrcRequests = new Set<string>();
// Series whose cover was already fetched in this reader tab.
const refreshedCoverSeries = new Set<string>();

function buildImageRequestKey(id: number, src: string) {
  return `${id}:${src}`;
}

function fetchImgs$(chapterID: string) {
  devLog("dm5:fetchImgs:start", {
    chapterID,
    url: `${baseURL}/${chapterID}/`,
  });

  return ajax({
    url: `${baseURL}/${chapterID}/`,
    responseType: "text",
  }).pipe(
    timeout({ first: DM5_CHAPTER_REQUEST_TIMEOUT_MS }),
    mergeMap(function fetchImgPageHandler({ response }) {
      const html =
        typeof response === "string" ? response : String(response ?? "");
      const parsedChapter = parseDm5ChapterPage(html, chapterID);
      devLog("dm5:fetchImgs:parsed", {
        chapterID: parsedChapter.chapterID,
        seriesSlug: parsedChapter.seriesSlug,
        imgListLength: parsedChapter.imgList.length,
        firstSrc: parsedChapter.imgList[0]?.src || "",
        firstCID: parsedChapter.imgList[0]?.cid || "",
        hasFirstKey: Boolean(parsedChapter.imgList[0]?.key),
      });
      return of(parsedChapter);
    }),
    catchError((error) => {
      devLog("dm5:fetchImgs:error", {
        chapterID,
        reason: error instanceof Error ? error.message : String(error),
      });
      return EMPTY;
    }),
  );
}

function fetchChapterImages$(chapterID: string) {
  return fetchImgs$(chapterID).pipe(
    mergeMap((payload) => {
      const canPreloadPreviousChapter = !isDm5PaywalledImageList(
        payload.imgList,
      );
      const comicUrl = `${baseURL}/${payload.seriesSlug}/`;
      devLog("dm5:fetchChapter:resolvedComic", {
        actionChapterID: chapterID,
        chapterID: payload.chapterID,
        seriesSlug: payload.seriesSlug,
        comicUrl,
        imgListLength: payload.imgList.length,
      });
      return of({
        chapterID: payload.chapterID,
        seriesID: payload.seriesSlug,
        comicUrl,
        imgList: payload.imgList,
        canPreloadPreviousChapter,
      });
    }),
  );
}

export const fetchImgSrcEpic: AppEpic = (action$, state$) =>
  action$.pipe(
    ofType(FETCH_IMAGE_SRC),
    mergeMap((action) => {
      const { begin, end } = action;
      const { result, entity } = state$.value.comics.imageList;
      return from(getRequestedImageIds({ begin, end, result })).pipe(
        rxFilter((item: number) => {
          return entity[item].loading && entity[item].type !== "end";
        }),
        mergeMap((id: number) => {
          const currentEntity = entity[id];
          const requestUrl = String(
            currentEntity?.requestSrc || currentEntity?.src || "",
          );
          const requestKey = buildImageRequestKey(id, requestUrl);
          if (!requestUrl || inFlightImageSrcRequests.has(requestKey)) {
            return EMPTY;
          }

          inFlightImageSrcRequests.add(requestKey);
          return ajax({
            url: requestUrl,
            responseType: "text",
            headers: {
              "Content-Type": "text/html; charset=utf-8",
            },
          }).pipe(
            timeout({ first: DM5_IMAGE_REQUEST_TIMEOUT_MS }),
            mergeMap(function fetchImgSrcHandler({ response }) {
              const responseText =
                typeof response === "string"
                  ? response
                  : String(response ?? "");
              const resolved = resolveDm5ImageUrl(responseText, currentEntity);
              const latestEntity = state$.value.comics.imageList.entity[id];
              if (!latestEntity || latestEntity.src !== requestUrl) {
                return EMPTY;
              }
              if (!resolved) {
                devLog("dm5:fetchImgSrc:empty", {
                  attempt: (currentEntity?.autoRetryCount || 0) + 1,
                  id,
                  requestUrl,
                });
                return of(imageLoadFailed(id, "resolve"));
              }
              return of(loadImgSrc(resolved, id));
            }),
            catchError((error) => {
              devLog("dm5:fetchImgSrc:error", {
                attempt: (currentEntity?.autoRetryCount || 0) + 1,
                id,
                requestUrl,
                reason: error instanceof Error ? error.message : String(error),
              });
              return of(imageLoadFailed(id, "resolve"));
            }),
            finalize(() => {
              inFlightImageSrcRequests.delete(requestKey);
            }),
          );
        }),
      );
    }),
  );

export const fetchImgListEpic = createFetchImgListEpic(fetchChapterImages$);

export const fetchChapterEpic = createFetchChapterEpic({
  site: "dm5",
  baseURL,
  fetchChapterImages$,
  fetchMeta$,
  onMetaLoaded: (payload, meta) => {
    if (meta.cover) {
      refreshedCoverSeries.add(buildSeriesKey("dm5", payload.seriesID));
    }
    devLog("dm5:fetchChapter:metaLoaded", {
      seriesSlug: payload.seriesID,
      title: meta.title || "",
      cover: meta.cover,
      chapterListLength: meta.chapterList.length,
      currentChapterID: payload.chapterID,
    });
  },
  // RSS has no cover, so refreshing it costs one extra request per series.
  resolveFetchMetaOptions$: (payload) => {
    const seriesKey = buildSeriesKey("dm5", payload.seriesID);
    if (!refreshedCoverSeries.has(seriesKey)) {
      return of({ includeCover: true, deferCover: true });
    }
    return from(getSeriesCover(seriesKey)).pipe(
      rxMap((cover) => ({ includeCover: !cover, deferCover: !cover })),
    );
  },
});

export const updateReadEpic = createUpdateReadEpic("dm5");
