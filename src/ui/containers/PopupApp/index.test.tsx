import type { PopupFeedEntry } from "@infra/services/library/models";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType } from "react";

jest.mock("react-redux", () => ({
  connect: () => (Component: unknown) => Component,
}));

import PopupApp from "./index";

function createFeedEntry(
  overrides: Partial<PopupFeedEntry> = {},
): PopupFeedEntry {
  return {
    category: "update",
    key: "feed_1",
    index: 0,
    site: "dm5",
    siteLabel: "DM5",
    comicsID: "123",
    chapterID: "",
    lastReadChapterID: "",
    lastChapterID: "",
    updateChapterID: "",
    continueChapterID: "",
    title: "One Piece",
    url: "https://dm5.com/series",
    cover: "cover.jpg",
    lastReadTitle: "",
    lastReadHref: "",
    lastChapterTitle: "",
    lastChapterHref: "",
    updateChapterTitle: "",
    updateChapterHref: "",
    continueHref: "",
    ...overrides,
  };
}

const TestPopupApp = PopupApp as unknown as ComponentType<any>;

describe("PopupApp", () => {
  beforeEach(() => {
    (global as any).chrome = {
      runtime: {
        getURL: jest.fn((path: string) => `chrome-extension://test/${path}`),
      },
      tabs: {
        create: jest.fn(),
        query: jest.fn().mockResolvedValue([]),
      },
    };
  });

  it("renders updates-first content and opens the manage page", async () => {
    const requestPopupData = jest.fn();

    const { container } = render(
      <TestPopupApp
        hydrationStatus="ready"
        update={[
          createFeedEntry({
            key: "update_1",
            title: "Chainsaw Man",
            siteLabel: "DM5",
            cover: "cover.jpg",
            updateChapterTitle: "Ch 201",
            lastChapterTitle: "Ch 201",
            updateChapterHref: "https://dm5.com/ch201",
            lastChapterHref: "https://dm5.com/ch201",
            lastReadTitle: "Ch 200",
            url: "https://dm5.com/series",
          }),
        ]}
        updateCount={78}
        updatesTruncated
        continueReading={createFeedEntry({
          category: "history",
          key: "history_1",
          title: "One Piece",
          siteLabel: "DM5",
          cover: "cover-2.jpg",
          lastReadTitle: "Ch 1123",
          lastChapterTitle: "Ch 1124",
          continueHref: "https://dm5.com/op-1123",
        })}
        extensionReleaseNotice={null}
        requestDismissExtensionReleaseNotice={jest.fn()}
        requestPopupData={requestPopupData}
      />,
    );

    expect(requestPopupData).toHaveBeenCalledWith("popup");
    expect(
      screen.getByRole("heading", { level: 1, name: "更新" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "有新章節" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("僅顯示最新 50 筆，請前往書庫查看全部。"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "One Piece" })).toHaveAttribute(
      "href",
      "https://dm5.com/series",
    );
    expect(screen.getByLabelText("更新數：78")).toHaveTextContent("共 78 章");
    expect(container.querySelectorAll(".popup-update-row")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "書庫" }));

    await waitFor(() =>
      expect(chrome.tabs.create).toHaveBeenCalledWith({
        url: "chrome-extension://test/manage.html?tab=following",
      }),
    );
  });

  it("opens continue in the extension reader page", async () => {
    const requestPopupData = jest.fn();

    render(
      <TestPopupApp
        hydrationStatus="ready"
        update={[]}
        updateCount={0}
        updatesTruncated={false}
        continueReading={createFeedEntry({
          category: "history",
          key: "history_1",
          title: "One Piece",
          site: "dm5",
          siteLabel: "DM5",
          cover: "cover-2.jpg",
          lastReadTitle: "Ch 1123",
          lastChapterTitle: "Ch 1124",
          continueChapterID: "m1123",
          continueHref: "https://www.dm5.com/m1123/",
        })}
        extensionReleaseNotice={null}
        requestDismissExtensionReleaseNotice={jest.fn()}
        requestPopupData={requestPopupData}
      />,
    );

    expect(requestPopupData).toHaveBeenCalledWith("popup");
    expect(screen.queryByLabelText(/^更新數/)).not.toBeInTheDocument();
    expect(screen.queryByText("有新章節")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "繼續閱讀" }));

    await waitFor(() =>
      expect(chrome.tabs.create).toHaveBeenCalledWith({
        url: "chrome-extension://test/app.html?site=dm5&chapter=m1123",
      }),
    );
  });

  it("does not show the truncation note when the popup has the full update feed", () => {
    render(
      <TestPopupApp
        hydrationStatus="ready"
        update={[createFeedEntry()]}
        updateCount={1}
        updatesTruncated={false}
        continueReading={null}
        extensionReleaseNotice={null}
        requestDismissExtensionReleaseNotice={jest.fn()}
        requestPopupData={jest.fn()}
      />,
    );

    expect(
      screen.queryByText("僅顯示最新 50 筆，請前往書庫查看全部。"),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("更新數：1")).toHaveTextContent("共 1 章");
  });

  it("uses the feed length when no explicit update total is supplied", () => {
    render(
      <TestPopupApp
        hydrationStatus="ready"
        update={[
          createFeedEntry({ key: "update_1" }),
          createFeedEntry({ key: "update_2" }),
        ]}
        updatesTruncated={false}
        continueReading={null}
        extensionReleaseNotice={null}
        requestDismissExtensionReleaseNotice={jest.fn()}
        requestPopupData={jest.fn()}
      />,
    );

    const count = screen.getByLabelText("更新數：2");
    expect(count).toHaveTextContent("共 2 章");
  });

  it("shows one row per series and starts at its earliest update", async () => {
    const chapter = (id: string) => ({
      key: `update_${id}`,
      chapterID: `m${id}`,
      updateChapterID: `m${id}`,
      updateChapterTitle: `Ch ${id}`,
    });
    const { container } = render(
      <TestPopupApp
        hydrationStatus="ready"
        update={[
          createFeedEntry(chapter("12")),
          createFeedEntry({ ...chapter("5"), comicsID: "9", title: "Naruto" }),
          createFeedEntry(chapter("11")),
        ]}
        updatesTruncated={false}
        continueReading={null}
        extensionReleaseNotice={null}
        requestDismissExtensionReleaseNotice={jest.fn()}
        requestPopupData={jest.fn()}
      />,
    );

    expect(container.querySelectorAll(".popup-update-row")).toHaveLength(2);
    const row = screen.getByRole("button", { name: /One Piece/ });
    expect(row).toHaveTextContent("更新到 Ch 12");
    fireEvent.click(row);
    await waitFor(() =>
      expect(chrome.tabs.create).toHaveBeenCalledWith({
        url: "chrome-extension://test/app.html?site=dm5&chapter=m11",
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "查看全部更新" }));
    await waitFor(() =>
      expect(chrome.tabs.create).toHaveBeenCalledWith({
        url: "chrome-extension://test/manage.html?tab=updates",
      }),
    );
  });

  it("does not show an update count while loading", () => {
    render(
      <TestPopupApp
        hydrationStatus="loading"
        update={[createFeedEntry()]}
        updateCount={78}
        updatesTruncated
        continueReading={null}
        extensionReleaseNotice={null}
        requestDismissExtensionReleaseNotice={jest.fn()}
        requestPopupData={jest.fn()}
      />,
    );

    expect(screen.getByLabelText("載入中")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^更新數/)).not.toBeInTheDocument();
    expect(screen.queryByText("有新章節")).not.toBeInTheDocument();
  });

  it("keeps the empty state without an update count", () => {
    render(
      <TestPopupApp
        hydrationStatus="ready"
        update={[]}
        updateCount={0}
        updatesTruncated={false}
        continueReading={null}
        extensionReleaseNotice={null}
        requestDismissExtensionReleaseNotice={jest.fn()}
        requestPopupData={jest.fn()}
      />,
    );

    expect(screen.getByText("尚無更新")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^更新數/)).not.toBeInTheDocument();
    expect(screen.queryByText("有新章節")).not.toBeInTheDocument();
  });

  it("shows a load failure with retry instead of the empty state", () => {
    const clearPopupNotice = jest.fn();
    const requestPopupData = jest.fn();

    render(
      <TestPopupApp
        hydrationStatus="ready"
        update={[]}
        updateCount={0}
        updatesTruncated={false}
        continueReading={null}
        extensionReleaseNotice={null}
        notice={{ tone: "error", message: "目前無法讀取書庫。" }}
        clearPopupNotice={clearPopupNotice}
        requestDismissExtensionReleaseNotice={jest.fn()}
        requestPopupData={requestPopupData}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("無法載入書庫");
    expect(screen.getByText("目前無法讀取書庫。")).toBeInTheDocument();
    expect(screen.queryByText("尚無更新")).not.toBeInTheDocument();
    requestPopupData.mockClear();

    fireEvent.click(screen.getByRole("button", { name: "重試" }));

    expect(clearPopupNotice).toHaveBeenCalledTimes(1);
    expect(requestPopupData).toHaveBeenCalledWith("popup");
  });

  it("keeps loaded rows and shows a dismissible notice on later errors", () => {
    const clearPopupNotice = jest.fn();

    render(
      <TestPopupApp
        hydrationStatus="ready"
        update={[createFeedEntry({ title: "Chainsaw Man" })]}
        updatesTruncated={false}
        continueReading={null}
        extensionReleaseNotice={null}
        notice={{ tone: "error", message: "目前無法略過提醒。" }}
        clearPopupNotice={clearPopupNotice}
        requestDismissExtensionReleaseNotice={jest.fn()}
        requestPopupData={jest.fn()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("目前無法略過提醒。");
    expect(screen.getByText("Chainsaw Man")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "關閉通知" }));

    expect(clearPopupNotice).toHaveBeenCalledTimes(1);
  });

  it("shows the extension release notice and can dismiss it", () => {
    const requestDismissExtensionReleaseNotice = jest.fn();

    render(
      <TestPopupApp
        hydrationStatus="ready"
        update={[]}
        updateCount={0}
        updatesTruncated={false}
        continueReading={null}
        extensionReleaseNotice={{
          latestVersion: "4.2.0",
          releaseUrl:
            "https://github.com/lemon0417/comic-scroller/releases/tag/v4.2.0",
          instructionsUrl:
            "https://lemon0417.github.io/comic-scroller/install/",
          publishedAt: "2026-04-09T12:00:00.000Z",
        }}
        requestDismissExtensionReleaseNotice={
          requestDismissExtensionReleaseNotice
        }
        requestPopupData={jest.fn()}
      />,
    );

    expect(
      screen.getByText("Comic Scroller 4.2.0 已發布，請手動更新擴充套件。"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "稍後" }));

    expect(requestDismissExtensionReleaseNotice).toHaveBeenCalledWith("4.2.0");
  });
});
