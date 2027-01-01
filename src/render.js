import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { buildPostHtml } from "./templates.js";
import { resolveProposalPhoto } from "./media-fetcher.js";

function findChromiumExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    // Linux (GitHub Actions ubuntu-latest ships google-chrome preinstalled!)
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    // Windows local testing
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    // macOS
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

/**
 * Rend un visuel 1080x1350 en double format :
 * 1) PNG haute qualite (pour Instagram via Zapier)
 * 2) PDF vectoriel 1080x1350 (importable dans Canva Gratuit avec textes et formes editables !)
 */
export async function renderProposalsToMedia(proposals, outputDir) {
  if (!proposals.length) return [];
  fs.mkdirSync(outputDir, { recursive: true });

  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });

  const results = [];
  try {
    const context = await browser.newContext({
      viewport: { width: 1080, height: 1350 },
      // Rendu Retina 4:5 haute definition (1440x1800 px natif Instagram Retina,
      // typographie & photos nettement plus piquees tout en restant < 4 Mo).
      deviceScaleFactor: 4 / 3,
    });

    for (const prop of proposals) {
      const safeId = (prop.postId || prop.fingerprint || `post_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, "");
      const pngPath = path.join(outputDir, `${safeId}.png`);
      const pdfPath = path.join(outputDir, `${safeId}_canva.pdf`);
      const resolvedPhoto = prop.resolvedPhoto || (await resolveProposalPhoto(prop));
      const html = buildPostHtml({ ...prop, resolvedPhoto });

      const page = await context.newPage();
      await page.setContent(html, { waitUntil: "networkidle", timeout: 20000 }).catch(() => {});
      await page.evaluate(() => document.fonts?.ready).catch(() => {});

      await page.screenshot({
        path: pngPath,
        type: "png",
        clip: { x: 0, y: 0, width: 1080, height: 1350 },
      });

      await page.pdf({
        path: pdfPath,
        width: "1080px",
        height: "1350px",
        printBackground: true,
        margin: { top: 0, right: 0, bottom: 0, left: 0 },
      });

      await page.close();
      results.push({
        ...prop,
        postId: safeId,
        pngPath,
        pdfPath,
        pngFileName: `${safeId}.png`,
        pdfFileName: `${safeId}_canva.pdf`,
      });
    }
  } finally {
    await browser.close();
  }

  return results;
}
