import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EDITORIAL_CFG = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../config/editorial.json"), "utf8")
);

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GEMINI_FALLBACK_MODELS = [
  GEMINI_MODEL,
  "gemini-3.5-flash-lite",
  "gemini-3-flash-preview",
  "gemini-flash-latest",
].filter((m, idx, arr) => m && arr.indexOf(m) === idx);

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    proposals: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          clusterId: { type: "STRING" },
          shouldPublish: { type: "BOOLEAN" },
          skipReason: { type: "STRING" },
          category: {
            type: "STRING",
            enum: EDITORIAL_CFG.categories,
          },
          reliability: {
            type: "STRING",
            enum: ["OFFICIEL", "CONFIRMÉ / RECOUPÉ", "RUMEUR / NON CONFIRMÉ"],
          },
          reliabilityScore: { type: "INTEGER" },
          clubConfirmed: { type: "BOOLEAN" },
          kicker: { type: "STRING" },
          headline: { type: "STRING" },
          highlightWord: { type: "STRING" },
          subheadline: { type: "STRING" },
          captionFr: { type: "STRING" },
          suggestedTimeCet: { type: "STRING" },
          sourceSummary: { type: "STRING" },
          visualMeta: {
            type: "OBJECT",
            properties: {
              photoSubject: { type: "STRING" },
              badgeRight: { type: "STRING" },
              playerName: { type: "STRING" },
              playerPosition: { type: "STRING" },
              contractOrFee: { type: "STRING" },
              otherClub: { type: "STRING" },
              injuryType: { type: "STRING" },
              injuryDuration: { type: "STRING" },
              homeTeam: { type: "STRING" },
              awayTeam: { type: "STRING" },
              scoreHome: { type: "STRING" },
              scoreAway: { type: "STRING" },
              competition: { type: "STRING" },
              matchDateTime: { type: "STRING" },
              stadium: { type: "STRING" },
              scorers: { type: "ARRAY", items: { type: "STRING" } },
              formation: { type: "STRING" },
              startingXI: { type: "ARRAY", items: { type: "STRING" } },
              bench: { type: "ARRAY", items: { type: "STRING" } },
              statValue: { type: "STRING" },
              statLabel: { type: "STRING" },
              statBars: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    label: { type: "STRING" },
                    value: { type: "STRING" },
                    percent: { type: "INTEGER" },
                  },
                },
              },
              quoteText: { type: "STRING" },
              quoteAuthor: { type: "STRING" },
              quoteRole: { type: "STRING" },
              bulletPoints: { type: "ARRAY", items: { type: "STRING" } },
            },
          },
        },
        required: [
          "clusterId",
          "shouldPublish",
          "category",
          "reliability",
          "reliabilityScore",
          "clubConfirmed",
          "kicker",
          "headline",
          "subheadline",
          "captionFr",
          "suggestedTimeCet",
          "sourceSummary",
        ],
      },
    },
  },
  required: ["proposals"],
};

export async function analyzeClustersWithGemini(clusters, recentHistoryTitles = []) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Variable GEMINI_API_KEY manquante (cle gratuite Google AI Studio requise).");
  }
  if (!clusters.length) return [];

  const nowParis = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date());

  const candidatePayload = clusters.slice(0, 8).map((c) => ({
    clusterId: c.id,
    clubConfirmedByFeedTier: c.clubConfirmed,
    sourcesCount: c.articles.length,
    latestPublishedAt: c.latestPublishedAt,
    articles: c.articles.map((a) => ({
      sourceName: a.sourceName,
      tier: a.tier,
      publishedAt: a.publishedAt,
      title: a.title,
      snippet: a.description,
      url: a.url,
    })),
  }));

  const systemPrompt = `You are the editor-in-chief of the international English-language FC Bayern Munich Instagram sports media account "@bavarois.actu".
Current date and time (Europe/Paris / CET): ${nowParis}.

ABSOLUTE EDITORIAL RULES (ZERO TOLERANCE):
1. NEVER INVENT any fact, number, transfer fee, injury timeline, quote, goalscorer, or lineup that is not explicitly present in the provided source articles.
2. RELIABILITY & RUMORS:
   - clubConfirmed = true ONLY if an article comes from an "OFFICIAL" tier source (fcbayern.com or uefa.com).
   - If clubConfirmed = false, NEVER use category "TRANSFERT OFFICIEL" and NEVER present a rumor as confirmed fact. Use "RUMEUR DE TRANSFERT" (or the relevant category with reliability = "RUMEUR / NON CONFIRMÉ") and cautious journalistic English ("reportedly", "according to Sky Sport Germany", "are said to have", "linked with").
   - Use reliability = "CONFIRMÉ / RECOUPÉ" ONLY when at least 2 distinct credible sources (e.g., Sky Sport DE + Kicker) corroborate the same facts.
   - Use reliability = "OFFICIEL" ONLY when clubConfirmed = true.
   - IMPORTANT: Keep the internal JSON enum values for "category" and "reliability" strictly matching the schema enum list, while EVERY visible text string MUST BE IN ENGLISH.
3. SELECTIVITY, VARIETY & ANTI-DUPLICATION:
   - Set shouldPublish = true ONLY for genuinely compelling FC Bayern stories: transfers/rumors, injuries, matchdays, results, lineups, standout stats, major quotes, club updates, AND notable off-pitch / dressing-room / German press stories (BILD, tz, Abendzeitung, SPORT1 — e.g. player incident, sanction, viral moment), clearly citing the outlet and using cautious wording if the club has not commented.
   - Reject (shouldPublish = false) off-topic articles, merch/shop promos, generic filler, or any story already covered in recentHistoryTitles.
   - Maximum ${EDITORIAL_CFG.publishing.maxProposalsPerRun} publishable proposals per batch.
4. JOURNALISTIC QUALITY & 100% NATURAL ENGLISH (ZERO "AI" STYLE):
   - Write like a top-tier international football desk (The Athletic, Sky Sports, ESPN FC, Bayern & Germany): sharp, direct, punchy, authentic English.
   - FORBIDDEN: generic AI clichés ("Dive into", "A major turning point", "It is worth noting", "Stay tuned", "Don't hesitate to let us know in the comments", excessive emojis, robotic bullet lists).
   - EVERY visible text field (kicker, headline, highlightWord, subheadline, captionFr, sourceSummary, visualMeta text fields, bulletPoints) MUST BE WRITTEN IN 100% NATURAL ENGLISH (note: the JSON field is still named "captionFr" for pipeline compatibility, put the full English Instagram caption in it!).
   - headline: short, punchy sports front-page headline in English (max 60 characters, e.g. "Bayern open direct talks with Liverpool for Ngumoha").
   - highlightWord: 1 to 3 exact words present inside headline (e.g. player name or key number) to highlight in Bayern red.
   - subheadline: 1 to 2 crisp factual sentences in English (max 135 characters).
   - captionFr: natural, engaging Instagram caption IN ENGLISH (2–3 short paragraphs, 0–2 subtle emojis max, clear source attribution & official vs rumor distinction, one simple natural question for Bayern fans worldwide, followed by 5–7 relevant English/Bayern hashtags including #FCBayern #BayernMunich #MiaSanMia #BavaroisActu).
   - sourceSummary: ultra-short clean source credit in English (max 45 characters, e.g. "fcbayern.com" or "Sky Sport DE • Kicker" — NEVER a full sentence!).
   - visualMeta: populate ONLY fields backed by the sources, all values in English. IMPORTANT: always set "photoSubject" to the exact full name of the main player or coach (e.g. "Harry Kane", "Jamal Musiala", "Vincent Kompany", "Rio Ngumoha") to automatically load a verified HD licensed photo, or leave "" for club/stadium stories. (For STATISTIQUES: statValue = ultra-short 1–5 char figure ONLY, e.g. "#1", "756", "94%", "12" — NEVER a long word or sentence + short English statLabel + statBars; for DÉCLARATION: English translated quoteText + quoteAuthor + English quoteRole; for RUMEUR/TRANSFERT: playerName, otherClub, contractOrFee in English; for BLESSURE: playerName, injuryType, injuryDuration in English; for BREAKING NEWS: 2–3 short factual English bulletPoints).`;

  const userPrompt = JSON.stringify({
    recentHistoryTitles: recentHistoryTitles.slice(0, 40),
    candidates: candidatePayload,
  });

  const requestBody = JSON.stringify({
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
    },
  });

  let data = null;
  let lastErr = null;
  for (const model of GEMINI_FALLBACK_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(45000),
      body: requestBody,
    });
    if (res.ok) {
      data = await res.json();
      break;
    }
    const errBody = await res.text();
    lastErr = new Error(`Gemini API (${model}) HTTP ${res.status}: ${errBody.slice(0, 300)}`);
    if (![404, 429, 500, 503].includes(res.status)) {
      throw lastErr;
    }
  }
  if (!data) {
    throw lastErr || new Error("Tous les modeles Gemini ont echoue.");
  }
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Reponse vide de Gemini API.");
  }

  const parsed = JSON.parse(rawText);
  const clusterMap = new Map(clusters.map((c) => [c.id, c]));

  const verified = [];
  for (const prop of parsed.proposals || []) {
    if (!prop.shouldPublish) continue;
    const cluster = clusterMap.get(prop.clusterId);
    if (!cluster) continue;

    // Hard safety guardrail: never allow OFFICIEL or TRANSFERT OFFICIEL unless a real OFFICIAL feed was in the cluster
    const clubConfirmed = Boolean(cluster.clubConfirmed && prop.clubConfirmed);
    let category = prop.category;
    let reliability = prop.reliability;
    if (!clubConfirmed) {
      if (category === "TRANSFERT OFFICIEL") category = "RUMEUR DE TRANSFERT";
      if (reliability === "OFFICIEL") {
        reliability = cluster.articles.length >= 2 ? "CONFIRMÉ / RECOUPÉ" : "RUMEUR / NON CONFIRMÉ";
      }
    }

    verified.push({
      ...prop,
      category,
      reliability,
      clubConfirmed,
      fingerprint: cluster.fingerprint,
      sourcePublishedAt: cluster.latestPublishedAt,
      sourceUrls: cluster.articles.map((a) => a.url),
      sourceNames: [...new Set(cluster.articles.map((a) => a.sourceName))],
      originalTitles: cluster.articles.map((a) => a.title),
    });
  }

  return verified.slice(0, EDITORIAL_CFG.publishing.maxProposalsPerRun);
}
