import type {
  ComicsImageRecord,
  ComicsImageSource,
  ComicsState,
  PendingChapterGateRecord,
} from "./types";

export function appendImageListToState(
  state: ComicsState,
  data: ComicsImageSource[],
): ComicsState {
  if (data.length === 0) {
    return state;
  }

  const imageStartIndex = state.nextImageId;
  return syncReadyChaptersForAppendedImages({
    ...state,
    chapterLoadStatus: "ready",
    nextImageId: imageStartIndex + data.length + 1,
    imageList: {
      ...state.imageList,
      result: [
        ...state.imageList.result,
        ...Array.from({ length: data.length }, (_v, k) => k + imageStartIndex),
        data.length + imageStartIndex,
      ],
      entity: {
        ...state.imageList.entity,
        ...Object.fromEntries(
          data.map((item, k): [number, ComicsImageRecord] => [
            imageStartIndex + k,
            {
              ...item,
              autoRetryCount: 0,
              loading: item.type !== "paywall",
              height: item.type === "paywall" ? 320 : 1400,
              loadError: null,
              requestSrc: item.src,
              type: item.type || "image",
              naturalWidth: 0,
              naturalHeight: 0,
            },
          ]),
        ),
        [data.length + imageStartIndex]: {
          autoRetryCount: 0,
          type: "end",
          chapter: data[0].chapter,
          loadError: null,
          requestSrc: "",
          src: "",
          loading: false,
          height: 72,
          naturalWidth: 0,
          naturalHeight: 0,
        },
      },
    },
  });
}

function canAppendPendingChapter(
  state: ComicsState,
  gate: PendingChapterGateRecord | null,
) {
  return Boolean(
    gate &&
      gate.status === "queued" &&
      gate.imgList?.length &&
      gate.readerGeneration === state.readerGeneration &&
      state.readyChapters[gate.blockingChapterId],
  );
}

function isReadableChapterImage(record: ComicsImageRecord) {
  return record.type !== "end" && record.type !== "paywall";
}

function isSettledReadableChapterImage(record: ComicsImageRecord) {
  return Boolean(record.naturalHeight > 0 || record.loadError);
}

function isChapterReady(
  imageList: ComicsState["imageList"],
  chapterID: string,
) {
  if (!chapterID) {
    return false;
  }

  let hasChapterRecord = false;
  let tailReadableRecord: ComicsImageRecord | null = null;
  for (const imageID of imageList.result) {
    const record = imageList.entity[imageID];
    if (!record || record.chapter !== chapterID) {
      continue;
    }

    hasChapterRecord = true;
    if (isReadableChapterImage(record)) {
      tailReadableRecord = record;
    }
  }

  if (!hasChapterRecord) {
    return false;
  }
  if (!tailReadableRecord) {
    return true;
  }
  return isSettledReadableChapterImage(tailReadableRecord);
}

export function syncReadyChapter(
  readyChapters: ComicsState["readyChapters"],
  imageList: ComicsState["imageList"],
  chapterID: string,
) {
  if (!chapterID) {
    return readyChapters;
  }

  const isReady = isChapterReady(imageList, chapterID);
  if (isReady) {
    if (readyChapters[chapterID]) {
      return readyChapters;
    }
    const nextReadyChapters: ComicsState["readyChapters"] = {
      ...readyChapters,
    };
    nextReadyChapters[chapterID] = true;
    return nextReadyChapters;
  }

  if (!readyChapters[chapterID]) {
    return readyChapters;
  }

  const nextReadyChapters = { ...readyChapters };
  delete nextReadyChapters[chapterID];
  return nextReadyChapters;
}

function syncReadyChaptersForAppendedImages(state: ComicsState) {
  const chapterIDs: string[] = [];
  for (const imageID of state.imageList.result) {
    const chapterID = state.imageList.entity[imageID]?.chapter;
    if (chapterID && !chapterIDs.includes(chapterID)) {
      chapterIDs.push(chapterID);
    }
  }

  let readyChapters = state.readyChapters;
  for (let index = 0; index < chapterIDs.length; index += 1) {
    const chapterID = chapterIDs[index];
    readyChapters = syncReadyChapter(readyChapters, state.imageList, chapterID);
  }

  return readyChapters === state.readyChapters
    ? state
    : {
        ...state,
        readyChapters,
      };
}

export function appendPendingChapterToState(state: ComicsState): ComicsState {
  const gate = state.pendingChapterGate;
  if (!canAppendPendingChapter(state, gate) || !gate?.imgList) {
    return state;
  }

  const nextState = appendImageListToState(
    {
      ...state,
      pendingChapterGate: null,
    },
    gate.imgList,
  );

  return {
    ...nextState,
    canPreloadPreviousChapter: gate.canPreloadPreviousChapter !== false,
  };
}
