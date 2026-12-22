import { getCoverWallLayout } from "./ManageFollowingCovers";

describe("getCoverWallLayout", () => {
  it.each([
    [288, 2],
    [327, 2],
    [328, 2],
    [468, 3],
    [1000, 6],
  ])("fits a %i px list with %i columns", (width, columns) => {
    expect(getCoverWallLayout(width).columns).toBe(columns);
  });

  it("sizes rows from the tile width", () => {
    // 6 columns with 5 gaps of 24 px: 146.67 px wide, 5:7 covers.
    expect(getCoverWallLayout(1000).rowHeight).toBe(206 + 100);
  });
});
