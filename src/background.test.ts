jest.mock("@infra/services/background", () => ({
  ...jest.requireActual("@infra/services/background"),
  ensureBackgroundAlarms: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@utils/buildMode", () => ({ IS_DEVELOPMENT_BUILD: false }));

describe("background navigation listener", () => {
  const addListener = jest.fn();
  const updateTab = jest.fn();
  const queryTabs = jest.fn().mockResolvedValue([]);
  const onInstalled = jest.fn();
  const onStartup = jest.fn();

  beforeAll(() => {
    Object.assign(globalThis, {
      chrome: {
        action: { setBadgeBackgroundColor: jest.fn() },
        notifications: { onClicked: { addListener: jest.fn() } },
        runtime: {
          getURL: (path: string) => `chrome-extension://test/${path}`,
          onInstalled: { addListener: onInstalled },
          onStartup: { addListener: onStartup },
        },
        webNavigation: { onBeforeNavigate: { addListener } },
        tabs: { update: updateTab, query: queryTabs },
        alarms: { onAlarm: { addListener: jest.fn() } },
      },
    });
    jest.isolateModules(() => {
      require("./background");
    });
  });

  beforeEach(() => updateTab.mockClear());

  it.each([
    "https://mycomic.com/chapters/790421",
    "https://mycomic.com/cn/chapters/790421/?from=reader#page2",
  ])(
    "routes MyComic entrances through the registered navigation filter: %s",
    (url) => {
      const [listener, filter] = addListener.mock.calls[0];
      expect(
        filter.url.some(({ urlMatches }: { urlMatches: string }) =>
          new RegExp(urlMatches).test(url),
        ),
      ).toBe(true);
      listener({ tabId: 7, url });
      expect(updateTab).toHaveBeenCalledWith(7, {
        url: "chrome-extension://test/app.html?site=mycomic&chapter=chapters%2F790421",
      });
      updateTab.mockClear();
      const native = new URL(url);
      native.searchParams.set("cs_open_native", "1");
      listener({ tabId: 7, url: native.href });
      expect(updateTab).not.toHaveBeenCalled();
    },
  );

  it.each([
    "https://www.manhuagui.com/comic/49169/910633.html",
    "https://www.manhuagui.com/comic/28004/844724.html?from=chapter#page1",
  ])("routes a matched chapter into the reader: %s", (url) => {
    const [listener, filter] = addListener.mock.calls[0];
    expect(
      filter.url.some(({ urlMatches }: { urlMatches: string }) =>
        new RegExp(urlMatches).test(url),
      ),
    ).toBe(true);
    listener({ tabId: 7, url });
    expect(updateTab).toHaveBeenCalledWith(7, {
      url: expect.stringContaining("app.html?site=manhuagui&chapter=comic%2F"),
    });
  });

  it("keeps native bypass links on the original site", () => {
    const [listener] = addListener.mock.calls[0];
    listener({
      tabId: 7,
      url: "https://www.manhuagui.com/comic/49169/910633.html?cs_open_native=1",
    });
    expect(updateTab).not.toHaveBeenCalled();
  });

  it.each([
    "https://www.baozimh.com/user/page_direct?comic_id=zhongjiedechitianshi-jiyingshe&section_slot=0&chapter_slot=0",
    "https://www.twmanga.com/comic/chapter/zhongjiedechitianshi-jiyingshe/0_0_2.html?from=reader#bottom",
    "https://tw.twmanga.com/comic/chapter/zhongjiedechitianshi-jiyingshe/0_0.html",
    "https://cn.twmanga.com/comic/chapter/zhongjiedechitianshi-jiyingshe/0_0.html",
    "https://www.twbzmg.com/comic/chapter/zhongjiedechitianshi-jiyingshe/0_0.html",
    "https://tw.baozimh.com/user/page_direct?comic_id=zhongjiedechitianshi-jiyingshe&section_slot=0&chapter_slot=0",
  ])(
    "routes Baozimh native entrances through the registered navigation filter: %s",
    (url) => {
      const [listener, filter] = addListener.mock.calls[0];
      expect(
        filter.url.some(({ urlMatches }: { urlMatches: string }) =>
          new RegExp(urlMatches).test(url),
        ),
      ).toBe(true);
      listener({ tabId: 7, url });
      expect(updateTab).toHaveBeenCalledWith(7, {
        url: "chrome-extension://test/app.html?site=baozimh&chapter=comic%2Fchapter%2Fzhongjiedechitianshi-jiyingshe%2F0_0.html",
      });
      updateTab.mockClear();
      const nativeURL = new URL(url);
      nativeURL.searchParams.set("cs_open_native", "1");
      listener({ tabId: 7, url: nativeURL.href });
      expect(updateTab).not.toHaveBeenCalled();
    },
  );

  it("redirects chapter tabs that opened before the browser start listener", async () => {
    queryTabs.mockResolvedValueOnce([
      { id: 1, status: "complete", url: "https://www.dm5.com/m123/" },
      {
        id: 2,
        status: "loading",
        url: "chrome://newtab/",
        pendingUrl: "https://mycomic.com/chapters/790421",
      },
      { id: 3, status: "unloaded", url: "https://www.dm5.com/m124/" },
      {
        id: 4,
        status: "complete",
        url: "https://www.dm5.com/m125/?cs_open_native=1",
      },
      { id: 5, status: "complete", url: "https://example.com/" },
    ]);
    // A tab closed meanwhile must not stop the others.
    updateTab.mockRejectedValueOnce(new Error("No tab with id: 1"));
    onStartup.mock.calls[0][0]();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(queryTabs).toHaveBeenCalledWith({});
    expect(updateTab.mock.calls).toEqual([
      [1, { url: "chrome-extension://test/app.html?site=dm5&chapter=m123" }],
      [
        2,
        {
          url: "chrome-extension://test/app.html?site=mycomic&chapter=chapters%2F790421",
        },
      ],
    ]);
  });

  it("limits the check after an install to tabs that are still loading", async () => {
    queryTabs.mockClear();
    onInstalled.mock.calls[0][0]({ reason: "chrome_update" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(queryTabs).toHaveBeenCalledWith({ status: "loading" });
  });

  it.each([
    "https://www.manhuagui.com/comic/49169/",
    "https://www.manhuagui.com.evil.test/comic/49169/910633.html",
    "https://www.baozimh.com/comic/zhongjiedechitianshi-jiyingshe",
    "https://www.twmanga.com.evil.test/comic/chapter/zhongjiedechitianshi-jiyingshe/0_0.html",
    "https://tw.twmanga.com.evil.test/comic/chapter/zhongjiedechitianshi-jiyingshe/0_0.html",
    "https://evil.twmanga.com/comic/chapter/zhongjiedechitianshi-jiyingshe/0_0.html",
    "https://mycomic.com/comics/1759",
    "https://mycomic.com.evil.test/chapters/790421",
  ])("does not match other URLs: %s", (url) => {
    const [, filter] = addListener.mock.calls[0];
    expect(
      filter.url.some(({ urlMatches }: { urlMatches: string }) =>
        new RegExp(urlMatches).test(url),
      ),
    ).toBe(false);
  });
});
