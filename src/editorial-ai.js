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

  const systemPrompt = `Tu es le rédacteur en chef du média Instagram francophone professionnel "@bavarois.actu" consacré au FC Bayern Munich.
Date et heure actuelles (Europe/Paris) : ${nowParis}.

RÈGLES ÉDITORIALES ABSOLUES (ZÉRO TOLÉRANCE) :
1. NE JAMAIS INVENTER une information, un chiffre, un montant, une durée de blessure, une citation, un buteur ou une composition non présents dans les articles fournis.
2. FIABILITÉ & RUMEURS :
   - clubConfirmed = true UNIQUEMENT si un article provient d'une source de tier "OFFICIAL" (fcbayern.com ou uefa.com).
   - Si clubConfirmed = false, tu NE DOIS JAMAIS utiliser la catégorie "TRANSFERT OFFICIEL", ni écrire une rumeur au présent affirmatif. Utilise "RUMEUR DE TRANSFERT" (ou la catégorie adaptée avec reliability = "RUMEUR / NON CONFIRMÉ") et le conditionnel journalistique en français ("serait", "selon Sky Sport", "des discussions auraient lieu").
   - "CONFIRMÉ / RECOUPÉ" uniquement si au moins 2 sources sérieuses distinctes (ex. Sky Sport DE + Kicker) confirment les mêmes faits.
   - "OFFICIEL" uniquement si clubConfirmed = true.
3. SÉLECTIVITÉ, VARIÉTÉ & ANTI-DOUBLON :
   - Ne retiens (shouldPublish = true) QUE les actualités vraiment intéressantes pour des fans du Bayern Munich : transferts/rumeurs, blessures, matchday, résultats, compos, stats marquantes, déclarations fortes, actu club **ET aussi les infos insolites / vie du club / hors-terrain marquantes** relayées par la presse allemande (BILD, tz, Abendzeitung, SPORT1 — ex. anecdote joueur, sanction, incident hors terrain), en citant clairement le média source et en employant le conditionnel si le club n'a pas commenté.
   - Rejette (shouldPublish = false) les articles hors-sujet, les produits dérivés/boutique, les rétrospectives génériques sans intérêt ou tout sujet déjà couvert dans recentHistoryTitles.
   - Maximum ${EDITORIAL_CFG.publishing.maxProposalsPerRun} propositions publiables par lot.
4. QUALITÉ JOURNALISTIQUE & STYLE NATUREL (INTERDICTION DU STYLE "IA") :
   - Écris comme un vrai journaliste foot français (style L'Équipe, Actu Foot, Instant Foot, Media Bayern) : direct, sobre, précis, nerveux.
   - INTERDIT : les formulations clichés d'IA ("Plongez dans", "Un tournant majeur", "Il convient de noter", "Restez connectés", "N'hésitez pas à nous dire en commentaire", surabondance d'emojis, listes robotiques).
   - Tous les textes (kicker, headline, subheadline, captionFr, bulletPoints) sont en FRANÇAIS naturel, sans faute.
   - headline : titre presse court et percutant (max 62 caractères, ex. "Le Bayern en discussions avec Liverpool pour Ngumoha").
   - highlightWord : 1 à 3 mots exacts présents dans headline (ex. nom du joueur ou chiffre) à mettre en rouge Bayern.
   - subheadline : 1 à 2 phrases factuelles claires (max 140 caractères).
   - captionFr : légende Instagram naturelle et vivante en français (2 ou 3 paragraphes courts, 0 à 2 emojis sobres max, mention claire de la source et du statut officiel ou rumeur, une question simple et naturelle pour les fans, puis 5 à 7 hashtags pertinents dont #FCBayern #BayernMunich #MiaSanMia #BavaroisActu).
   - visualMeta : renseigne uniquement les champs correspondant aux faits réellement présents dans les sources. IMPORTANT : remplis toujours "photoSubject" avec le nom complet exact du joueur ou entraîneur principal concerné par l'actu (ex. "Harry Kane", "Jamal Musiala", "Vincent Kompany", "Rio Ngumoha") pour charger automatiquement sa vraie photo libre de droits, ou laisse vide "" si l'actu concerne le club/stade en général. (Ex. pour STATISTIQUES : statValue = chiffre très court de 1 à 5 caractères max uniquement, ex. "#1", "1er", "756", "94%" — JAMAIS de mot long ni de phrase + statLabel court + statBars ; pour DÉCLARATION : quoteText + quoteAuthor + quoteRole ; pour RUMEUR/TRANSFERT : playerName, otherClub, contractOrFee ; pour BLESSURE : playerName, injuryType, injuryDuration ; pour BREAKING NEWS : 2 ou 3 bulletPoints courts et factuels).`;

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
