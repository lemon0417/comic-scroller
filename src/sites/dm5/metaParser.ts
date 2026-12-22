import type { ChapterRecord } from "@domain/library";
import { XMLParser } from "fast-xml-parser";

const baseURL = "https://www.dm5.com";
const dm5ChapterHosts = new Set(["www.dm5.com", "tel.dm5.com"]);
const dm5ChapterPathRegex = /^\/(m\d+)\/?$/i;
const rssXmlParser = new XMLParser({
  ignoreAttributes: true,
  trimValues: true,
});

const stripTags = (input: string) =>
  input
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** The `manhua-*` slug of a series page; empty for any other URL. */
export function parseDm5SeriesSlug(url: string) {
  const { hostname, pathname } = new URL(url);
  return dm5ChapterHosts.has(hostname)
    ? /^\/(manhua-[^/]+)\/?$/.exec(pathname)?.[1] || ""
    : "";
}

export function resolveDm5RssUrl(comicUrl: string) {
  const slug = parseDm5SeriesSlug(comicUrl);
  if (!slug) throw new Error("Invalid DM5 series URL.");
  return `${new URL(comicUrl).origin}/${slug.replace("manhua-", "rss-")}/`;
}

function parseDm5ChapterLink(rawUrl: string) {
  if (!rawUrl.trim()) {
    return null;
  }
  try {
    const parsedUrl = new URL(rawUrl, baseURL);
    const chapterMatch = dm5ChapterPathRegex.exec(parsedUrl.pathname);
    if (
      !dm5ChapterHosts.has(parsedUrl.hostname.toLowerCase()) ||
      !chapterMatch
    ) {
      return null;
    }
    return {
      chapterID: chapterMatch[1].toLowerCase(),
      href: parsedUrl.toString(),
    };
  } catch {
    return null;
  }
}

function toRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function toText(value: unknown) {
  return typeof value === "string" || typeof value === "number"
    ? String(value).trim()
    : "";
}

function toRssItems(value: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(value)) {
    return value.map((item) => toRecord(item));
  }
  if (value && typeof value === "object") {
    return [toRecord(value)];
  }
  return [];
}

const parseRssMeta = (xml: string) => {
  const parsedXml = toRecord(rssXmlParser.parse(xml));
  const channel = toRecord(toRecord(parsedXml.rss).channel);
  const title = toText(channel.title);
  const chapterList: string[] = [];
  const chapters: Record<string, ChapterRecord> = {};

  for (const item of toRssItems(channel.item)) {
    const chapterLink = parseDm5ChapterLink(toText(item.link));
    if (!chapterLink) continue;
    chapterList.push(chapterLink.chapterID);
    chapters[chapterLink.chapterID] = {
      title: stripTags(toText(item.title)).replaceAll(/\s+/g, " "),
      href: chapterLink.href,
    };
  }

  return { title, chapterList, chapters };
};

export function parseDm5RssMetaStrict(xml: string) {
  const meta = parseRssMeta(xml);
  if (meta.chapterList.length === 0) {
    throw new Error(
      "DM5 RSS metadata did not include any usable chapter links.",
    );
  }
  return meta;
}

export function parseDm5Cover(html: string) {
  const coverMatch =
    /banner_detail[\s\S]*?class="cover"[\s\S]*?<img[^>]+src="([^"]+)"/i.exec(
      html,
    );
  return coverMatch ? coverMatch[1] : "";
}
