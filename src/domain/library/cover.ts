/**
 * Cover hosts and paths that a site retired while keeping the same file
 * elsewhere. The retired DM5 host accepts connections but never answers.
 */
const RETIRED_COVER_RULES: ReadonlyArray<[RegExp, string]> = [
  [/^https?:\/\/mhfm(\d+)us\.cdnmanhua\.net\//, "https://mhfm$1tw.cdndm5.com/"],
  [
    /^https:\/\/www\.8comic\.com\/pics\/(\d+)\/(\d+)m\.jpg$/,
    "https://www.8comic.com/pics/$1/$2.jpg",
  ],
];

/**
 * Maps a stored cover URL to one that still works. Applied when reading, so
 * covers from older versions, backups and Chrome Sync need no migration.
 */
export function resolveCoverURL(cover: string) {
  for (const [pattern, replacement] of RETIRED_COVER_RULES) {
    if (pattern.test(cover)) return cover.replace(pattern, replacement);
  }
  return cover;
}
