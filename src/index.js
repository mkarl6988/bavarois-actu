import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectBayernNews } from "./feeds.js";
import { filterAndClusterNews } from "./dedup.js";
import { analyzeClustersWithGemini } from "./editorial-ai.js";
import { renderProposalsToMedia } from "./render.js";
import {
  fetchHistory,
  submitProposal,
  logRun,
  sendErrorAlert,
  isAppsScriptConfigured,
} from "./apps-script-client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const EDITORIAL_CFG = JSON.parse(
  fs.readFileSync(path.resolve(ROOT, "config/editorial.json"), "utf8")
);
const LOCAL_HISTORY_FILE = path.resolve(ROOT, "data/history.json");
const MEDIA_OUTPUT_DIR = path.resolve(ROOT, "public/posts");

function loadLocalHistory() {
  try {
    if (fs.existsSync(LOCAL_HISTORY_FILE)) {
      return JSON.parse(fs.readFileSync(LOCAL_HISTORY_FILE, "utf8"));
    }
  } catch {
    // ignore corrupt cache
  }
  return { urls: [], fingerprints: [], recentTitles: [] };
}

function saveLocalHistory(history, addedProposals) {
  fs.mkdirSync(path.dirname(LOCAL_HISTORY_FILE), { recursive: true });
  const urls = new Set(history.urls || []);
  const fingerprints = new Set(history.fingerprints || []);
  const recentTitles = [...(history.recentTitles || [])];

  for (const p of addedProposals) {
    for (const u of p.sourceUrls || []) urls.add(u);
    if (p.fingerprint) fingerprints.add(p.fingerprint);
    if (p.headline) recentTitles.unshift(p.headline);
    for (const ot of p.originalTitles || []) recentTitles.unshift(ot);
  }

  const next = {
    updatedAt: new Date().toISOString(),
    urls: [...urls].slice(-500),
    fingerprints: [...fingerprints].slice(-500),
    recentTitles: [...new Set(recentTitles)].slice(0, 120),
  };
  fs.writeFileSync(LOCAL_HISTORY_FILE, JSON.stringify(next, null, 2), "utf8");
}

function buildPublicMediaUrl(fileName) {
  const base = (process.env.MEDIA_BASE_URL || "").replace(/\/+$/, "");
  if (!base) return "";
  return `${base}/posts/${encodeURIComponent(fileName)}`;
}

async function main() {
  const startedAt = Date.now();
  const autoPublishEnabled = process.env.AUTO_PUBLISH_ENABLED === "true";
  const dryRun = process.env.DRY_RUN === "true";
  const deferNotify = process.env.DEFER_NOTIFY === "true";
  const pendingPayloads = [];

  console.log(`[Bavarois Actu] Demarrage veille (${new Date().toISOString()}) | autoPublish=${autoPublishEnabled} | dryRun=${dryRun}`);

  try {
    // 1. Collecte des flux RSS horodates
    const feedResult = await collectBayernNews();
    console.log(`[Feeds] ${feedResult.items.length} articles recents (< ${feedResult.freshnessHours}h). Warnings: ${feedResult.warnings.length}`);

    if (feedResult.warnings.length >= 4) {
      await sendErrorAlert("Veille RSS degradee", `Plusieurs flux ont echoue : ${feedResult.warnings.join(" | ")}`).catch(() => {});
    }

    // 2. Chargement historique anti-doublon (Google Sheet + cache local Git)
    const localHistory = loadLocalHistory();
    const remoteHistory = await fetchHistory();
    const mergedHistory = {
      urls: [...new Set([...localHistory.urls, ...remoteHistory.urls])],
      fingerprints: [...new Set([...localHistory.fingerprints, ...remoteHistory.fingerprints])],
      recentTitles: [...new Set([...remoteHistory.recentTitles, ...localHistory.recentTitles])],
    };

    // 3. Anti-doublon & regroupement multi-sources (recoupement)
    const clusters = filterAndClusterNews(feedResult.items, mergedHistory);
    console.log(`[Dedup] ${clusters.length} sujets candidats uniques apres anti-doublon.`);

    if (!clusters.length) {
      const durationSec = Math.round((Date.now() - startedAt) / 1000);
      await logRun({
        status: "OK_NO_NEWS",
        articlesScanned: feedResult.items.length,
        newCandidates: 0,
        proposalsCreated: 0,
        durationSec,
        errorMessage: feedResult.warnings.join(" | "),
      }).catch(() => {});
      console.log("[Done] Aucune nouvelle actualite pertinente. Fin silencieuse (0 tache Zapier).");
      return;
    }

    // 4. Fact-checking strict + redaction FR via Gemini 2.5 Flash (tier gratuit)
    const proposals = await analyzeClustersWithGemini(clusters, mergedHistory.recentTitles);
    console.log(`[Gemini] ${proposals.length} proposition(s) retenue(s).`);

    if (!proposals.length) {
      const durationSec = Math.round((Date.now() - startedAt) / 1000);
      await logRun({
        status: "OK_FILTERED",
        articlesScanned: feedResult.items.length,
        newCandidates: clusters.length,
        proposalsCreated: 0,
        durationSec,
        errorMessage: feedResult.warnings.join(" | "),
      }).catch(() => {});
      console.log("[Done] Sujets filtres comme non prioritaires. 0 proposition creee.");
      return;
    }

    // 5. Rendu 1080x1350 PNG (Instagram) + PDF vectoriel (editable dans Canva Gratuit)
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const enriched = proposals.map((p, i) => ({
      ...p,
      postId: `BA_${dateStamp}_${p.fingerprint.slice(0, 8)}_${i + 1}`,
    }));
    const rendered = await renderProposalsToMedia(enriched, MEDIA_OUTPUT_DIR);

    // 6. Envoi vers Google Sheets + Email de validation Gmail (Apps Script)
    const submitted = [];
    for (const item of rendered) {
      const imagePngUrl = buildPublicMediaUrl(item.pngFileName);
      const pdfCanvaUrl = buildPublicMediaUrl(item.pdfFileName);

      // Phase 2 guardrail: meme si AUTO_PUBLISH_ENABLED=true, les rumeurs / blessures non confirmees restent TOUJOURS en validation humaine
      const canAutoPublish =
        autoPublishEnabled &&
        !dryRun &&
        item.clubConfirmed === true &&
        EDITORIAL_CFG.publishing.autoPublishAllowedCategories.includes(item.category) &&
        !EDITORIAL_CFG.publishing.alwaysRequireHumanValidationCategories.includes(item.category);

      const payload = {
        postId: item.postId,
        dateVeille: new Date().toISOString(),
        category: item.category,
        reliability: item.reliability,
        reliabilityScore: item.reliabilityScore,
        clubConfirmed: item.clubConfirmed,
        headline: item.headline,
        subheadline: item.subheadline,
        captionFr: item.captionFr,
        sources: item.sourceUrls.join("\n"),
        sourceSummary: item.sourceSummary,
        sourcePublishedAt: item.sourcePublishedAt,
        suggestedTimeCet: item.suggestedTimeCet,
        imagePngUrl,
        pdfCanvaUrl,
        canvaTemplateUrl: EDITORIAL_CFG.publishing.canvaTemplatesFolderUrl,
        fingerprint: item.fingerprint,
        originalTitle: item.originalTitles[0] || item.headline,
        autoPublish: canAutoPublish,
      };

      if (!dryRun && isAppsScriptConfigured()) {
        if (deferNotify) {
          pendingPayloads.push(payload);
        } else {
          await submitProposal(payload);
        }
      } else {
        console.log(`[DRY_RUN / Local] Proposition prete : ${item.postId} | ${item.category} | ${item.headline} -> ${item.pngPath}`);
      }
      submitted.push(item);
    }

    if (!dryRun && deferNotify && pendingPayloads.length) {
      const pendingPath = path.resolve(ROOT, "tmp/pending_proposals.json");
      fs.mkdirSync(path.dirname(pendingPath), { recursive: true });
      fs.writeFileSync(pendingPath, JSON.stringify(pendingPayloads, null, 2), "utf8");
      console.log(`[Defer] ${pendingPayloads.length} proposition(s) en attente d'envoi Gmail apres deploiement Pages.`);
    }

    if (!dryRun) {
      saveLocalHistory(mergedHistory, submitted);
    }

    const durationSec = Math.round((Date.now() - startedAt) / 1000);
    await logRun({
      status: "OK",
      articlesScanned: feedResult.items.length,
      newCandidates: clusters.length,
      proposalsCreated: submitted.length,
      durationSec,
      errorMessage: feedResult.warnings.join(" | "),
    }).catch(() => {});

    console.log(`[Success] ${submitted.length} proposition(s) generee(s) et transmise(s) en validation en ${durationSec}s.`);
  } catch (err) {
    console.error("[FATAL]", err);
    await sendErrorAlert("Erreur fatale veille Bavarois Actu", err.stack || err.message).catch(() => {});
    process.exitCode = 1;
  }
}

main();
