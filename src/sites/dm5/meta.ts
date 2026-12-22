import { map } from "rxjs/operators";

import { fetchText$ } from "../http";
import {
  parseDm5Cover,
  parseDm5RssMetaStrict,
  resolveDm5RssUrl,
} from "./metaParser";

/**
 * Chapters come from RSS only. The series page lists them in a per-series
 * order, so using it as a fallback would corrupt the update checkpoint.
 */
export function fetchMeta$(url: string) {
  return fetchText$(resolveDm5RssUrl(url), "DM5 RSS").pipe(
    map(parseDm5RssMetaStrict),
  );
}

/** RSS has no cover, so it takes a separate request for the series page. */
export function fetchCover$(url: string) {
  return fetchText$(url, "DM5 series page").pipe(map(parseDm5Cover));
}
