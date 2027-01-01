import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCreativeFeedHtml, buildStoryHtml, renderHtmlAsset } from "./creative-templates.js";
import { fetchHistory, submitProposal, logRun, sendErrorAlert, isAppsScriptConfigured } from "./apps-script-client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BANK_PATH = path.resolve(ROOT, "config/creative-bank.json");
const FIXTURES_PATH = path.resolve(ROOT, "config/fixtures.json");
const EDITORIAL_CFG = JSON.parse(fs.readFileSync(path.resolve(ROOT, "config/editorial.json"), "utf8"));
const LOCAL_HISTORY_FILE = path.resolve(ROOT, "data/history.json");
const OUTPUT_DIR = path.resolve(ROOT, "public/posts");

function todayParisYmd() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function loadLocalHistory() {
  try {
    if (fs.existsSync(LOCAL_HISTORY_FILE)) return JSON.parse(fs.readFileSync(LOCAL_HISTORY_FILE, "utf8"));
  } catch {
    // ignore
  }
  return { urls: [], fingerprints: [], recentTitles: [] };
}

function saveLocalIds(history, newIds) {
  fs.mkdirSync(path.dirname(LOCAL_HISTORY_FILE), { recursive: true });
  const fps = new Set([...(history.fingerprints || []), ...newIds]);
  fs.writeFileSync(
    LOCAL_HISTORY_FILE,
    JSON.stringify({ ...history, updatedAt: new Date().toISOString(), fingerprints: [...fps].slice(-500) }, null, 2),
    "utf8"
  );
}

function buildPublicUrl(fileName) {
  const base = (process.env.MEDIA_BASE_URL || "").replace(/\/+$/, "");
  return base ? `${base}/posts/${encodeURIComponent(fileName)}` : "";
}

function detectDayContext(todayYmd, fixtures) {
  const matchToday = fixtures.find((f) => f.date === todayYmd);
  if (matchToday) return { kind: "MATCHDAY", fixture: matchToday };
  const tomorrow = new Date(Date.parse(`${todayYmd}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
  const matchTomorrow = fixtures.find((f) => f.date === tomorrow);
  if (matchTomorrow) return { kind: "EVE_OF_MATCH", fixture: matchTomorrow };
  return { kind: "REGULAR", fixture: null };
}

async function main() {
  const startedAt = Date.now();
  const dryRun = process.env.DRY_RUN === "true";
  const deferNotify = process.env.DEFER_NOTIFY === "true";
  const targetDate = process.env.TARGET_DATE || todayParisYmd();
  const pendingPayloads = [];

  const bank = JSON.parse(fs.readFileSync(BANK_PATH, "utf8"));
  const fixturesData = JSON.parse(fs.readFileSync(FIXTURES_PATH, "utf8"));
  const dayCtx = detectDayContext(targetDate, fixturesData.fixtures || []);

  console.log(`[Bavarois Actu • Créatif] Date=${targetDate} | Contexte=${dayCtx.kind} | dryRun=${dryRun}`);

  try {
    const localHistory = loadLocalHistory();
    const remoteHistory = await fetchHistory();
    const seen = new Set([...(localHistory.fingerprints || []), ...(remoteHistory.fingerprints || [])]);

    const createdIds = [];

    // 1. Selectionner la publication Feed creative du jour (ou la prochaine non encore proposee hors jour de match)
    let feedItem =
      (bank.feedBank || []).find((f) => f.scheduledDate === targetDate && !seen.has(f.id)) ||
      (dayCtx.kind !== "MATCHDAY" ? (bank.feedBank || []).find((f) => !seen.has(f.id)) : null);

    if (feedItem) {
      const html = await buildCreativeFeedHtml(feedItem);
      const rendered = await renderHtmlAsset({
        html,
        width: 1080,
        height: 1350,
        baseName: `BA_CREA_${feedItem.id}`,
        outputDir: OUTPUT_DIR,
      });

      const payload = {
        postId: `BA_CREA_${feedItem.id}`,
        dateVeille: new Date().toISOString(),
        category: feedItem.series || feedItem.template,
        reliability: "VÉRIFIÉ (CRÉATIF)",
        reliabilityScore: 5,
        clubConfirmed: false,
        headline: feedItem.headline,
        subheadline: feedItem.correctAnswer ? `Réponse vérifiée : ${feedItem.correctAnswer}` : feedItem.badge,
        captionFr: feedItem.captionFr,
        sources: (feedItem.sourceUrls || []).join("\n"),
        sourceSummary: feedItem.sourceSummary,
        sourcePublishedAt: targetDate,
        suggestedTimeCet: feedItem.suggestedTimeCet || "18h00 CET",
        imagePngUrl: buildPublicUrl(rendered.pngFileName),
        pdfCanvaUrl: buildPublicUrl(rendered.pdfFileName),
        canvaTemplateUrl: EDITORIAL_CFG.publishing.canvaTemplatesFolderUrl,
        fingerprint: feedItem.id,
        originalTitle: feedItem.headline,
        autoPublish: false, // Toujours validation humaine Gmail
        formatType: "FEED",
      };

      if (!dryRun && isAppsScriptConfigured()) {
        if (deferNotify) {
          pendingPayloads.push(payload);
        } else {
          await submitProposal(payload);
        }
      } else {
        console.log(`[DRY_RUN] Feed créatif prêt : ${feedItem.series} — ${feedItem.headline} -> ${rendered.pngPath}`);
      }
      createdIds.push(feedItem.id);
    }

    // 2. Selectionner la Story interactive 1080x1920 du jour (toujours mode manuel 15s pour les stickers natifs Instagram)
    const storyItem =
      (bank.storyBank || []).find((s) => s.scheduledDate === targetDate && !seen.has(s.id)) ||
      (bank.storyBank || []).find((s) => !seen.has(s.id));

    if (storyItem) {
      const html = await buildStoryHtml(storyItem);
      const rendered = await renderHtmlAsset({
        html,
        width: 1080,
        height: 1920,
        baseName: `BA_STORY_${storyItem.id}`,
        outputDir: OUTPUT_DIR,
      });

      const payload = {
        postId: `BA_STORY_${storyItem.id}`,
        dateVeille: new Date().toISOString(),
        category: `STORY 9:16 • ${storyItem.badge}`,
        reliability: "STORY INTERACTIVE",
        reliabilityScore: 5,
        clubConfirmed: false,
        headline: storyItem.headline,
        subheadline: storyItem.manualStickerGuide,
        captionFr: `STORY À POSTER MANUELLEMENT (15s dans l'app Instagram)\n\n${storyItem.manualStickerGuide}\n\nNote : l'API Instagram interdit l'ajout automatique de stickers interactifs (Sondage/Quiz/Compte à rebours). Télécharge le visuel 1080x1920 ci-dessus puis pose le sticker natif dans la zone dédiée.`,
        sources: storyItem.sourceSummary || "",
        sourceSummary: storyItem.sourceSummary || "",
        sourcePublishedAt: targetDate,
        suggestedTimeCet: "13h00 CET",
        imagePngUrl: buildPublicUrl(rendered.pngFileName),
        pdfCanvaUrl: buildPublicUrl(rendered.pdfFileName),
        canvaTemplateUrl: EDITORIAL_CFG.publishing.canvaTemplatesFolderUrl,
        fingerprint: storyItem.id,
        originalTitle: storyItem.headline,
        autoPublish: false,
        formatType: "STORY_MANUAL",
      };

      if (!dryRun && isAppsScriptConfigured()) {
        if (deferNotify) {
          pendingPayloads.push(payload);
        } else {
          await submitProposal(payload);
        }
      } else {
        console.log(`[DRY_RUN] Story 9:16 prête : ${storyItem.badge} — ${storyItem.headline} -> ${rendered.pngPath}`);
      }
      createdIds.push(storyItem.id);
    }

    if (!dryRun && deferNotify && pendingPayloads.length) {
      const pendingPath = path.resolve(ROOT, "tmp/pending_proposals.json");
      fs.mkdirSync(path.dirname(pendingPath), { recursive: true });
      fs.writeFileSync(pendingPath, JSON.stringify(pendingPayloads, null, 2), "utf8");
      console.log(`[Defer] ${pendingPayloads.length} contenu(s) creatif(s) en attente d'envoi Gmail apres deploiement Pages.`);
    }

    if (!dryRun && createdIds.length) {
      saveLocalIds(localHistory, createdIds);
    }

    const durationSec = Math.round((Date.now() - startedAt) / 1000);
    await logRun({
      status: "OK_CREATIVE",
      articlesScanned: 0,
      newCandidates: createdIds.length,
      proposalsCreated: createdIds.length,
      durationSec,
      errorMessage: `Contexte=${dayCtx.kind}`,
    }).catch(() => {});

    console.log(`[Done] ${createdIds.length} contenu(s) créatif(s) préparé(s) en ${durationSec}s.`);
  } catch (err) {
    console.error("[FATAL CREATIVE]", err);
    await sendErrorAlert("Erreur module créatif Bavarois Actu", err.stack || err.message).catch(() => {});
    process.exitCode = 1;
  }
}

main();
