import {
  buildSeriesKey,
  type PopupFeedEntry,
  type SeriesUpdateGroup,
} from "@domain/library";

export const FOLLOWING_FILTER_ALL = "all";
export const FOLLOWING_FILTER_UPDATED = "updated";
const SITE_FILTER_PREFIX = "site:";

export type FollowingFilterOption = { label: string; value: string };

/** "All", "has updates", then one option per site that has followed series. */
export function getFollowingFilterOptions(
  rows: PopupFeedEntry[],
): FollowingFilterOption[] {
  const siteLabels = new Map(rows.map((row) => [row.site, row.siteLabel]));
  return [
    { label: "全部", value: FOLLOWING_FILTER_ALL },
    { label: "有新章節", value: FOLLOWING_FILTER_UPDATED },
    ...Array.from(siteLabels, ([site, label]) => ({
      label,
      value: `${SITE_FILTER_PREFIX}${site}`,
    })),
  ];
}

export function filterFollowingRows(
  rows: PopupFeedEntry[],
  filter: string,
  updatesByKey: ReadonlyMap<string, SeriesUpdateGroup>,
) {
  if (filter === FOLLOWING_FILTER_UPDATED) {
    return rows.filter((row) =>
      updatesByKey.has(buildSeriesKey(row.site, row.comicsID)),
    );
  }
  if (filter.startsWith(SITE_FILTER_PREFIX)) {
    const site = filter.slice(SITE_FILTER_PREFIX.length);
    return rows.filter((row) => row.site === site);
  }
  return rows;
}
