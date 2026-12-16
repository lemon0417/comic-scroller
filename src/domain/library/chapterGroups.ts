import type { ChapterGroup, SeriesChapterSnapshot } from "./series";

export type ChapterCheckpoints = {
  latestChapterID?: string;
  latestChapterIDsByGroup?: Record<string, string>;
};

export function validateChapterGroups(
  chapterList: string[],
  chapterGroups: ChapterGroup[],
) {
  if (!Array.isArray(chapterGroups) || chapterGroups.length === 0) {
    throw new Error("Chapter groups must be a non-empty list.");
  }
  const groupIDs = new Set<string>();
  const chapterIDs = new Set<string>();
  const flattened: string[] = [];
  for (const group of chapterGroups) {
    if (
      !group ||
      typeof group.id !== "string" ||
      !group.id.trim() ||
      group.id !== group.id.trim() ||
      groupIDs.has(group.id) ||
      !Array.isArray(group.chapterList) ||
      group.chapterList.length === 0
    ) {
      throw new Error("Invalid chapter group.");
    }
    groupIDs.add(group.id);
    for (const chapterID of group.chapterList) {
      if (
        typeof chapterID !== "string" ||
        !chapterID.trim() ||
        chapterID !== chapterID.trim() ||
        chapterIDs.has(chapterID)
      ) {
        throw new Error("Invalid chapter group membership.");
      }
      chapterIDs.add(chapterID);
      flattened.push(chapterID);
    }
  }
  if (
    flattened.length !== chapterList.length ||
    flattened.some((chapterID, index) => chapterID !== chapterList[index])
  ) {
    throw new Error("Chapter groups must match the chapter list.");
  }
}

export function getChapterGroupCheckpoints(chapterGroups: ChapterGroup[]) {
  return Object.fromEntries(
    chapterGroups.map(({ id, chapterList }) => [id, chapterList[0]]),
  );
}

/**
 * Chapters listed ahead of the stored checkpoint, newest first. A missing or
 * vanished checkpoint establishes a new baseline instead of reporting updates.
 */
export function diffNewChapterIDs(
  snapshot: Pick<SeriesChapterSnapshot, "chapterList" | "chapterGroups">,
  checkpoints: ChapterCheckpoints,
) {
  const newChapterIDs = new Set<string>();
  const collect = (chapterList: string[], checkpoint = "") => {
    const index = checkpoint ? chapterList.indexOf(checkpoint) : -1;
    for (const chapterID of chapterList.slice(0, Math.max(0, index))) {
      newChapterIDs.add(chapterID);
    }
  };

  if (snapshot.chapterGroups) {
    const byGroup = checkpoints.latestChapterIDsByGroup;
    for (const group of snapshot.chapterGroups) {
      collect(
        group.chapterList,
        byGroup && Object.hasOwn(byGroup, group.id) ? byGroup[group.id] : "",
      );
    }
  } else {
    collect(snapshot.chapterList, checkpoints.latestChapterID);
  }

  return snapshot.chapterList.filter((chapterID) =>
    newChapterIDs.has(chapterID),
  );
}
