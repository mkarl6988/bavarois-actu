import crypto from "node:crypto";

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "into", "over", "after", "about", "will", "have", "has",
  "der", "die", "das", "und", "mit", "von", "für", "fur", "aus", "bei", "nach", "über", "uber", "zum", "zur",
  "ein", "eine", "einen", "einem", "dem", "den", "des", "ist", "sind", "war", "wird", "hat", "haben", "sich",
  "les", "des", "une", "pour", "avec", "dans", "sur", "par", "est", "sont", "qui", "que",
  "bayern", "munich", "munchen", "münchen", "fcb", "fc", "sky", "kicker", "bild", "uefa", "news", "sport", "de", "com"
]);

export function canonicalizeUrl(rawUrl = "") {
  try {
    const u = new URL(rawUrl.trim());
    const removeParams = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "oc", "fbclid", "gclid"];
    for (const p of removeParams) u.searchParams.delete(p);
    u.hash = "";
    return `${u.origin}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export function tokenizeTopic(text = "") {
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return [...new Set(normalized)];
}

export function jaccardSimilarity(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function buildFingerprint(title, publishedAt = "") {
  const topTokens = tokenizeTopic(title).sort().slice(0, 6).join("-");
  const day = (publishedAt || new Date().toISOString()).slice(0, 10);
  const raw = `${day}:${topTokens}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

/**
 * Deduplicates incoming items against history AND clusters multi-source coverage of the same story.
 */
export function filterAndClusterNews(items, history = {}) {
  const seenUrls = new Set((history.urls || []).map(canonicalizeUrl));
  const seenFingerprints = new Set(history.fingerprints || []);
  const recentHistoryTokenSets = (history.recentTitles || []).map((t) => tokenizeTopic(t));

  const unseen = [];
  const localUrls = new Set();

  for (const item of items) {
    const canon = canonicalizeUrl(item.url);
    if (seenUrls.has(canon) || localUrls.has(canon)) continue;

    const tokens = tokenizeTopic(item.title);
    const fp = buildFingerprint(item.title, item.publishedAt);
    if (seenFingerprints.has(fp)) continue;

    const tooCloseToHistory = recentHistoryTokenSets.some(
      (histTokens) => jaccardSimilarity(tokens, histTokens) >= 0.45
    );
    if (tooCloseToHistory) continue;

    localUrls.add(canon);
    unseen.push({ ...item, canonicalUrl: canon, tokens, fingerprint: fp });
  }

  // Group unseen items covering the same story across multiple outlets (recoupement)
  const clusters = [];
  for (const item of unseen) {
    let matchedCluster = null;
    for (const cluster of clusters) {
      const sim = jaccardSimilarity(item.tokens, cluster.tokens);
      if (sim >= 0.35) {
        matchedCluster = cluster;
        break;
      }
    }

    if (matchedCluster) {
      matchedCluster.articles.push(item);
      matchedCluster.tokens = [...new Set([...matchedCluster.tokens, ...item.tokens])];
      if (item.publishedMs > matchedCluster.latestPublishedMs) {
        matchedCluster.latestPublishedMs = item.publishedMs;
        matchedCluster.latestPublishedAt = item.publishedAt;
      }
      if (item.tier === "OFFICIAL") matchedCluster.clubConfirmed = true;
      matchedCluster.maxTrustScore = Math.max(matchedCluster.maxTrustScore, item.trustScore);
    } else {
      clusters.push({
        id: `bayern_${item.fingerprint}`,
        fingerprint: item.fingerprint,
        leadTitle: item.title,
        tokens: item.tokens,
        latestPublishedMs: item.publishedMs,
        latestPublishedAt: item.publishedAt,
        clubConfirmed: item.tier === "OFFICIAL",
        maxTrustScore: item.trustScore,
        articles: [item],
      });
    }
  }

  // Rank clusters: official club news first, then multi-source corroborated stories, then recency
  clusters.sort((a, b) => {
    const scoreA = (a.clubConfirmed ? 50 : 0) + Math.min(a.articles.length, 4) * 18 + a.maxTrustScore * 0.25;
    const scoreB = (b.clubConfirmed ? 50 : 0) + Math.min(b.articles.length, 4) * 18 + b.maxTrustScore * 0.25;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.latestPublishedMs - a.latestPublishedMs;
  });

  return clusters;
}
