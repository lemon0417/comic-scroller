export type SeriesCheckFailureKind =
  /** The site no longer has the series. */
  | "unavailable"
  /** Moved to another ID that could not be matched to this series. */
  | "moved"
  /** The site refused the request, e.g. a bot check. */
  | "blocked"
  /** No response in time, or a server error. */
  | "network"
  /** A response this version cannot read. */
  | "unreadable";

/** Result of the background update checks of one followed series. */
export type SeriesCheckState = {
  succeededAt?: number;
  /** Consecutive failures since the last success. */
  failure?: { kind: SeriesCheckFailureKind; count: number };
};

const MIN_NETWORK_FAILURES = 2;

/**
 * The failure worth showing. A single connection problem is usually gone by the
 * next check, e.g. right after the computer wakes up.
 */
export function getReportableFailure(check: SeriesCheckState | undefined) {
  const failure = check?.failure;
  if (!failure) return undefined;
  return failure.kind === "network" && failure.count < MIN_NETWORK_FAILURES
    ? undefined
    : failure.kind;
}

const CHECK_INTERVAL_MS = 30 * 60_000;
const MAX_CHECK_INTERVAL_MS = 24 * 60 * 60_000;
/**
 * Half a background round. `checkedAt` is set when a check ends, so without it
 * a series would miss the round it is due in by a few seconds.
 */
const CHECK_TOLERANCE_MS = 5 * 60_000;

function getCheckInterval(failure: SeriesCheckState["failure"]) {
  switch (failure?.kind) {
    // Usually a local or passing problem: try again in the next round.
    case "network":
      return 0;
    // Asking again soon rarely helps, and may keep a site's block in place.
    case "blocked":
    case "unavailable":
      return Math.min(
        CHECK_INTERVAL_MS * 2 ** Math.max(0, failure.count - 1),
        MAX_CHECK_INTERVAL_MS,
      );
    default:
      return CHECK_INTERVAL_MS;
  }
}

/** Whether the background check should ask the site about this series again. */
export function isSeriesCheckDue(
  check: SeriesCheckState & { checkedAt?: number },
  now: number,
) {
  const elapsed = now - (check.checkedAt || 0);
  // Negative after the system clock was set back.
  return (
    elapsed < 0 ||
    elapsed + CHECK_TOLERANCE_MS >= getCheckInterval(check.failure)
  );
}
