import SeriesRow from "@components/SeriesRow";
import type { requestRemoveCard } from "@domain/actions/popup";
import {
  getUpdateChapterTitle,
  type PopupFeedEntry,
  type SeriesUpdateGroup,
} from "@domain/library";
import { getLastReadText, openUpdateChapter } from "@ui/feedEntry";
import { useCallback, useMemo, useState } from "react";
import {
  List,
  type RowComponentProps,
  useDynamicRowHeight,
} from "react-window";

const UPDATE_ROW_DEFAULT_HEIGHT = 118;
const UPDATE_LIST_OVERSCAN_COUNT = 6;
export const COLLAPSED_CHAPTER_COUNT = 5;

type UpdateRowProps = {
  busy: boolean;
  expandedKeys: ReadonlySet<string>;
  groups: SeriesUpdateGroup[];
  onDismiss: (group: SeriesUpdateGroup) => void;
  onToggle: (key: string) => void;
};

function ChapterChip({ entry }: { entry: PopupFeedEntry }) {
  const title = getUpdateChapterTitle(entry);
  return (
    <button
      type="button"
      className="chapter-chip"
      title={title}
      onClick={() => openUpdateChapter(entry)}
    >
      {title}
    </button>
  );
}

function UpdateRow({
  ariaAttributes,
  busy,
  expandedKeys,
  groups,
  index,
  onDismiss,
  onToggle,
  style,
}: RowComponentProps<UpdateRowProps>) {
  const group = groups[index];
  if (!group) {
    return null;
  }
  const { earliest, entries, key, latest } = group;
  const isSingle = entries.length === 1;
  const isExpanded = expandedKeys.has(key);
  const visibleEntries = isExpanded
    ? entries
    : entries.slice(0, COLLAPSED_CHAPTER_COUNT);
  const hiddenCount = entries.length - COLLAPSED_CHAPTER_COUNT;

  return (
    <div {...ariaAttributes} style={style}>
      <SeriesRow
        title={latest.title}
        titleHref={latest.url}
        cover={latest.cover}
        summary={`${latest.siteLabel}，${getLastReadText(latest)}`}
        actions={[
          {
            label: isSingle ? "略過" : "全部略過",
            variant: "quiet",
            disabled: busy,
            onClick: () => onDismiss(group),
          },
          {
            label: isSingle ? "閱讀" : "從最早的讀起",
            variant: "primary",
            onClick: () => openUpdateChapter(earliest),
          },
        ]}
      >
        <div className="chapter-chips">
          {visibleEntries.map((entry) => (
            <ChapterChip key={entry.key} entry={entry} />
          ))}
          {hiddenCount > 0 ? (
            <button
              type="button"
              className="chapter-chips__more"
              aria-expanded={isExpanded}
              onClick={() => onToggle(key)}
            >
              {isExpanded ? "收合" : `還有 ${hiddenCount} 章`}
            </button>
          ) : null}
        </div>
      </SeriesRow>
    </div>
  );
}

function getRowKey(index: number, { groups }: UpdateRowProps) {
  return groups[index]?.key ?? index;
}

type ManageUpdateListProps = {
  busy: boolean;
  groups: SeriesUpdateGroup[];
  searchKey: string;
  onRemoveCard: typeof requestRemoveCard;
};

export function ManageUpdateList({
  busy,
  groups,
  searchKey,
  onRemoveCard,
}: ManageUpdateListProps) {
  const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const rowHeights = useDynamicRowHeight({
    defaultRowHeight: UPDATE_ROW_DEFAULT_HEIGHT,
    key: `updates:${searchKey}`,
  });

  const handleToggle = useCallback((key: string) => {
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }, []);

  const handleDismiss = useCallback(
    ({ entries, latest }: SeriesUpdateGroup) => {
      onRemoveCard({
        category: "update",
        index: latest.index,
        comicsID: latest.comicsID,
        site: latest.site,
        // Without a chapter, every update of the series is dismissed.
        ...(entries.length === 1 ? { chapterID: latest.chapterID } : {}),
      });
    },
    [onRemoveCard],
  );

  const rowProps = useMemo<UpdateRowProps>(
    () => ({
      busy,
      expandedKeys,
      groups,
      onDismiss: handleDismiss,
      onToggle: handleToggle,
    }),
    [busy, expandedKeys, groups, handleDismiss, handleToggle],
  );

  return (
    <List
      className="manage-feed-list popup-scrollbar scrollbar-stable"
      overscanCount={UPDATE_LIST_OVERSCAN_COUNT}
      rowComponent={UpdateRow}
      rowCount={groups.length}
      rowHeight={rowHeights}
      rowKey={getRowKey}
      rowProps={rowProps}
    />
  );
}
