import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BG_DIR = path.resolve(__dirname, "../assets/backgrounds");
const UA = "BavaroisActuBot/1.0 (https://instagram.com/bavarois.actu; editorial-media)";

const ALLOWED_LICENSE_RE = /^(cc0|public domain|pd|cc[- ]by(\s|\-sa)?(\s[\d.]+)?)$/i;
const FORBIDDEN_LICENSE_RE = /(nc|nd|fair use|non-free|copyright|restricted|all rights reserved)/i;
const BAD_TITLE_RE = /(statue|signature|autograph|logo|crest|flag|map|diagram|coat of arms|jersey|shirt|kit|svg|icon|medal|soldier|general|military|army|war|wwii|19[0-9]{2}|18[0-9]{2}|painting|bust|grave|tomb)/i;
const FOOTBALL_CONTEXT_RE = /(football|soccer|fußball|fussball|bundesliga|bayern|champions league|striker|midfielder|defender|goalkeeper|winger|forward|manager|coach|trainer|spieler|premier league|la liga|serie a|ligue 1|national team|uefa|fifa)/i;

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

function normalizeName(s = "") {
  return String(s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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
  const desc = `${page.title || ""} ${meta.ImageDescription?.value || ""} ${meta.Categories?.value || ""}`;
  if (BAD_TITLE_RE.test(page.title || "")) return null;
  const artist = cleanArtist(meta.Artist?.value || "Wikimedia Commons");
  return {
    title: page.title || fileTitle,
    width: info.width || 0,
    height: info.height || 0,
    license,
    artist,
    desc,
    url: info.thumburl || info.url,
  };
}

/**
 * Recherche strictement filtree sur Wikimedia Commons :
 * exige le nom EXACT dans le titre/fichier + contexte football/recent (jamais d'homonyme historique).
 */
async function searchCommonsFootballPortrait(personName) {
  const normTarget = normalizeName(personName);
  const query = `"${personName}"`;
  const u =
    "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=" +
    encodeURIComponent(query) +
    "&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1280&format=json";
  const r = await fetch(u, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": UA } });
  if (!r.ok) return null;
  const d = await r.json();
  const candidates = [];

  for (const page of Object.values(d.query?.pages || {})) {
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const title = page.title || "";
    if (!/\.(jpe?g|png|webp)$/i.test(title) || BAD_TITLE_RE.test(title)) continue;

    // Le titre du fichier doit contenir exactement "prenom nom" dans le bon ordre (anti-homonyme)
    const normTitle = normalizeName(title);
    if (!normTitle.includes(normTarget)) continue;

    const meta = info.extmetadata || {};
    const license = meta.LicenseShortName?.value || "";
    if (!isFreeLicense(license)) continue;
    if ((info.width || 0) < 800 || (info.height || 0) < 800) continue;

    // Verification stricte de contexte football / categorie Wikimedia
    const metaText = `${title} ${meta.ImageDescription?.value || ""} ${meta.Categories?.value || ""} ${meta.DateTimeOriginal?.value || ""}`;
    if (/(18[0-9]{2}|19[0-8][0-9]|military|soldier|officer|general|wwii)/i.test(metaText)) continue;
    if (!FOOTBALL_CONTEXT_RE.test(metaText)) continue;

    const isPortrait = info.height >= info.width ? 25 : 0;
    const yearMatch = metaText.match(/20(2[2-9])/);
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
 * pour un joueur ou entraineur de football via Wikipedia + Wikimedia Commons.
 * Verifie systematiquement que la personne est bien un footballeur/entraineur (anti-homonyme).
 */
export async function fetchLicensedPersonPhoto(personName) {
  const clean = String(personName || "").trim();
  if (!clean || clean.length < 3) return null;
  const cacheKey = clean.toLowerCase();
  if (remoteCache.has(cacheKey)) return remoteCache.get(cacheKey);

  let chosen = null;
  let verifiedFootballerPage = false;

  // 1. Verifier la page Wikipedia (EN puis DE) + confirmer contexte football dans le resume
  for (const lang of ["en", "de"]) {
    try {
      const u =
        `https://${lang}.wikipedia.org/w/api.php?action=query&titles=` +
        encodeURIComponent(clean) +
        "&prop=pageimages|extracts&exintro=1&explaintext=1&exchars=320&piprop=original|name&redirects=1&format=json";
      const r = await fetch(u, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": UA } });
      if (!r.ok) continue;
      const d = await r.json();
      const page = Object.values(d.query?.pages || {})[0];
      if (!page || page.missing !== undefined) continue;

      const extract = page.extract || "";
      if (!FOOTBALL_CONTEXT_RE.test(extract)) continue;
      verifiedFootballerPage = true;

      if (page.pageimage && !BAD_TITLE_RE.test(page.pageimage)) {
        const meta = await inspectCommonsFile(`File:${page.pageimage}`);
        if (meta && meta.width >= 800 && meta.height >= 800) {
          chosen = meta;
          break;
        }
      }
    } catch {
      // continue
    }
  }

  // 2. Fallback strict sur Wikimedia Commons (uniquement si nom exact + contexte football)
  if (!chosen && verifiedFootballerPage) {
    try {
      chosen = await searchCommonsFootballPortrait(clean);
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
 * - Vraie photo du joueur / entraineur si l'actu porte sur un footballeur identifie et verifie
 * - Vraie photo de l'Allianz Arena sinon (jamais d'homonyme ni de photo protegee)
 */
export async function resolveProposalPhoto(proposal) {
  const cat = String(proposal.category || "").toUpperCase();
  const m = proposal.visualMeta || {};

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
