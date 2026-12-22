import { SITE_KEYS } from "@domain/library";
import { getSiteReaderEpics } from "@epics/sites/registry";

import {
  buildReaderPageSearch,
  inferReaderSite,
  matchReaderRoute,
  parseReaderPageSearch,
} from "../readerRoute";
import { getSiteAdapter, listSiteAdapters } from "../registry";

describe("site registries", () => {
  it("registers exactly one adapter and one reader epic set per SiteKey", () => {
    expect(
      listSiteAdapters()
        .map((adapter) => adapter.key)
        .sort(),
    ).toEqual([...SITE_KEYS].sort());
    for (const site of SITE_KEYS) {
      expect(getSiteAdapter(site)?.key).toBe(site);
      expect(getSiteReaderEpics(site)).toBeDefined();
    }
  });

  it.each(["", "unknown", "constructor", "__proto__"])(
    "ignores unknown site %p",
    (site) => {
      expect(getSiteAdapter(site)).toBeUndefined();
      expect(getSiteReaderEpics(site)).toBeUndefined();
    },
  );
});

describe("matchReaderRoute", () => {
  it.each([
    ["https://www.dm5.com/m123/", "dm5", "m123"],
    ["https://tel.dm5.com/m1655813", "dm5", "m1655813"],
    [
      "https://www.manhuagui.com/comic/49169/910633.html#p=2",
      "manhuagui",
      "comic/49169/910633.html",
    ],
    [
      "https://articles.onemoreplace.tw/online/new-105.html?ch=420a-2",
      "8comic",
      "online/new-105.html?ch=420a",
    ],
    [
      "https://www.twmanga.com/comic/chapter/demo/0_0_2.html",
      "baozimh",
      "comic/chapter/demo/0_0.html",
    ],
    [
      "https://tw.twbzmg.com/comic/chapter/demo/0_0.html",
      "baozimh",
      "comic/chapter/demo/0_0.html",
    ],
    ["https://mycomic.com/cn/chapters/790421/", "mycomic", "chapters/790421"],
  ])("maps %s to the %s reader", (url, site, chapter) => {
    expect(matchReaderRoute(url)).toEqual({ site, chapter });
  });

  it.each([
    "not a url",
    "https://www.dm5.com/m123/?cs_open_native=1",
    "https://www.dm5.com/manhua-demo/",
    "https://mycomic.com/comics/1759",
    "https://example.com/m123/",
  ])("does not claim %s", (url) => {
    expect(matchReaderRoute(url)).toBeNull();
  });
});

describe("reader page search", () => {
  it.each([
    ["m123", "dm5"],
    ["comic/49169/910633.html", "manhuagui"],
    ["online/new-105.html?ch=420a", "8comic"],
    ["comic-105.html?ch=420", ""],
  ])("infers legacy chapter %s as %p", (chapter, site) => {
    expect(inferReaderSite("", chapter)).toBe(site);
  });

  it("keeps an explicit site selection", () => {
    expect(parseReaderPageSearch("?site=8comic&chapter=invalid")).toEqual({
      site: "8comic",
      chapter: "invalid",
    });
  });

  it("round-trips a route through the page search string", () => {
    const route = {
      site: "8comic" as const,
      chapter: "online/new-105.html?ch=420",
    };
    expect(parseReaderPageSearch(`?${buildReaderPageSearch(route)}`)).toEqual(
      route,
    );
  });
});
