import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BG_DIR = path.resolve(__dirname, "../assets/backgrounds");
const UA = "BavaroisActuBot/1.0 (https://instagram.com/bavarois.actu; editorial-media)";

const ALLOWED_LICENSE_RE = /^(cc0|public domain|pd|cc[- ]by(\s|\-sa)?(\s[\d.]+)?)$/i;
const FORBIDDEN_LICENSE_RE = /(nc|nd|fair use|non-free|copyright|restricted|all rights reserved)/i;
const BAD_TITLE_RE = /(statue|signature|autograph|logo|crest|flag|map|diagram|coat of arms|jersey|shirt|kit|svg|icon|medal)/i;

const localCache = new Map();
const remoteCache = new Map();

const ALLIANZ_ASSETS = {
  red_ext: {
    file: "allianz_red_ext.jpg",
    credit: "Allianz Arena • Lee Min-joon (CC0)",
    kind: "stadium",
    objectPosition: "center 28%",
  },
  interior: {
    file: "allianz_int_cc0.jpg",
    credit: "Allianz Arena • abaicus (CC0)",
    kind: "stadium",
    objectPosition: "center 45%",
  },
  twilight: {
    file: "allianz_night_2008.jpg",
    credit: "Allianz Arena • Michael (CC BY-SA 4.0)",
    kind: "stadium",
    objectPosition: "center 35%",
  },
};

function isFreeLicense(licenseStr = "") {
  const clean = String(licenseStr).trim();
  if (!clean || FORBIDDEN_LICENSE_RE.test(clean)) return false;
  return ALLOWED_LICENSE_RE.test(clean) || /^cc[- ]by/i.test(clean) || /cc0|public domain/i.test(clean);
}

function cleanArtist(raw = "") {
  return String(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\(talk\)/gi, "")
    .trim()
    .slice(0, 32);
}

function loadLocalAsset(key) {
  const asset = ALLIANZ_ASSETS[key] || ALLIANZ_ASSETS.red_ext;
  if (localCache.has(asset.file)) return localCache.get(asset.file);
  const fullPath = path.join(BG_DIR, asset.file);
  if (!fs.existsSync(fullPath)) return null;
  const dataUri = `data:image/jpeg;base64,${fs.readFileSync(fullPath).toString("base64")}`;
  const res = {
    dataUri,
    credit: asset.credit,
    kind: asset.kind,
    objectPosition: asset.objectPosition,
  };
  localCache.set(asset.file, res);
  return res;
}

export function getAllianzFallback(category = "") {
  const cat = String(category).toUpperCase();
  if (cat === "COMPOSITION" || cat === "RÉSULTAT" || cat === "BLESSURE") {
    return loadLocalAsset("interior");
  }
  if (cat === "DÉCLARATION" || cat === "STATISTIQUES") {
    return loadLocalAsset("twilight");
  }
  return loadLocalAsset("red_ext");
}

async function fetchImageAsDataUri(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    headers: { "User-Agent": UA },
  });
  if (!res.ok) throw new Error(`Image HTTP ${res.status}`);
  const mime = (res.headers.get("content-type") || "image/jpeg").split(";")[0];
  if (!mime.startsWith("image/")) throw new Error(`Unexpected mime ${mime}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return `data:${mime};base64,${buf.toString("base64")}`;
}

async function inspectCommonsFile(fileTitle) {
  const u =
    "https://commons.wikimedia.org/w/api.php?action=query&titles=" +
    encodeURIComponent(fileTitle) +
    "&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1280&format=json";
  const r = await fetch(u, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": UA } });
  if (!r.ok) return null;
  const d = await r.json();
  const page = Object.values(d.query?.pages || {})[0];
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata || {};
  const license = meta.LicenseShortName?.value || "";
  if (!isFreeLicense(license)) return null;
  const artist = cleanArtist(meta.Artist?.value || "Wikimedia Commons");
  return {
    title: page.title || fileTitle,
    width: info.width || 0,
    height: info.height || 0,
    license,
    artist,
    url: info.thumburl || info.url,
  };
}

async function searchCommonsPortrait(personName) {
  const u =
    "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=" +
    encodeURIComponent(personName) +
    "&gsrnamespace=6&gsrlimit=10&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1280&format=json";
  const r = await fetch(u, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": UA } });
  if (!r.ok) return null;
  const d = await r.json();
  const candidates = [];

  for (const page of Object.values(d.query?.pages || {})) {
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const title = page.title || "";
    if (!/\.(jpe?g|png|webp)$/i.test(title) || BAD_TITLE_RE.test(title)) continue;
    const meta = info.extmetadata || {};
    const license = meta.LicenseShortName?.value || "";
    if (!isFreeLicense(license)) continue;
    if ((info.width || 0) < 800 || (info.height || 0) < 800) continue;

    // Prefer portrait / recent photos
    const isPortrait = info.height >= info.width ? 25 : 0;
    const yearMatch = title.match(/20(2[2-9])/);
    const recency = yearMatch ? Number(yearMatch[1]) : 0;
    candidates.push({
      score: isPortrait + recency + Math.min(20, Math.floor((info.width || 0) / 250)),
      title,
      width: info.width,
      height: info.height,
      license,
      artist: cleanArtist(meta.Artist?.value || "Wikimedia Commons"),
      url: info.thumburl || info.url,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || null;
}

/**
 * Recherche une vraie photo haute resolution sous licence libre (CC0 / CC BY / CC BY-SA)
 * pour un joueur ou entraineur via Wikipedia + Wikimedia Commons.
 */
export async function fetchLicensedPersonPhoto(personName) {
  const clean = String(personName || "").trim();
  if (!clean || clean.length < 3) return null;
  const cacheKey = clean.toLowerCase();
  if (remoteCache.has(cacheKey)) return remoteCache.get(cacheKey);

  let chosen = null;

  // 1. Chercher la photo principale Wikipedia (EN puis DE)
  for (const lang of ["en", "de"]) {
    try {
      const u =
        `https://${lang}.wikipedia.org/w/api.php?action=query&titles=` +
        encodeURIComponent(clean) +
        "&prop=pageimages&piprop=original|name&redirects=1&format=json";
      const r = await fetch(u, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": UA } });
      if (!r.ok) continue;
      const d = await r.json();
      const page = Object.values(d.query?.pages || {})[0];
      if (page?.pageimage && !BAD_TITLE_RE.test(page.pageimage)) {
        const meta = await inspectCommonsFile(`File:${page.pageimage}`);
        if (meta && meta.width >= 800 && meta.height >= 800) {
          chosen = meta;
          break;
        }
      }
    } catch {
      // continue to fallback
    }
  }

  // 2. Fallback haute definition sur Wikimedia Commons si pageimage absent ou trop petit
  if (!chosen) {
    try {
      chosen = await searchCommonsPortrait(clean);
    } catch {
      chosen = null;
    }
  }

  if (!chosen || !chosen.url) {
    remoteCache.set(cacheKey, null);
    return null;
  }

  try {
    const dataUri = await fetchImageAsDataUri(chosen.url);
    const result = {
      dataUri,
      credit: `${chosen.artist} / Wikimedia (${chosen.license})`,
      kind: "player",
      objectPosition: "center 18%",
      subject: clean,
    };
    remoteCache.set(cacheKey, result);
    return result;
  } catch {
    remoteCache.set(cacheKey, null);
    return null;
  }
}

/**
 * Resout automatiquement la meilleure vraie photo libre de droits pour une proposition :
 * - Vraie photo du joueur / entraineur si l'actu porte sur une personne precise
 * - Vraie photo de l'Allianz Arena sinon (ou si le joueur n'a pas encore de photo libre HD)
 */
export async function resolveProposalPhoto(proposal) {
  const cat = String(proposal.category || "").toUpperCase();
  const m = proposal.visualMeta || {};

  // Sur MATCHDAY, COMPOSITION, RESULTAT : on privilegie toujours la vraie Allianz Arena
  const stadiumOnlyCats = new Set(["MATCHDAY", "COMPOSITION", "RÉSULTAT"]);
  if (stadiumOnlyCats.has(cat)) {
    return getAllianzFallback(cat);
  }

  const candidateNames = [
    m.photoSubject,
    m.quoteAuthor,
    m.playerName,
  ]
    .map((s) => String(s || "").trim())
    .filter((s) => s.length >= 4 && !/^(fc bayern|bayern|point m[eé]dical|joueur|mercato|à suivre)/i.test(s));

  for (const name of candidateNames) {
    const personPhoto = await fetchLicensedPersonPhoto(name);
    if (personPhoto) return personPhoto;
  }

  return getAllianzFallback(cat);
}
