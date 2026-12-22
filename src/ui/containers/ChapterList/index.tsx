import Icon from "@components/Icon";
import IconButton from "@components/IconButton";
import { navigateChapter } from "@domain/actions/reader";
import type { ComicsChapterRecord, ComicsState } from "@domain/reducers/comics";
import useDialogFocus from "@ui/hooks/useDialogFocus";
import {
  type MouseEvent,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { connect } from "react-redux";
import {
  List,
  type ListImperativeAPI,
  type RowComponentProps,
} from "react-window";

const CHAPTER_ROW_HEIGHT = 44;
const CHAPTER_LIST_DEFAULT_HEIGHT = 520;
const CHAPTER_OVERSCAN_COUNT = 8;

type ChapterListOwnProps = {
  show: boolean;
  showChapterListHandler: () => void;
};

type ChapterListStateProps = {
  chapterList: string[];
  chapterNowIndex: number;
  chapters: Record<string, ComicsChapterRecord>;
  read: string[];
};

type ChapterListProps = ChapterListOwnProps &
  ChapterListStateProps & {
    navigateChapter: typeof navigateChapter;
  };

type ChapterItem = {
  chapterID: string;
  /** Position in the full chapter list, not in the filtered one. */
  index: number;
  title: string;
};

type ChapterRowProps = {
  chapterNowIndex: number;
  items: ChapterItem[];
  onChapterSelect: (event: MouseEvent<HTMLButtonElement>) => void;
  readSet: Set<string>;
};

function ChapterRow({
  ariaAttributes,
  chapterNowIndex,
  index,
  items,
  onChapterSelect,
  readSet,
  style,
}: RowComponentProps<ChapterRowProps>) {
  const item = items[index];
  if (!item) {
    return null;
  }
  const isCurrent = item.index === chapterNowIndex;
  const isRead = !isCurrent && readSet.has(item.chapterID);
  const state = isCurrent ? "current" : isRead ? "read" : "unread";

  return (
    <div {...ariaAttributes} className="reader-chapter-row" style={style}>
      <button
        type="button"
        className={`reader-chapter-item reader-chapter-item--${state}`}
        aria-current={isCurrent ? "true" : undefined}
        title={item.title}
        data-chapter-index={item.index}
        onClick={onChapterSelect}
      >
        <span className="min-w-0 flex-1 truncate">{item.title}</span>
        {isCurrent || isRead ? (
          <span className="reader-chapter-item__state">
            {isCurrent ? "閱讀中" : "已讀"}
          </span>
        ) : null}
      </button>
    </div>
  );
}

function ChapterSheet({
  chapterList,
  chapterNowIndex,
  chapters,
  navigateChapter,
  read,
  showChapterListHandler: onClose,
}: ChapterListProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<ListImperativeAPI | null>(null);
  const initialRowIndexRef = useRef(chapterNowIndex);
  const rowCountRef = useRef(0);
  const [query, setQuery] = useState("");
  const normalizedQuery = useDeferredValue(query).trim().toLowerCase();
  const readSet = useMemo(() => new Set(read), [read]);
  const items = useMemo(
    () =>
      chapterList
        .map<ChapterItem>((chapterID, index) => ({
          chapterID,
          index,
          title: chapters[chapterID]?.title || chapterID,
        }))
        .filter((item) => item.title.toLowerCase().includes(normalizedQuery)),
    [chapterList, chapters, normalizedQuery],
  );

  useDialogFocus({
    open: true,
    dialogRef,
    initialFocusRef: closeButtonRef,
    onEscape: onClose,
  });

  useLayoutEffect(() => {
    rowCountRef.current = items.length;
  }, [items]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const index = initialRowIndexRef.current;
      if (listRef.current && index >= 0 && index < rowCountRef.current) {
        listRef.current.scrollToRow({ index, align: "center" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
    // Only the opening position; later updates must not move the list. A search
    // may already have shortened it when the frame runs.
  }, []);

  const chapterSelectHandler = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const index = Number(event.currentTarget.dataset.chapterIndex);
      if (!Number.isInteger(index) || index < 0) return;
      navigateChapter(index);
      onClose();
    },
    [navigateChapter, onClose],
  );

  return (
    <div
      className="reader-chapter-backdrop"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={dialogRef}
        className="reader-chapter-sheet"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="chapter-list-title"
        tabIndex={-1}
      >
        <div className="reader-chapter-sheet__header">
          <h2 id="chapter-list-title" className="ds-dialog__title">
            章節
          </h2>
          <span className="reader-chapter-sheet__count">
            共 {chapterList.length} 章
          </span>
          <IconButton
            ref={closeButtonRef}
            ariaLabel="關閉"
            onClickHandler={onClose}
          >
            <Icon name="close" />
          </IconButton>
        </div>
        <label className="ds-search reader-chapter-sheet__search">
          <Icon name="search" />
          <span className="sr-only">搜尋章節</span>
          <input
            type="search"
            className="ds-search__input"
            placeholder="搜尋章節"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
        {items.length > 0 ? (
          <List
            className="reader-chapter-list popup-scrollbar"
            defaultHeight={CHAPTER_LIST_DEFAULT_HEIGHT}
            listRef={listRef}
            overscanCount={CHAPTER_OVERSCAN_COUNT}
            rowComponent={ChapterRow}
            rowCount={items.length}
            rowHeight={CHAPTER_ROW_HEIGHT}
            rowProps={{
              chapterNowIndex,
              items,
              onChapterSelect: chapterSelectHandler,
              readSet,
            }}
          />
        ) : (
          <p className="reader-chapter-sheet__empty" role="status">
            {chapterList.length > 0 ? "找不到符合的章節。" : "尚未載入章節。"}
          </p>
        )}
      </div>
    </div>
  );
}

function ChapterList(props: ChapterListProps) {
  // Mounted per opening, so the search text and scroll position start fresh.
  return props.show ? <ChapterSheet {...props} /> : null;
}

const HIDDEN_STATE: ChapterListStateProps = {
  chapterList: [],
  chapterNowIndex: -1,
  chapters: {},
  read: [],
};

function mapStateToProps(
  { comics }: { comics: ComicsState },
  { show }: ChapterListOwnProps,
): ChapterListStateProps {
  // Reading keeps updating these fields; skip that work while closed.
  if (!show) {
    return HIDDEN_STATE;
  }
  const { chapterList, chapterNowIndex, chapters, read } = comics;
  return { chapterList, chapterNowIndex, chapters, read };
}

export default connect(mapStateToProps, { navigateChapter })(ChapterList);
