import { getCheckFailureText, getCheckTimeText } from "./checkText";

describe("check text", () => {
  const now = new Date(2026, 3, 9, 12, 0);
  const succeededAt = new Date(2026, 3, 8, 8, 5).getTime();

  it("shows the last successful check", () => {
    expect(getCheckTimeText(undefined, now)).toBe("等待檢查");
    expect(getCheckTimeText({ succeededAt }, now)).toBe("上次檢查 4/8 08:05");
    expect(getCheckFailureText({ succeededAt })).toBeUndefined();
  });

  it("reports a connection problem only when it repeats", () => {
    const once = { failure: { kind: "network" as const, count: 1 } };
    const twice = { failure: { kind: "network" as const, count: 2 } };
    expect(getCheckFailureText(once)).toBeUndefined();
    expect(getCheckTimeText({ ...once, succeededAt }, now)).toContain(
      "上次檢查",
    );
    expect(getCheckFailureText(twice)?.label).toBe("連線失敗");
    expect(getCheckTimeText(twice, now)).toBe("尚未成功檢查");
  });

  it("reports a removed series at once", () => {
    const check = {
      succeededAt,
      failure: { kind: "unavailable" as const, count: 1 },
    };
    expect(getCheckFailureText(check)?.label).toBe("可能已下架");
    expect(getCheckTimeText(check, now)).toBe("上次成功 4/8 08:05");
  });
});
