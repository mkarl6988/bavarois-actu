import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { submitProposal, sendErrorAlert, isAppsScriptConfigured } from "./apps-script-client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PENDING_FILE = path.resolve(ROOT, process.env.PENDING_PROPOSALS_FILE || "tmp/pending_proposals.json");

async function waitForPublicUrl(url, maxAttempts = 6) {
  if (!url || !url.startsWith("https://")) return true;
  for (let i = 1; i <= maxAttempts; i++) {
    try {
      const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(8000) });
      if (res.ok) return true;
    } catch {
      // retry
    }
    if (i < maxAttempts) {
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
  return false;
}

async function main() {
  if (!fs.existsSync(PENDING_FILE)) {
    console.log("[Notify] Aucun fichier pending_proposals.json — rien a envoyer.");
    return;
  }
  const payloads = JSON.parse(fs.readFileSync(PENDING_FILE, "utf8"));
  if (!Array.isArray(payloads) || !payloads.length) {
    console.log("[Notify] Liste vide — rien a envoyer.");
    return;
  }
  if (!isAppsScriptConfigured()) {
    console.log("[Notify] Apps Script non configure — ignore.");
    return;
  }

  let sent = 0;
  for (const payload of payloads) {
    if (payload.imagePngUrl) {
      const live = await waitForPublicUrl(payload.imagePngUrl);
      console.log(`[Notify] Image check (${live ? "200 OK" : "warn"}): ${payload.imagePngUrl}`);
    }
    await submitProposal(payload);
    sent++;
    console.log(`[Notify] Envoye dans Google Sheets + Gmail : ${payload.postId} (${payload.category})`);
  }
  console.log(`[Notify] Termine : ${sent} notification(s) Gmail envoyee(s) avec visuels deja en ligne.`);
}

main().catch(async (err) => {
  console.error("[Notify FATAL]", err);
  await sendErrorAlert("Erreur envoi validation Gmail", err.stack || err.message).catch(() => {});
  process.exitCode = 1;
});
