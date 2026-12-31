import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCES_PATH = path.resolve(__dirname, "../config/sources.json");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function decodeEntities(str = "") {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&rsquo;|&lsquo;/g, "'")
    .replace(/&rdquo;|&ldquo;/g, '"')
    .replace(/&ndash;|&mdash;/g, "-")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const m = block.match(re);
  return m ? decodeEntities(m[1]) : "";
}

function extractLink(block) {
  const standard = extractTag(block, "link");
  if (standard && standard.startsWith("http")) return standard;
  const atomMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i);
  if (atomMatch) return decodeEntities(atomMatch[1]);
  const guid = extractTag(block, "guid");
  if (guid && guid.startsWith("http")) return guid;
  return "";
}

function parseRssXml(xml, feed) {
  const items = [];
  const itemBlocks = [
    ...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi),
    ...xml.matchAll(/<entry\b[\s\S]*?<\/entry>/gi),
  ];

  for (const match of itemBlocks) {
    const block = match[0];
    const title = extractTag(block, "title");
    const link = extractLink(block);
    const rawDate =
      extractTag(block, "pubDate") ||
      extractTag(block, "published") ||
      extractTag(block, "updated") ||
      extractTag(block, "dc:date");
    const description =
      extractTag(block, "description") ||
      extractTag(block, "summary") ||
      extractTag(block, "content:encoded") ||
      "";
    const sourceTag = extractTag(block, "source");

    if (!title || !link || !rawDate) continue;

    const timestamp = Date.parse(rawDate);
    if (Number.isNaN(timestamp)) continue;

    if (Array.isArray(feed.filterKeywords) && feed.filterKeywords.length > 0) {
      const haystack = `${title} ${description}`.toLowerCase();
      const matched = feed.filterKeywords.some((kw) => haystack.includes(kw.toLowerCase()));
      if (!matched) continue;
    }

    items.push({
      title,
      description: description.slice(0, 600),
      url: link,
      publishedAt: new Date(timestamp).toISOString(),
      publishedMs: timestamp,
      feedId: feed.id,
      sourceName: sourceTag || feed.name,
      domain: feed.domain,
      tier: feed.tier,
      trustScore: feed.trustScore,
    });
  }

  return items;
}

async function fetchFeedWithRetry(feed, maxAttempts = 2) {
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(feed.url, {
        signal: AbortSignal.timeout(12000),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; BavaroisActuBot/1.0; +https://instagram.com/bavarois.actu)",
          Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        },
      });
      if (res.status === 429 && attempt < maxAttempts) {
        await sleep(3000 * attempt);
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const xml = await res.text();
      return parseRssXml(xml, feed);
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) await sleep(1500 * attempt);
    }
  }
  throw lastError;
}

export async function collectBayernNews(options = {}) {
  const cfg = JSON.parse(fs.readFileSync(SOURCES_PATH, "utf8"));
  const freshnessHours = Number(options.freshnessHours ?? process.env.FRESHNESS_HOURS ?? cfg.freshnessHours ?? 6);
  const maxItemsPerFeed = Number(options.maxItemsPerFeed ?? cfg.maxItemsPerFeed ?? 15);
  const requestDelayMs = Number(options.requestDelayMs ?? cfg.requestDelayMs ?? 1600);
  const cutoffMs = Date.now() - freshnessHours * 60 * 60 * 1000;

  const allItems = [];
  const feedStats = [];
  const warnings = [];

  for (let i = 0; i < cfg.feeds.length; i++) {
    const feed = cfg.feeds[i];
    if (i > 0 && feed.url.includes("news.google.com")) {
      await sleep(requestDelayMs);
    }

    try {
      const parsed = await fetchFeedWithRetry(feed);
      const fresh = parsed
        .filter((item) => item.publishedMs >= cutoffMs)
        .sort((a, b) => b.publishedMs - a.publishedMs)
        .slice(0, maxItemsPerFeed);

      allItems.push(...fresh);
      feedStats.push({
        feedId: feed.id,
        name: feed.name,
        status: "OK",
        totalParsed: parsed.length,
        freshCount: fresh.length,
      });
    } catch (err) {
      warnings.push(`${feed.name}: ${err.message}`);
      feedStats.push({
        feedId: feed.id,
        name: feed.name,
        status: "ERROR",
        error: err.message,
        freshCount: 0,
      });
    }
  }

  allItems.sort((a, b) => b.publishedMs - a.publishedMs);
  return {
    items: allItems,
    feedStats,
    warnings,
    freshnessHours,
    scannedAt: new Date().toISOString(),
  };
}
