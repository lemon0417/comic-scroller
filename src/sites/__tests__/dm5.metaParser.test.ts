import {
  parseDm5Cover,
  parseDm5RssMetaStrict,
  resolveDm5RssUrl,
} from "@sites/dm5/metaParser";

import { readSiteFixture } from "../../testUtils/siteFixtures";

const samples = [
  {
    slug: "dianjuren",
    title: "电锯人",
    cover: "https://mhfm6tw.cdndm5.com/47/46568/20190708225456_450x600_101.jpg",
    rssChapterIDs: ["m1768478", "m1764103", "m1300155"],
    titles: ["第232话", "第231话", "第1卷"],
  },
  {
    slug: "bailianchengshen",
    title: "百炼成神",
    cover: "https://mhfm6tw.cdndm5.com/21/20802/20191227112603_450x600_111.jpg",
    rssChapterIDs: ["m1659652", "m462489", "m225202"],
    titles: ["第1293回 新生", "第81回 先声夺人", "第1回 炼器功法（上）"],
  },
];

describe("dm5 metadata parsers", () => {
  it.each(samples)("parses captured $slug RSS in source order", (sample) => {
    const meta = parseDm5RssMetaStrict(
      readSiteFixture("dm5", `${sample.slug}.rss.xml`),
    );
    expect(meta).toEqual({
      title: sample.title,
      chapterList: sample.rssChapterIDs,
      chapters: Object.fromEntries(
        sample.rssChapterIDs.map((id, index) => [
          id,
          { title: sample.titles[index], href: `https://www.dm5.com/${id}/` },
        ]),
      ),
    });
  });

  it.each(samples)("parses the captured $slug cover", (sample) => {
    expect(
      parseDm5Cover(readSiteFixture("dm5", `${sample.slug}.series.html`)),
    ).toBe(sample.cover);
    expect(parseDm5Cover("<html></html>")).toBe("");
  });

  it("maps series URLs to RSS and rejects anything else", () => {
    expect(resolveDm5RssUrl("https://www.dm5.com/manhua-demo-2/")).toBe(
      "https://www.dm5.com/rss-demo-2/",
    );
    for (const url of ["", "https://www.dm5.com/m123/", "/manhua-demo/"]) {
      expect(() => resolveDm5RssUrl(url)).toThrow();
    }
  });

  it("keeps only DM5 m-number chapter links from RSS", () => {
    const rssXml = `
      <rss>
        <channel>
          <title>Demo</title>
          <item><title>WWW</title><link>https://www.dm5.com/m100/</link></item>
          <item><title>Tel</title><link>https://tel.dm5.com/m200/</link></item>
          <item><title>Relative</title><link>/m300/</link></item>
          <item><title>External</title><link>https://example.com/m400/</link></item>
          <item><title>Series</title><link>https://www.dm5.com/manhua-demo/</link></item>
        </channel>
      </rss>
    `;

    expect(parseDm5RssMetaStrict(rssXml)).toEqual({
      title: "Demo",
      chapterList: ["m100", "m200", "m300"],
      chapters: {
        m100: { title: "WWW", href: "https://www.dm5.com/m100/" },
        m200: { title: "Tel", href: "https://tel.dm5.com/m200/" },
        m300: { title: "Relative", href: "https://www.dm5.com/m300/" },
      },
    });
  });

  it("rejects RSS metadata when every chapter link is invalid", () => {
    const rssXml = `
      <rss>
        <channel>
          <title>Invalid</title>
          <item><link>https://example.com/m400/</link></item>
          <item><link>https://www.dm5.com/manhua-demo/</link></item>
        </channel>
      </rss>
    `;

    expect(() => parseDm5RssMetaStrict(rssXml)).toThrow(
      "DM5 RSS metadata did not include any usable chapter links.",
    );
  });
});
