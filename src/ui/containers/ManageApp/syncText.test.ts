import { formatShortTime, getSyncSummary } from "./syncText";

describe("sync summary", () => {
  const now = new Date(2026, 3, 9, 12, 0);

  it("drops the date only for today", () => {
    expect(formatShortTime(new Date(2026, 3, 9, 8, 5).getTime(), now)).toBe(
      "今天 08:05",
    );
    expect(formatShortTime(new Date(2026, 3, 8, 8, 5).getTime(), now)).toBe(
      "4/8 08:05",
    );
  });

  it("reports the state that needs attention first", () => {
    expect(getSyncSummary({ available: false, enabled: true })).toBe(
      "無法使用 Chrome 同步",
    );
    expect(getSyncSummary({ available: true, enabled: false })).toBe(
      "Chrome 同步未開啟",
    );
    expect(
      getSyncSummary({ available: true, enabled: true, lastError: "quota" }),
    ).toContain("同步失敗");
    expect(getSyncSummary({ available: true, enabled: true })).toBe("尚未同步");
  });
});
