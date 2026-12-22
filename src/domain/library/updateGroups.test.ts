import type { PopupFeedEntry } from "./feed";
import { getUpdateChapterTitle, groupUpdatesBySeries } from "./updateGroups";

function update(comicsID: string, chapterID: string, site = "dm5") {
  return { site, comicsID, chapterID } as PopupFeedEntry;
}

describe("groupUpdatesBySeries", () => {
  it("returns no groups for an empty feed", () => {
    expect(groupUpdatesBySeries([])).toEqual([]);
  });

  it("orders series by newest update and chapters oldest first", () => {
    const feed = [
      update("1", "c3"),
      update("2", "c9"),
      update("1", "c2"),
      update("1", "c1"),
    ];
    const groups = groupUpdatesBySeries(feed);

    expect(groups.map((group) => group.latest.chapterID)).toEqual(["c3", "c9"]);
    expect(groups[0].earliest.chapterID).toBe("c1");
    expect(groups[0].entries.map((entry) => entry.chapterID)).toEqual([
      "c1",
      "c2",
      "c3",
    ]);
    expect(feed[0].chapterID).toBe("c3");
  });

  it("keeps the same ID on different sites apart", () => {
    expect(
      groupUpdatesBySeries([update("1", "a"), update("1", "b", "mycomic")]),
    ).toHaveLength(2);
  });
});

it("falls back to the latest chapter title only for the latest chapter", () => {
  const entry = {
    updateChapterTitle: "",
    lastChapterID: "c2",
    lastChapterTitle: "Ch 2",
  } as PopupFeedEntry;
  expect(getUpdateChapterTitle({ ...entry, updateChapterID: "c2" })).toBe(
    "Ch 2",
  );
  expect(getUpdateChapterTitle({ ...entry, updateChapterID: "c1" })).toBe(
    "標題待更新",
  );
});
