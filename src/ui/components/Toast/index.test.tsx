import { act, fireEvent, render, screen } from "@testing-library/react";

import {
  getNoticeAutoDismissMs,
  Toast,
  TOAST_AUTO_DISMISS_MS,
  ToastRegion,
} from "./index";

describe("Toast", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("keeps the region mounted as a live region without toasts", () => {
    render(<ToastRegion />);

    const region = screen.getByRole("region", { name: "通知" });
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toBeEmptyDOMElement();
  });

  it("auto-dismisses success toasts after the timeout", () => {
    const onDismiss = jest.fn();

    render(
      <ToastRegion>
        <Toast
          tone="success"
          title="匯入完成。"
          autoDismissMs={getNoticeAutoDismissMs("success")}
          onDismiss={onDismiss}
        />
      </ToastRegion>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("匯入完成。");
    act(() => {
      jest.advanceTimersByTime(TOAST_AUTO_DISMISS_MS - 1);
    });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("pauses the timer while hovered or focused", () => {
    const onDismiss = jest.fn();

    render(
      <Toast
        tone="info"
        title="已同步"
        autoDismissMs={TOAST_AUTO_DISMISS_MS}
        onDismiss={onDismiss}
      />,
    );

    const toast = screen.getByRole("status");
    fireEvent.mouseEnter(toast);
    act(() => {
      jest.advanceTimersByTime(TOAST_AUTO_DISMISS_MS * 2);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.mouseLeave(toast);
    fireEvent.focus(screen.getByRole("button", { name: "關閉通知" }));
    act(() => {
      jest.advanceTimersByTime(TOAST_AUTO_DISMISS_MS * 2);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.blur(screen.getByRole("button", { name: "關閉通知" }));
    act(() => {
      jest.advanceTimersByTime(TOAST_AUTO_DISMISS_MS);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("keeps error toasts until they are closed", () => {
    const onDismiss = jest.fn();

    render(
      <Toast
        tone="error"
        title="移除失敗"
        autoDismissMs={getNoticeAutoDismissMs("error")}
        onDismiss={onDismiss}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("移除失敗");
    act(() => {
      jest.advanceTimersByTime(TOAST_AUTO_DISMISS_MS * 10);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "關閉通知" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("renders custom actions instead of the close button", () => {
    render(
      <Toast
        title="新版本"
        description="請更新"
        actions={<button type="button">稍後</button>}
        onDismiss={jest.fn()}
      />,
    );

    expect(screen.getByText("請更新")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "稍後" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "關閉通知" }),
    ).not.toBeInTheDocument();
  });
});
