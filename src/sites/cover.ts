/**
 * Covers are optional: an unusable one is dropped instead of failing the whole
 * metadata parse, which would also lose the chapters.
 */
export function parseOptionalCover(parse: () => string) {
  try {
    return parse();
  } catch {
    return "";
  }
}
