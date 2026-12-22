import { type Observable, of } from "rxjs";
import { map, mergeMap } from "rxjs/operators";

import { SeriesMovedError, SeriesUnavailableError } from "../errors";
import { fetchFinalURL$, fetchText$ } from "../http";
import {
  parseDm5Cover,
  parseDm5RssMetaStrict,
  parseDm5SeriesSlug,
  resolveDm5RssUrl,
} from "./metaParser";

/**
 * DM5 answers 200 with an empty RSS for a renamed series as well as for a
 * removed one. Only the series page redirects to the new slug.
 */
function explainEmptyRss$(url: string): Observable<never> {
  return fetchFinalURL$(url, "DM5 series page").pipe(
    map((finalURL) => {
      const slug = parseDm5SeriesSlug(finalURL);
      if (slug && slug !== parseDm5SeriesSlug(url)) {
        throw new SeriesMovedError(slug, finalURL);
      }
      throw new SeriesUnavailableError("DM5 has no chapters for the series.");
    }),
  );
}

/**
 * Chapters come from RSS only. The series page lists them in a per-series
 * order, so using it as a fallback would corrupt the update checkpoint.
 */
export function fetchMeta$(url: string) {
  return fetchText$(resolveDm5RssUrl(url), "DM5 RSS").pipe(
    mergeMap((xml) =>
      xml.trim() ? of(parseDm5RssMetaStrict(xml)) : explainEmptyRss$(url),
    ),
  );
}

/** RSS has no cover, so it takes a separate request for the series page. */
export function fetchCover$(url: string) {
  return fetchText$(url, "DM5 series page").pipe(map(parseDm5Cover));
}
