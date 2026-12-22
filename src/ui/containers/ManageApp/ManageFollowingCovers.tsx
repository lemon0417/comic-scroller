import Menu from "@components/Menu";
import SeriesCover from "@components/SeriesCover";
import {
  buildSeriesKey,
  getUpdateChapterTitle,
  type PopupFeedEntry,
  type SeriesUpdateGroup,
} from "@domain/library";
import {
  getLatestChapterText,
  getReadPositionText,
  openContinueReading,
  openUpdateChapter,
} from "@ui/feedEntry";
import { openExternalUrl } from "@utils/navigation";
import { useCallback, useMemo, useState } from "react";
import { List, type RowComponentProps } from "react-window";

import { getCheckFailureText, getCheckTimeText } from "./checkText";

const TILE_MIN_WIDTH = 140;
const TILE_GAP = 24;
const TILE_COVER_RATIO = 1.4;
/** Title, three lines of text and the space under a tile. */
const TILE_COPY_HEIGHT = 120;
/** Used until the list has been measured. */
const DEFAULT_LIST_WIDTH = 980;
const COVER_ROW_OVERSCAN_COUNT = 2;

/** Columns and row height of the cover wall for a list of the given width. */
export function getCoverWallLayout(width: number) {
  const columns = Math.max(
    2,
    Math.floor((width + TILE_GAP) / (TILE_MIN_WIDTH + TILE_GAP)),
  );
  const tileWidth = (width - TILE_GAP * (columns - 1)) / columns;
  return {
    columns,
    rowHeight: Math.ceil(tileWidth * TILE_COVER_RATIO) + TILE_COPY_HEIGHT,
  };
}

type FollowingTileProps = {
  busy: boolean;
  item: PopupFeedEntry;
  updates?: SeriesUpdateGroup;
  onRequestAbandonSeries: (item: PopupFeedEntry) => void;
};

function FollowingTile({
  busy,
  item,
  updates,
  onRequestAbandonSeries,
}: FollowingTileProps) {
  const readPosition = getReadPositionText(item);
  const latestChapter = getLatestChapterText(item);
  const failure = getCheckFailureText(item.check);
  return (
    <article className="series-tile">
      <button
        type="button"
        className="series-tile__open"
        aria-label={`繼續閱讀 ${item.title}`}
        onClick={() => openContinueReading(item)}
      >
        <SeriesCover
          className="series-tile__cover"
          cover={item.cover}
          title={item.title}
        />
        {failure ? (
          <span className="series-tile__problem">{failure.label}</span>
        ) : null}
        {updates ? (
          <span className="series-tile__badge">
            新 {updates.entries.length} 章
          </span>
        ) : null}
      </button>
      <div className="series-tile__heading">
        <h2 className="series-tile__title" title={item.title}>
          {item.title}
        </h2>
        <Menu
          label={`${item.title} 的更多操作`}
          items={[
            updates
              ? {
                  label: `從 ${getUpdateChapterTitle(updates.earliest)} 讀起`,
                  onSelect: () => openUpdateChapter(updates.earliest),
                }
              : {
                  label: "繼續閱讀",
                  onSelect: () => openContinueReading(item),
                },
            {
              label: "開啟作品頁",
              disabled: !item.url,
              onSelect: () => openExternalUrl(item.url),
            },
            {
              label: "取消追蹤",
              tone: "danger",
              disabled: busy,
              onSelect: () => onRequestAbandonSeries(item),
            },
          ]}
        />
      </div>
      <p className="series-tile__progress" title={readPosition}>
        {readPosition}
      </p>
      {latestChapter ? (
        <p className="series-tile__progress" title={latestChapter}>
          {latestChapter}
        </p>
      ) : null}
      <p className="series-tile__progress" title={failure?.description}>
        {failure ? (
          <span className="sr-only">{failure.description}，</span>
        ) : null}
        {getCheckTimeText(item.check)}
      </p>
    </article>
  );
}

type CoverRowProps = {
  busy: boolean;
  columns: number;
  rows: PopupFeedEntry[];
  updatesByKey: ReadonlyMap<string, SeriesUpdateGroup>;
  onRequestAbandonSeries: (item: PopupFeedEntry) => void;
};

function CoverRow({
  ariaAttributes,
  busy,
  columns,
  index,
  onRequestAbandonSeries,
  rows,
  style,
  updatesByKey,
}: RowComponentProps<CoverRowProps>) {
  const start = index * columns;
  return (
    <div
      {...ariaAttributes}
      className="series-tile-row"
      style={{
        ...style,
        columnGap: TILE_GAP,
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      }}
    >
      {rows.slice(start, start + columns).map((item) => (
        <FollowingTile
          key={item.key}
          busy={busy}
          item={item}
          updates={updatesByKey.get(buildSeriesKey(item.site, item.comicsID))}
          onRequestAbandonSeries={onRequestAbandonSeries}
        />
      ))}
    </div>
  );
}

type ManageFollowingCoversProps = Omit<CoverRowProps, "columns">;

export function ManageFollowingCovers({
  busy,
  rows,
  updatesByKey,
  onRequestAbandonSeries,
}: ManageFollowingCoversProps) {
  const [width, setWidth] = useState(DEFAULT_LIST_WIDTH);
  const { columns, rowHeight } = getCoverWallLayout(width);
  const handleResize = useCallback((size: { width: number }) => {
    if (size.width > 0) setWidth(size.width);
  }, []);
  const rowProps = useMemo<CoverRowProps>(
    () => ({ busy, columns, rows, updatesByKey, onRequestAbandonSeries }),
    [busy, columns, onRequestAbandonSeries, rows, updatesByKey],
  );

  return (
    <List
      className="manage-feed-list popup-scrollbar scrollbar-stable"
      onResize={handleResize}
      overscanCount={COVER_ROW_OVERSCAN_COUNT}
      rowComponent={CoverRow}
      rowCount={Math.ceil(rows.length / columns)}
      rowHeight={rowHeight}
      rowProps={rowProps}
    />
  );
}
