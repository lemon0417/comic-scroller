import { uniqueStrings } from "@domain/library";

import type {
  ComicsChapterRecord,
  ComicsState,
  ReaderSeriesSyncPayload,
} from "./types";

export function resolveCurrentChapterTitle(input: {
  chapterList: string[];
  chapters: Record<string, ComicsChapterRecord>;
  chapterNowIndex: number;
}) {
  const chapterID = input.chapterList[input.chapterNowIndex];
  return chapterID ? input.chapters[chapterID]?.title || "" : "";
}

export function buildChapterIndexMap(chapterList: string[]) {
  return chapterList.reduce<Record<string, number>>((acc, chapterID, index) => {
    if (chapterID) {
      acc[chapterID] = index;
    }
    return acc;
  }, {});
}

function mergeRetainedChapterIDs(
  currentChapterList: string[],
  incomingChapterList: string[],
  retainedChapterIDs: Set<string>,
) {
  const incomingChapterIDs = new Set(incomingChapterList);
  const retainedBefore = new Map<string, string[]>();
  const retainedAtEnd: string[] = [];
  let nextAnchor = "";

  for (let index = currentChapterList.length - 1; index >= 0; index -= 1) {
    const chapterID = currentChapterList[index];
    if (incomingChapterIDs.has(chapterID)) {
      nextAnchor = chapterID;
      continue;
    }
    if (!retainedChapterIDs.has(chapterID)) {
      continue;
    }

    if (!nextAnchor) {
      retainedAtEnd.unshift(chapterID);
      continue;
    }

    retainedBefore.set(nextAnchor, [
      chapterID,
      ...(retainedBefore.get(nextAnchor) || []),
    ]);
  }

  return uniqueStrings([
    ...incomingChapterList.flatMap((chapterID) => [
      ...(retainedBefore.get(chapterID) || []),
      chapterID,
    ]),
    ...retainedAtEnd,
  ]);
}

export function projectReaderSeriesState(
  state: ComicsState,
  payload: ReaderSeriesSyncPayload,
): ComicsState {
  const incomingChapterList = uniqueStrings(payload.chapterList);
  const incomingChapterIDs = new Set(incomingChapterList);
  const currentChapterID = state.chapterList[state.chapterNowIndex] || "";
  const frontierChapterID =
    state.chapterList[
      state.chapterLatestIndex >= 0 ? state.chapterLatestIndex : 0
    ] || "";
  const loadedChapterIDs = new Set(
    state.imageList.result
      .map((imageID) => state.imageList.entity[imageID]?.chapter || "")
      .filter(Boolean),
  );
  if (currentChapterID) {
    loadedChapterIDs.add(currentChapterID);
  }
  if (state.pendingChapterGate?.chapterId) {
    loadedChapterIDs.add(state.pendingChapterGate.chapterId);
  }
  if (state.pendingChapterGate?.blockingChapterId) {
    loadedChapterIDs.add(state.pendingChapterGate.blockingChapterId);
  }

  const retainedChapterIDs = new Set(
    state.chapterList.filter(
      (chapterID) =>
        loadedChapterIDs.has(chapterID) && !incomingChapterIDs.has(chapterID),
    ),
  );
  const chapterList = mergeRetainedChapterIDs(
    state.chapterList,
    incomingChapterList,
    retainedChapterIDs,
  );
  const chapters = Object.fromEntries(
    chapterList.flatMap((chapterID) => {
      const chapter = payload.chapters[chapterID] || state.chapters[chapterID];
      return chapter ? [[chapterID, chapter] as const] : [];
    }),
  );
  const resolvedChapterNowIndex = currentChapterID
    ? chapterList.indexOf(currentChapterID)
    : -1;
  const chapterNowIndex =
    resolvedChapterNowIndex >= 0
      ? resolvedChapterNowIndex
      : Math.max(0, Math.min(state.chapterNowIndex, chapterList.length - 1));
  const resolvedChapterLatestIndex = frontierChapterID
    ? chapterList.indexOf(frontierChapterID)
    : -1;
  const chapterLatestIndex =
    resolvedChapterLatestIndex >= 0
      ? resolvedChapterLatestIndex
      : Math.min(state.chapterLatestIndex, chapterList.length - 1);
  const pendingChapterIndex = state.pendingChapterGate
    ? chapterList.indexOf(state.pendingChapterGate.chapterId)
    : -1;

  return {
    ...state,
    title: payload.title,
    subscribe: payload.subscribed,
    read: uniqueStrings(payload.read),
    chapters,
    chapterList,
    chapterNowIndex,
    chapterLatestIndex,
    currentChapterTitle: resolveCurrentChapterTitle({
      chapterList,
      chapters,
      chapterNowIndex,
    }),
    pendingChapterGate:
      state.pendingChapterGate && pendingChapterIndex >= 0
        ? {
            ...state.pendingChapterGate,
            chapterIndex: pendingChapterIndex,
          }
        : state.pendingChapterGate,
  };
}
