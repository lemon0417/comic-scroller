import SeriesRow from "@components/SeriesRow";
import {
  buildSeriesKey,
  type PopupFeedEntry,
  type SeriesUpdateGroup,
} from "@domain/library";
import { getProgressText, openContinueReading } from "@ui/feedEntry";
import { useMemo } from "react";
import {
  List,
  type RowComponentProps,
  useDynamicRowHeight,
} from "react-window";

import { getCheckFailureText, getCheckTimeText } from "./checkText";

const SERIES_ROW_DEFAULT_HEIGHT = 117;
const SERIES_LIST_OVERSCAN_COUNT = 6;

type SeriesListRowProps = {
  busy: boolean;
  rows: PopupFeedEntry[];
  removeLabel: string;
  /** Followed series are checked for updates; history rows are not. */
  showChecks: boolean;
  updatesByKey: ReadonlyMap<string, SeriesUpdateGroup>;
  onRequestRemoval: (item: PopupFeedEntry) => void;
};

function SeriesListRow({
  ariaAttributes,
  busy,
  index,
  onRequestRemoval,
  removeLabel,
  rows,
  showChecks,
  style,
  updatesByKey,
}: RowComponentProps<SeriesListRowProps>) {
  const item = rows[index];
  if (!item) {
    return null;
  }
  const updates = updatesByKey.get(buildSeriesKey(item.site, item.comicsID));
  return (
    <div {...ariaAttributes} style={style}>
      <SeriesRow
        title={item.title}
        titleHref={item.url}
        cover={item.cover}
        summary={`${item.siteLabel}，${getProgressText(item)}`}
        detail={updates ? `${updates.entries.length} 個新章節` : undefined}
        problem={
          showChecks ? getCheckFailureText(item.check)?.description : undefined
        }
        note={showChecks ? getCheckTimeText(item.check) : undefined}
        actions={[
          {
            label: removeLabel,
            variant: "quiet",
            disabled: busy,
            onClick: () => onRequestRemoval(item),
          },
          {
            label: "繼續閱讀",
            variant: "primary",
            onClick: () => openContinueReading(item),
          },
        ]}
      />
    </div>
  );
}

type ManageSeriesListProps = SeriesListRowProps & {
  /** Changes whenever the rows are a different selection. */
  listKey: string;
};

/** One row per series; used by the history tab and the following list view. */
export function ManageSeriesList({
  busy,
  listKey,
  removeLabel,
  rows,
  showChecks,
  updatesByKey,
  onRequestRemoval,
}: ManageSeriesListProps) {
  const rowHeights = useDynamicRowHeight({
    defaultRowHeight: SERIES_ROW_DEFAULT_HEIGHT,
    key: listKey,
  });
  const rowProps = useMemo<SeriesListRowProps>(
    () => ({
      busy,
      removeLabel,
      rows,
      showChecks,
      updatesByKey,
      onRequestRemoval,
    }),
    [busy, onRequestRemoval, removeLabel, rows, showChecks, updatesByKey],
  );

  return (
    <List
      className="manage-feed-list popup-scrollbar scrollbar-stable"
      overscanCount={SERIES_LIST_OVERSCAN_COUNT}
      rowComponent={SeriesListRow}
      rowCount={rows.length}
      rowHeight={rowHeights}
      rowProps={rowProps}
    />
  );
}
