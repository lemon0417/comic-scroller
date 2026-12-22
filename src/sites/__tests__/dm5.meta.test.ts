import { fetchCover$, fetchMeta$ } from "@sites/dm5/meta";
import {
  SeriesMovedError,
  SeriesUnavailableError,
  SiteRequestError,
} from "@sites/errors";
import { getSiteChapterFetcher } from "@sites/registry";
import { firstValueFrom, lastValueFrom, type Observable } from "rxjs";
import { toArray } from "rxjs/operators";

import { readSiteFixture } from "../../testUtils/siteFixtures";

const originalFetch = globalThis.fetch;
const seriesURL = "https://www.dm5.com/manhua-bailianchengshen/";
const rssURL = "https://www.dm5.com/rss-bailianchengshen/";
const requestOptions = expect.objectContaining({
  signal: expect.any(AbortSignal),
});

function mockResponse(body: string) {
  const fetchMock = jest
    .fn()
    .mockResolvedValue({ ok: true, text: async () => body });
  globalThis.fetch = fetchMock;
  return fetchMock;
}

describe("dm5 metadata", () => {
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("emits the captured RSS metadata once with a single request", async () => {
    const fetchMock = mockResponse(
      readSiteFixture("dm5", "bailianchengshen.rss.xml"),
    );
    const emissions = await lastValueFrom(
      fetchMeta$(seriesURL).pipe(toArray()),
    );
    expect(emissions).toHaveLength(1);
    expect(emissions[0].title).toBe("百炼成神");
    expect(emissions[0].chapterList).toEqual([
      "m1659652",
      "m462489",
      "m225202",
    ]);
    expect(fetchMock.mock.calls).toEqual([[rssURL, requestOptions]]);
  });

  it("projects RSS into the background chapter snapshot", async () => {
    const fetchMock = mockResponse(readSiteFixture("dm5", "dianjuren.rss.xml"));
    const snapshot = await firstValueFrom(
      getSiteChapterFetcher("dm5")!("https://www.dm5.com/manhua-dianjuren/"),
    );
    expect(snapshot.chapterList).toEqual(["m1768478", "m1764103", "m1300155"]);
    expect(snapshot).not.toHaveProperty("title");
    expect(snapshot).not.toHaveProperty("cover");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports a failed RSS request without reading the series page", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: false, status: 503 });
    globalThis.fetch = fetchMock;
    await expect(firstValueFrom(fetchMeta$(seriesURL))).rejects.toThrow(
      "DM5 RSS request failed: 503",
    );
    expect(fetchMock.mock.calls).toEqual([[rssURL, requestOptions]]);
  });

  it.each([
    ["https://www.dm5.com/manhua-renamed/", 200, SeriesMovedError],
    [seriesURL, 200, SeriesUnavailableError],
    [seriesURL, 404, SiteRequestError],
  ])(
    "explains an empty RSS by where the series page leads (%s, %i)",
    async (finalURL, status, errorType) => {
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce({ ok: true, text: async () => "" })
        .mockResolvedValueOnce({ ok: status === 200, status, url: finalURL });
      globalThis.fetch = fetchMock;
      const error = await firstValueFrom(fetchMeta$(seriesURL)).catch(
        (reason: unknown) => reason,
      );
      expect(error).toBeInstanceOf(errorType);
      if (error instanceof SeriesMovedError) {
        expect(error).toMatchObject({
          comicsID: "manhua-renamed",
          url: finalURL,
        });
      }
      expect(fetchMock.mock.calls[1]).toEqual([
        seriesURL,
        expect.objectContaining({ method: "HEAD" }),
      ]);
    },
  );

  it("rejects RSS without usable chapters", async () => {
    const fetchMock = mockResponse(
      "<rss><channel><title>Empty</title></channel></rss>",
    );
    await expect(firstValueFrom(fetchMeta$(seriesURL))).rejects.toThrow(
      "usable chapter links",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects unsupported series URLs before HTTP", () => {
    const fetchMock = mockResponse("");
    expect(() => fetchMeta$("https://www.dm5.com/m123/")).toThrow(
      "Invalid DM5 series URL",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reads the cover from the series page", async () => {
    const fetchMock = mockResponse(
      readSiteFixture("dm5", "bailianchengshen.series.html"),
    );
    await expect(firstValueFrom(fetchCover$(seriesURL))).resolves.toBe(
      "https://mhfm6tw.cdndm5.com/21/20802/20191227112603_450x600_111.jpg",
    );
    expect(fetchMock.mock.calls).toEqual([[seriesURL, requestOptions]]);
  });

  it.each<(url: string) => Observable<unknown>>([fetchMeta$, fetchCover$])(
    "aborts an unsubscribed request (%#)",
    (fetchSource$) => {
      let signal: AbortSignal | undefined;
      globalThis.fetch = jest.fn((_url, options) => {
        signal = options?.signal as AbortSignal;
        return new Promise<Response>(() => undefined);
      });
      const subscription = fetchSource$(seriesURL).subscribe();
      expect(signal?.aborted).toBe(false);
      subscription.unsubscribe();
      expect(signal?.aborted).toBe(true);
    },
  );
});
