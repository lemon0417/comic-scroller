import { isSeriesCheckDue, type SeriesCheckFailureKind } from "./seriesCheck";

const MINUTE = 60_000;
const CHECKED_AT = 1_000 * MINUTE;

function isDueAfter(
  minutes: number,
  failure?: { kind: SeriesCheckFailureKind; count: number },
) {
  return isSeriesCheckDue(
    { checkedAt: CHECKED_AT, failure },
    CHECKED_AT + minutes * MINUTE,
  );
}

describe("isSeriesCheckDue", () => {
  it("checks a series that was never checked", () => {
    expect(isSeriesCheckDue({ checkedAt: 0 }, CHECKED_AT)).toBe(true);
  });

  it("waits for the third ten-minute round after a success", () => {
    expect(isDueAfter(19.9)).toBe(false);
    // Slightly early, because the previous check ended after its round began.
    expect(isDueAfter(29.9)).toBe(true);
  });

  it("retries connection problems in the next round", () => {
    expect(isDueAfter(9.9, { kind: "network", count: 9 })).toBe(true);
  });

  it.each([
    ["blocked", 1, 30],
    ["blocked", 2, 60],
    ["unavailable", 4, 240],
    ["unavailable", 7, 1440],
    ["blocked", 5000, 1440],
    ["unreadable", 9, 30],
    ["moved", 9, 30],
  ] as const)("spaces out %s failure %i by %i minutes", (kind, count, wait) => {
    expect(isDueAfter(wait - 10.1, { kind, count })).toBe(false);
    expect(isDueAfter(wait - 0.1, { kind, count })).toBe(true);
  });

  it("does not wait for a check time in the future", () => {
    expect(isDueAfter(-60)).toBe(true);
  });
});
