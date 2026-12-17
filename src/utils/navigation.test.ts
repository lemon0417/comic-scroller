import {
  claimManageTab,
  claimReaderTab,
  openManagePage,
  openReaderPage,
} from "./navigation";

const ORIGIN = "chrome-extension://test-id";

type FakeTab = { id: number; windowId: number; url?: string };

function setupChrome(tabs: FakeTab[], currentTabId?: number) {
  const chromeMock = {
    runtime: { getURL: (path: string) => `${ORIGIN}/${path}` },
    tabs: {
      query: jest.fn().mockResolvedValue(tabs),
      create: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
      remove: jest.fn().mockResolvedValue(undefined),
      getCurrent: jest
        .fn()
        .mockResolvedValue(
          tabs.find((tab) => tab.id === currentTabId) ?? undefined,
        ),
    },
    windows: { update: jest.fn().mockResolvedValue({}) },
  };
  (globalThis as any).chrome = chromeMock;
  return chromeMock;
}

const readerUrl = (site: string, chapter: string) =>
  `${ORIGIN}/app.html?site=${site}&chapter=${chapter}`;

describe("navigation single-tab pages", () => {
  const originalChrome = globalThis.chrome;
  const originalBack = window.history.back;

  afterEach(() => {
    globalThis.chrome = originalChrome;
    window.history.back = originalBack;
  });

  it("focuses the reader tab already showing the chapter", async () => {
    const chromeMock = setupChrome([
      { id: 3, windowId: 1, url: "https://example.com/" },
      { id: 7, windowId: 2, url: readerUrl("dm5", "m100") },
    ]);

    await openReaderPage("dm5", "m100");

    expect(chromeMock.tabs.create).not.toHaveBeenCalled();
    expect(chromeMock.tabs.update).toHaveBeenCalledWith(7, { active: true });
    expect(chromeMock.windows.update).toHaveBeenCalledWith(2, {
      focused: true,
    });
  });

  it("opens a new reader tab for a chapter not open yet", async () => {
    const chromeMock = setupChrome([
      { id: 7, windowId: 1, url: readerUrl("dm5", "m100") },
      { id: 8, windowId: 1, url: readerUrl("mycomic", "m101") },
    ]);

    await openReaderPage("dm5", "m101");

    expect(chromeMock.tabs.update).not.toHaveBeenCalled();
    expect(chromeMock.tabs.create).toHaveBeenCalledWith({
      url: readerUrl("dm5", "m101"),
    });
  });

  it("focuses the open manage page whatever tab it is on", async () => {
    const chromeMock = setupChrome([
      { id: 4, windowId: 1, url: `${ORIGIN}/manage.html?tab=history` },
    ]);

    await openManagePage("following");

    expect(chromeMock.tabs.create).not.toHaveBeenCalled();
    expect(chromeMock.tabs.update).toHaveBeenCalledWith(4, { active: true });
  });

  it("opens the manage page when none is open", async () => {
    const chromeMock = setupChrome([
      { id: 4, windowId: 1, url: `${ORIGIN}/popup.html` },
    ]);

    await openManagePage("following");

    expect(chromeMock.tabs.create).toHaveBeenCalledWith({
      url: `${ORIGIN}/manage.html?tab=following`,
    });
  });

  it("closes a duplicate manage tab and focuses the older one", async () => {
    const chromeMock = setupChrome(
      [
        { id: 4, windowId: 1, url: `${ORIGIN}/manage.html?tab=following` },
        { id: 9, windowId: 1, url: `${ORIGIN}/manage.html?tab=following` },
      ],
      9,
    );

    await expect(claimManageTab()).resolves.toBe(false);

    expect(chromeMock.tabs.update).toHaveBeenCalledWith(4, { active: true });
    expect(chromeMock.tabs.remove).toHaveBeenCalledWith(9);
  });

  it("keeps the older tab when a newer duplicate exists", async () => {
    const chromeMock = setupChrome(
      [
        { id: 4, windowId: 1, url: readerUrl("dm5", "m100") },
        { id: 9, windowId: 1, url: readerUrl("dm5", "m100") },
      ],
      4,
    );

    await expect(claimReaderTab("dm5", "m100")).resolves.toBe(true);

    expect(chromeMock.tabs.update).not.toHaveBeenCalled();
    expect(chromeMock.tabs.remove).not.toHaveBeenCalled();
  });

  it("goes back instead of closing a redirected reader tab", async () => {
    const chromeMock = setupChrome(
      [
        { id: 4, windowId: 1, url: readerUrl("dm5", "m100") },
        { id: 9, windowId: 1, url: readerUrl("dm5", "m100") },
      ],
      9,
    );
    const back = jest.fn();
    window.history.back = back;
    window.history.pushState({}, "", "?redirected=1");

    await expect(claimReaderTab("dm5", "m100")).resolves.toBe(false);

    expect(chromeMock.tabs.update).toHaveBeenCalledWith(4, { active: true });
    expect(back).toHaveBeenCalled();
    expect(chromeMock.tabs.remove).not.toHaveBeenCalled();
  });

  it("keeps loading when the tab lookup fails", async () => {
    const chromeMock = setupChrome([], 9);
    chromeMock.tabs.query.mockRejectedValue(new Error("no access"));

    await expect(claimReaderTab("dm5", "m100")).resolves.toBe(true);
  });
});
