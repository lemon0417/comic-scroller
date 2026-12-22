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
