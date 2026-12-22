import { resolveCoverURL } from "./cover";

describe("resolveCoverURL", () => {
  it.each([
    [
      "https://mhfm7us.cdnmanhua.net/53/52128/20190728130508_450x600_85.jpg",
      "https://mhfm7tw.cdndm5.com/53/52128/20190728130508_450x600_85.jpg",
    ],
    [
      "https://mhfm10us.cdnmanhua.net/1/2/cover.jpg?v=1",
      "https://mhfm10tw.cdndm5.com/1/2/cover.jpg?v=1",
    ],
    [
      "https://www.8comic.com/pics/0/105m.jpg",
      "https://www.8comic.com/pics/0/105.jpg",
    ],
  ])("replaces the retired address %s", (stored, expected) => {
    expect(resolveCoverURL(stored)).toBe(expected);
  });

  it.each([
    "",
    "https://mhfm7tw.cdndm5.com/53/52128/20190728130508_450x600_85.jpg",
    "https://www.8comic.com/pics/0/105.jpg",
    "https://cf.mhgui.com/cpic/h/49169.jpg",
    "https://manhua1.cdnmanhua.net/1/2/page.jpg",
    "https://evil.test/https://mhfm7us.cdnmanhua.net/1.jpg",
  ])("keeps %s", (cover) => {
    expect(resolveCoverURL(cover)).toBe(cover);
  });
});
