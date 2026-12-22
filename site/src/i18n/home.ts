export type HomeLocale = "zh-TW" | "en";

type HomeCopy = {
  path: string;
  title: string;
  description: string;
  navInstall: string;
  dark: string;
  language: string;
  /** Phrases that must not break in the middle. */
  heading: string[];
  lead: string;
  download: string;
  howToInstall: string;
  caption?: string;
  readerBarAlt: string;
  readerPagesAlt: string;
  popup: { heading: string; body: string; alt: string };
  library: { heading: string; body: string; alt: string };
  facts: { title: string; body: string }[];
  sites: { heading: string; list: { name: string; note?: string }[]; body: string };
  install: {
    heading: string;
    /** Trusted markup: may contain <code>. */
    steps: string[];
    more: string;
    note: string;
  };
  license: string;
  devDocs: string;
};

export const HOME_COPY: Record<HomeLocale, HomeCopy> = {
  "zh-TW": {
    path: "",
    title: "Comic Scroller：看漫畫，不用一直按下一頁",
    description:
      "Chrome 擴充功能。在 DM5、8comic、漫畫櫃、包子漫畫、MYCOMIC 點開章節，圖片會由上往下排，看完一話直接接下一話。",
    navInstall: "安裝說明",
    dark: "深色",
    language: "語言",
    heading: ["看漫畫，", "不用一直按下一頁"],
    lead: "Comic Scroller 是 Chrome 擴充功能。在支援的網站點開章節，會改用它的閱讀器顯示：圖片由上往下排，看完一話直接接下一話。",
    download: "下載最新版",
    howToInstall: "安裝方式",
    readerBarAlt: "閱讀器工具列：章節、上一章、下一章、顯示比例、追蹤",
    readerPagesAlt: "由上往下連續排列的漫畫頁，第 3 話結束後直接接第 4 話",
    popup: {
      heading: "從上次看到的地方繼續",
      body: "點工具列的圖示，就能回到上次看的那一話。追蹤的漫畫有新章節時，也會列在這裡。",
      alt: "彈窗：上方是繼續閱讀，下方是有新章節的漫畫",
    },
    library: {
      heading: "追蹤清單和閱讀紀錄",
      body: "可以用封面或列表顯示，也可以搜尋，或只看有更新的。每部漫畫都會標示看到第幾話、最新出到第幾話。",
      alt: "書庫的追蹤頁，用封面顯示追蹤的漫畫",
    },
    facts: [
      { title: "更新通知", body: "定期檢查追蹤的漫畫，有新章節會跳通知。" },
      { title: "資料存在自己的電腦", body: "不用註冊，也沒有另外的伺服器。" },
      { title: "備份和同步", body: "可以匯出成檔案，或用 Chrome 同步到其他電腦。" },
    ],
    sites: {
      heading: "支援的網站",
      list: [
        { name: "DM5", note: "動漫屋" },
        { name: "8comic", note: "無限動漫" },
        { name: "漫畫櫃" },
        { name: "包子漫畫" },
        { name: "MYCOMIC", note: "我的漫畫" },
      ],
      body: "點閱讀器上方的書名，可以開啟原網站的作品頁。",
    },
    install: {
      heading: "安裝方式",
      steps: [
        "下載最新版的 zip，解壓縮。",
        "在網址列輸入 <code>chrome://extensions</code>，打開「開發人員模式」。",
        "按「載入未封裝項目」，選剛才解壓縮的資料夾。",
      ],
      more: "詳細安裝說明",
      note: "目前要手動更新。有新版時，彈窗和書庫會顯示提示。",
    },
    license: "MIT 授權，修改自 zeroshine 的 ComicsScroller",
    devDocs: "開發文件",
  },
  en: {
    path: "en/",
    title: "Comic Scroller: read manga without clicking next page",
    description:
      "A Chrome extension for DM5, 8comic, Manhuagui, Baozimh and MYCOMIC. Chapters open with the pages stacked top to bottom and the next chapter right below.",
    navInstall: "Install",
    dark: "Dark",
    language: "Language",
    heading: ["Read manga without clicking next page"],
    lead: "Comic Scroller is a Chrome extension. Open a chapter on a supported site and it loads in the extension's own reader, with the pages stacked top to bottom and the next chapter right below.",
    download: "Download latest version",
    howToInstall: "How to install",
    caption: "The interface is in Traditional Chinese.",
    readerBarAlt: "Reader toolbar: chapters, previous, next, zoom, follow",
    readerPagesAlt:
      "Manga pages stacked top to bottom; chapter 4 starts right after chapter 3",
    popup: {
      heading: "Continue from your last chapter",
      body: "Click the toolbar icon to go back to the chapter you were on. New chapters of series you follow are listed there too.",
      alt: "Popup: continue reading at the top, series with new chapters below",
    },
    library: {
      heading: "Followed series and reading history",
      body: "View them as covers or a list, search, or show only the ones with updates. Each series shows the chapter you are on and the latest one out.",
      alt: "Library page showing followed series as covers",
    },
    facts: [
      {
        title: "Update notifications",
        body: "Followed series are checked regularly, and you get a notification for new chapters.",
      },
      {
        title: "Data stays on your computer",
        body: "There is no sign-up and no separate server.",
      },
      {
        title: "Backup and sync",
        body: "Export to a file, or use Chrome Sync for your other computers.",
      },
    ],
    sites: {
      heading: "Supported sites",
      list: [
        { name: "DM5", note: "動漫屋" },
        { name: "8comic", note: "無限動漫" },
        { name: "Manhuagui", note: "漫畫櫃" },
        { name: "Baozimh", note: "包子漫畫" },
        { name: "MYCOMIC", note: "我的漫畫" },
      ],
      body: "Click the title at the top of the reader to open the series page on the original site.",
    },
    install: {
      heading: "How to install",
      steps: [
        "Download the latest zip and extract it.",
        "Go to <code>chrome://extensions</code> and turn on Developer mode.",
        "Click Load unpacked and select the extracted folder.",
      ],
      more: "Detailed instructions",
      note: "Updates are manual for now. The popup and library show a notice when there is a new version.",
    },
    license: "MIT license. Based on ComicsScroller by zeroshine",
    devDocs: "Developer docs",
  },
};
