import { diffNewChapterIDs } from "./chapterGroups";

describe("diffNewChapterIDs", () => {
  it.each([
    [
      "chapters ahead of the checkpoint",
      ["m3", "m2", "m1"],
      "m1",
      ["m3", "m2"],
    ],
    ["no new chapters", ["m2", "m1"], "m2", []],
    ["an empty checkpoint as a baseline", ["m3", "m2", "m1"], "", []],
    ["a vanished checkpoint as a baseline", ["m3", "m2", "m1"], "m404", []],
    ["backfills after the checkpoint", ["m3", "m2-extra", "m2"], "m3", []],
  ])("treats %s", (_name, chapterList, latestChapterID, expected) => {
    expect(diffNewChapterIDs({ chapterList }, { latestChapterID })).toEqual(
      expected,
    );
  });

  it.each([
    [
      "new chapters in each group",
      [
        ["volume", ["v2", "v1"]],
        ["extra", ["e2", "e1"]],
        ["single", ["c2", "c1"]],
      ],
      { volume: "v1", extra: "e1", single: "c1" },
      ["v2", "e2", "c2"],
    ],
    [
      "group reordering",
      [
        ["single", ["c1"]],
        ["volume", ["v1"]],
      ],
      { volume: "v1", single: "c1" },
      [],
    ],
    [
      "backfills after the checkpoint",
      [["single", ["c2", "backfill", "c1"]]],
      { single: "c2" },
      [],
    ],
    [
      "a new group establishes its baseline",
      [
        ["volume", ["v2", "v1"]],
        ["extra", ["e1"]],
      ],
      { volume: "v1" },
      ["v2"],
    ],
    [
      "a missing checkpoint only resets its own group",
      [
        ["volume", ["v2"]],
        ["single", ["c2", "c1"]],
      ],
      { volume: "missing", single: "c1" },
      ["c2"],
    ],
    [
      "the initial poll establishes all group baselines",
      [
        ["volume", ["v2", "v1"]],
        ["single", ["c2", "c1"]],
      ],
      {},
      [],
    ],
  ] as Array<
    [string, Array<[string, string[]]>, Record<string, string>, string[]]
  >)(
    "handles %s for grouped providers",
    (_name, groups, checkpoints, expected) => {
      const chapterGroups = groups.map(([id, chapterList]) => ({
        id,
        chapterList,
      }));
      expect(
        diffNewChapterIDs(
          {
            chapterList: chapterGroups.flatMap((group) => group.chapterList),
            chapterGroups,
          },
          // The flat checkpoint must not leak into grouped providers.
          { latestChapterID: "v1", latestChapterIDsByGroup: checkpoints },
        ),
      ).toEqual(expected);
    },
  );
});
