import { fireEvent, render, screen } from "@testing-library/react";

import Menu from "./index";

function renderMenu() {
  const onOpen = jest.fn();
  const onRemove = jest.fn();
  render(
    <Menu
      label="更多操作"
      items={[
        { label: "開啟", onSelect: onOpen },
        { label: "停用項目", onSelect: jest.fn(), disabled: true },
        { label: "移除", onSelect: onRemove, tone: "danger" },
      ]}
    />,
  );
  const trigger = screen.getByRole("button", { name: "更多操作" });
  fireEvent.click(trigger);
  return { onOpen, onRemove, trigger };
}

describe("Menu", () => {
  it("focuses the first item and moves with the arrow keys", () => {
    renderMenu();
    const first = screen.getByRole("menuitem", { name: "開啟" });
    const last = screen.getByRole("menuitem", { name: "移除" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(last).toHaveFocus();
    fireEvent.keyDown(last, { key: "ArrowDown" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: "End" });
    expect(last).toHaveFocus();
  });

  it("closes on Escape and returns focus to the trigger", () => {
    const { trigger } = renderMenu();
    fireEvent.keyDown(screen.getByRole("menuitem", { name: "開啟" }), {
      key: "Escape",
    });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes on outside pointer down and scrolling", () => {
    const { trigger } = renderMenu();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    fireEvent.click(trigger);
    fireEvent.scroll(document.body);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("closes before running the selected item", () => {
    const { onRemove } = renderMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "移除" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
