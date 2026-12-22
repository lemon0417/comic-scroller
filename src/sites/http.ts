import { Observable } from "rxjs";

import { SiteRequestError } from "./errors";

type RequestOptions = Pick<
  RequestInit,
  "redirect" | "credentials" | "headers" | "method"
>;

function request$(
  url: string,
  source: string,
  options: RequestOptions,
  read: (response: Response) => string | Promise<string>,
) {
  return new Observable<string>((subscriber) => {
    const controller = new AbortController();
    let settled = false;

    void fetch(url, { ...options, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new SiteRequestError(
            `${source} request failed: ${response.status}`,
            response.status,
          );
        }
        return read(response);
      })
      .then(
        (value) => {
          if (subscriber.closed) return;
          settled = true;
          subscriber.next(value);
          subscriber.complete();
        },
        (error: unknown) => {
          if (subscriber.closed) return;
          settled = true;
          subscriber.error(
            error instanceof SiteRequestError
              ? error
              : new SiteRequestError(
                  error instanceof Error ? error.message : String(error),
                ),
          );
        },
      );

    return () => {
      if (!settled) {
        controller.abort();
      }
    };
  });
}

export function fetchText$(
  url: string,
  source: string,
  options: Omit<RequestOptions, "method"> = {},
) {
  return request$(url, source, options, (response) => response.text());
}

/** Where a URL leads after redirects, without downloading the page. */
export function fetchFinalURL$(url: string, source: string) {
  return request$(url, source, { method: "HEAD" }, (response) => response.url);
}
