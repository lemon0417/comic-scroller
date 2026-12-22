import { render, screen } from "@testing-library/react";

import SeriesRow from "./index";

describe("SeriesRow", () => {
  it("renders the title as an external link when titleHref is provided", () => {
    render(
      <SeriesRow
        title="作品標題"
        titleHref="https://example.com/series"
        summary="DM5，上次讀到 第 1 話"
      />,
    );

    const link = screen.getByRole("link", { name: "作品標題" });
    expect(link).toHaveAttribute("href", "https://example.com/series");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("renders plain text actions and extra content", () => {
    render(
      <SeriesRow
        title="作品標題"
        summary="DM5，尚未閱讀"
        actions={[{ label: "略過", variant: "quiet" }]}
      >
        <span>第 2 話</span>
      </SeriesRow>,
    );

    const button = screen.getByRole("button", { name: "略過" });
    expect(button).toHaveClass("ds-btn-quiet");
    expect(button.querySelector("svg")).not.toBeInTheDocument();
    expect(screen.getByText("第 2 話")).toBeInTheDocument();
  });

  it("falls back to the first letter when there is no cover", () => {
    const { container } = render(<SeriesRow title="demo" summary="DM5" />);

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".series-cover")).toHaveTextContent("D");
  });

  it("keeps the first letter behind a cover that may load slowly or fail", () => {
    const { container } = render(
      <SeriesRow title="demo" summary="DM5" cover="https://e.test/1.jpg" />,
    );

    const cover = container.querySelector(".series-cover");
    expect(cover).toHaveTextContent("D");
    expect(cover?.querySelector("img")).toHaveAttribute(
      "src",
      "https://e.test/1.jpg",
    );
  });
});
