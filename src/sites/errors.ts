/** A request that got no usable response. `status` is missing without one. */
export class SiteRequestError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "SiteRequestError";
    this.status = status;
  }
}

/** For sites that answer 200 for a series they no longer have. */
export class SeriesUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SeriesUnavailableError";
  }
}
