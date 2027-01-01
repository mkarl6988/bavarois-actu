import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BG_DIR = path.resolve(__dirname, "../assets/backgrounds");
const UA = "BavaroisActuBot/1.0 (https://instagram.com/bavarois.actu; editorial-media)";

const ALLOWED_LICENSE_RE = /^(cc0|public domain|pd|cc[- ]by(\s|\-sa)?(\s[\d.]+)?)$/i;
const FORBIDDEN_LICENSE_RE = /(nc|nd|fair use|non-free|copyright|restricted|all rights reserved)/i;
const BAD_TITLE_RE = /(statue|signature|autograph|logo|crest|flag|map|diagram|coat of arms|jersey|shirt|kit|svg|icon|medal|soldier|general|military|army|war|wwii|19[0-9]{2}|18[0-9]{2}|painting|bust|grave|tomb)/i;
const FOOTBALL_CONTEXT_RE = /(football|soccer|fußball|fussball|bundesliga|bayern|champions league|striker|midfielder|defender|goalkeeper|winger|forward|manager|coach|trainer|spieler|premier league|la liga|serie a|ligue 1|national team|uefa|fifa|liverpool|arsenal|chelsea|madrid|barcelona|dortmund|leipzig)/i;

const VISION_MODELS = [
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3-flash-preview",
  "gemini-flash-latest",
].filter((m, idx, arr) => m && arr.indexOf(m) === idx);

const localCache = new Map();
const remoteCache = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ALLIANZ_ASSETS = {
  red_ext: {
    file: "allianz_red_ext.jpg",
    credit: "Allianz Arena • Lee Min-joon (CC0)",
    kind: "stadium",
    objectPosition: "center 26%",
  },
  interior: {
    file: "allianz_int_cc0.jpg",
    credit: "Allianz Arena • HerrAdams (CC BY-SA 4.0)",
    kind: "stadium",
    objectPosition: "center 34%",
  },
  twilight: {
    file: "allianz_night_2008.jpg",
    credit: "Allianz Arena • HerrAdams (CC BY-SA 4.0)",
    kind: "stadium",
    objectPosition: "center 36%",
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
  if (cat === "COMPOSITION" || cat === "RÉSULTAT" || cat === "BLESSURE" || cat === "MATCHDAY") {
    return loadLocalAsset("interior");
  }
  if (cat === "DÉCLARATION" || cat === "STATISTIQUES") {
    return loadLocalAsset("twilight");
  }
  return loadLocalAsset("red_ext");
}

async function fetchJsonPolite(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(10000),
      headers: { "User-Agent": UA },
    });
    if (res.ok) return res.json();
    if (res.status === 429 && attempt < retries) {
      await sleep(900 * (attempt + 1));
      continue;
    }
    return null;
  }
  return null;
}

async function fetchImageBuffer(url) {
  for (let attempt = 0; attempt <= 2; attempt++) {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      headers: { "User-Agent": UA },
    });
    if (res.ok) {
      const mime = (res.headers.get("content-type") || "image/jpeg").split(";")[0];
      if (!mime.startsWith("image/")) throw new Error(`Unexpected mime ${mime}`);
      return { mime, buf: Buffer.from(await res.arrayBuffer()) };
    }
    if (res.status === 429 && attempt < 2) {
      await sleep(1000 * (attempt + 1));
      continue;
    }
    throw new Error(`Image HTTP ${res.status}`);
  }
  throw new Error("Image download failed");
}

function buildHighResUrl(info) {
  // Evite tout agrandissement flou : pour un format 4:5 (1440x1800),
  // on telecharge en pleine definition jusqu'a 2600px, sinon vignette 2400px.
  if (info.url && (info.width || 0) <= 2600 && (info.size || 0) <= 4_500_000) {
    return info.url;
  }
  return info.thumburl || info.url;
}

function parseCandidateFromPage(page, sourceTag) {
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  const title = page.title || "";
  if (!/\.(jpe?g|png|webp)$/i.test(title) || BAD_TITLE_RE.test(title)) return null;

  const meta = info.extmetadata || {};
  const license = meta.LicenseShortName?.value || "";
  if (!isFreeLicense(license)) return null;

  const w = info.width || 0;
  const h = info.height || 0;
  // Exige une vraie haute definition (evite les vieux crops flous / vignettes)
  if (w < 1000 || h < 1100) return null;

  const metaText = `${title} ${meta.ImageDescription?.value || ""} ${meta.Categories?.value || ""} ${meta.DateTimeOriginal?.value || ""}`;
  if (/(18[0-9]{2}|19[0-8][0-9]|military|soldier|officer|general|wwii)/i.test(metaText)) return null;

  const aspect = w / Math.max(1, h);
  const isPortrait = aspect >= 0.55 && aspect <= 1.05;
  const yearMatch = metaText.match(/20(2[2-9])/);
  const recency = yearMatch ? Number(yearMatch[1]) : 0;
  const cropPenalty = /cropped|crop/i.test(title) ? -12 : 0;
  const heuristicScore =
    (isPortrait ? 35 : aspect <= 1.55 ? 12 : 0) +
    recency * 2 +
    Math.min(20, Math.floor(Math.min(w, h) / 140)) +
    (sourceTag === "wikipedia" ? 6 : 0) +
    cropPenalty;

  return {
    title,
    width: w,
    height: h,
    size: info.size || 0,
    license,
    artist: cleanArtist(meta.Artist?.value || "Wikimedia Commons"),
    metaText,
    highResUrl: buildHighResUrl(info),
    previewUrl: info.thumburl || info.url,
    heuristicScore,
    sourceTag,
  };
}

async function inspectCommonsFile(fileTitle) {
  const u =
    "https://commons.wikimedia.org/w/api.php?action=query&titles=" +
    encodeURIComponent(fileTitle) +
    "&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=2400&format=json";
  const d = await fetchJsonPolite(u);
  if (!d) return null;
  const page = Object.values(d.query?.pages || {})[0];
  return parseCandidateFromPage(page, "wikipedia");
}

async function fetchSmallPreviewUrls(titles) {
  if (!titles.length) return new Map();
  const u =
    "https://commons.wikimedia.org/w/api.php?action=query&titles=" +
    encodeURIComponent(titles.join("|")) +
    "&prop=imageinfo&iiprop=url&iiurlwidth=480&format=json";
  const d = await fetchJsonPolite(u);
  const map = new Map();
  for (const p of Object.values(d?.query?.pages || {})) {
    const url = p?.imageinfo?.[0]?.thumburl || p?.imageinfo?.[0]?.url;
    if (p?.title && url) map.set(p.title, url);
  }
  return map;
}

/**
 * Collecte les meilleurs candidats Wikimedia Commons pour un footballeur verifie :
 * 1) Categorie exacte Commons `Category:<Prenom_Nom>` (zero homonyme, pas de bridage search)
 * 2) Recherche textuelle stricte en complement si peu de resultats.
 */
async function searchCommonsFootballCandidates(personName, verifiedFootballerPage = false) {
  const normTarget = normalizeName(personName);
  const byTitle = new Map();

  // A. Categorie exacte Commons (ex. Category:Rio_Ngumoha, Category:Harry_Kane)
  const catTitle = `Category:${personName.trim().replace(/\s+/g, "_")}`;
  const uCat =
    "https://commons.wikimedia.org/w/api.php?action=query&generator=categorymembers&gcmtitle=" +
    encodeURIComponent(catTitle) +
    "&gcmtype=file&gcmlimit=20&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=2400&format=json";
  const dCat = await fetchJsonPolite(uCat);
  for (const page of Object.values(dCat?.query?.pages || {})) {
    const cand = parseCandidateFromPage(page, "commons-cat");
    if (!cand) continue;
    if (!verifiedFootballerPage && !FOOTBALL_CONTEXT_RE.test(cand.metaText)) continue;
    byTitle.set(cand.title, cand);
  }

  // B. Recherche textuelle stricte si la categorie avait moins de 4 photos
  if (byTitle.size < 4) {
    await sleep(300);
    const u =
      "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=" +
      encodeURIComponent(`"${personName}"`) +
      "&gsrnamespace=6&gsrlimit=15&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=2400&format=json";
    const d = await fetchJsonPolite(u);
    for (const page of Object.values(d?.query?.pages || {})) {
      const cand = parseCandidateFromPage(page, "commons");
      if (!cand) continue;
      const normTitle = normalizeName(cand.title);
      if (!normTitle.includes(normTarget)) continue;
      if (!verifiedFootballerPage && !FOOTBALL_CONTEXT_RE.test(cand.metaText)) continue;
      if (!byTitle.has(cand.title)) byTitle.set(cand.title, cand);
    }
  }

  return [...byTitle.values()];
}

/**
 * Directeur Artistique IA (Gemini Vision gratuit) :
 * evalue visuellement jusqu'a 5 candidats libres de droits pour choisir la photo
 * LA PLUS NETTE, PRO et SANS BRUIT ISO — ou rejeter tout si aucune n'est digne d'un grand media.
 */
async function pickBestPhotoWithVision(personName, candidates) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !candidates.length) return null;

  const top = candidates.slice(0, 5);
  const previewMap = await fetchSmallPreviewUrls(top.map((c) => c.title));

  const parts = [
    {
      text: `Tu es le directeur artistique photo d'un grand média foot professionnel (style L'Équipe / Canal+ / Media Bayern).
Nous préparons une affiche Instagram portrait (4:5) sur le footballeur/entraîneur : "${personName}".
Voici ${top.length} photo(s) libre(s) de droits candidate(s), numérotées de 0 à ${top.length - 1}.

Évalue chaque photo avec EXIGENCE sur :
1. NETTETÉ & QUALITÉ OPTIQUE : rejette impitoyablement le grain/bruit ISO élevé, le flou de mouvement, la basse définition zoomée ou la pixellisation.
2. ESTHÉTIQUE & CADRAGE PRO : privilégie un portrait ou une action de match nette, visage bien visible et lumineux, couleurs propres. Pénalise fortement les chasubles d'entraînement fluo (jaune/vert fluo) ou les photos sombres prises de très loin s'il existe un portrait plus net.
3. Si AUCUNE photo n'atteint au moins 7/10 en netteté et qualité visuelle pour un grand média sportif, réponds bestIndex = -1 (nous utiliserons alors une photo 4K de l'Allianz Arena à la place).

Choisis la meilleure photo (bestIndex), sa note de qualité sur 10 (qualityScore), et la position CSS object-position verticale optimale pour ne jamais couper le visage (ex. "center 12%", "center 18%", "center 25%").`,
    },
  ];

  const validIndices = [];
  for (let i = 0; i < top.length; i++) {
    const c = top[i];
    const thumbUrl = previewMap.get(c.title) || c.previewUrl;
    try {
      const { mime, buf } = await fetchImageBuffer(thumbUrl);
      parts.push({
        text: `Candidat #${i} (${c.width}x${c.height}px, fichier: ${c.title}) :`,
      });
      parts.push({
        inlineData: {
          mimeType: mime,
          data: buf.toString("base64"),
        },
      });
      validIndices.push(i);
      await sleep(180);
    } catch {
      // skip unreadable preview
    }
  }

  if (!validIndices.length) return null;

  const body = JSON.stringify({
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          bestIndex: { type: "INTEGER" },
          qualityScore: { type: "INTEGER" },
          objectPosition: { type: "STRING" },
          reason: { type: "STRING" },
        },
        required: ["bestIndex", "qualityScore", "objectPosition", "reason"],
      },
    },
  });

  for (const model of VISION_MODELS) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(30000),
        body,
      });
      if (!res.ok) continue;
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      console.log(
        `[PhotoQC • ${personName}] Vision(${model}) -> index=${parsed.bestIndex} score=${parsed.qualityScore}/10 pos="${parsed.objectPosition}" | ${parsed.reason}`
      );
      if (parsed.bestIndex < 0 || parsed.qualityScore < 7 || !validIndices.includes(parsed.bestIndex)) {
        return { rejected: true, reason: parsed.reason };
      }
      const pos = /^center\s+\d{1,2}%$/i.test(String(parsed.objectPosition || "").trim())
        ? String(parsed.objectPosition).trim()
        : "center 16%";
      return {
        rejected: false,
        candidate: top[parsed.bestIndex],
        objectPosition: pos,
        qualityScore: parsed.qualityScore,
      };
    } catch {
      // try next fallback model
    }
  }
  return null;
}

/**
 * Recherche la MEILLEURE vraie photo haute resolution libre de droits (CC0 / CC BY / CC BY-SA)
 * pour un joueur ou entraineur de football via Wikipedia + Wikimedia Commons + controle qualite Gemini Vision.
 */
export async function fetchLicensedPersonPhoto(personName) {
  const clean = String(personName || "").trim();
  if (!clean || clean.length < 3) return null;
  const cacheKey = clean.toLowerCase();
  if (remoteCache.has(cacheKey)) return remoteCache.get(cacheKey);

  const byTitle = new Map();
  let verifiedFootballerPage = false;

  // 1. Verifier Wikipedia (EN puis DE) pour confirmer le contexte football + recuperer pageimage
  for (const lang of ["en", "de"]) {
    try {
      const u =
        `https://${lang}.wikipedia.org/w/api.php?action=query&titles=` +
        encodeURIComponent(clean) +
        "&prop=pageimages|extracts&exintro=1&explaintext=1&exchars=340&piprop=original|name&redirects=1&format=json";
      const d = await fetchJsonPolite(u);
      const page = Object.values(d?.query?.pages || {})[0];
      if (!page || page.missing !== undefined) continue;

      const extract = page.extract || "";
      if (!FOOTBALL_CONTEXT_RE.test(extract)) continue;
      verifiedFootballerPage = true;

      if (page.pageimage && !BAD_TITLE_RE.test(page.pageimage)) {
        const meta = await inspectCommonsFile(`File:${page.pageimage}`);
        if (meta && !byTitle.has(meta.title)) {
          byTitle.set(meta.title, meta);
        }
      }
    } catch {
      // continue
    }
  }

  // 2. Collecter TOUS les candidats HD Wikimedia Commons (jamais s'arreter a la 1ere vignette Wikipedia !)
  if (verifiedFootballerPage) {
    try {
      await sleep(300);
      const commonsList = await searchCommonsFootballCandidates(clean, verifiedFootballerPage);
      for (const c of commonsList) {
        if (!byTitle.has(c.title)) {
          byTitle.set(c.title, c);
        }
      }
    } catch {
      // ignore
    }
  }

  const candidates = [...byTitle.values()].sort((a, b) => b.heuristicScore - a.heuristicScore);
  if (!candidates.length) {
    remoteCache.set(cacheKey, null);
    return null;
  }

  // 3. Controle qualite & choix visuel par Gemini Vision (rejette le flou/grain ISO !)
  let chosen = candidates[0];
  let objectPosition = "center 16%";

  const visionPick = await pickBestPhotoWithVision(clean, candidates);
  if (visionPick) {
    if (visionPick.rejected) {
      console.log(`[PhotoQC • ${clean}] Aucune photo libre assez nette -> bascule Allianz Arena 4K.`);
      remoteCache.set(cacheKey, null);
      return null;
    }
    chosen = visionPick.candidate;
    objectPosition = visionPick.objectPosition;
  }

  try {
    const { mime, buf } = await fetchImageBuffer(chosen.highResUrl);
    const result = {
      dataUri: `data:${mime};base64,${buf.toString("base64")}`,
      credit: `${chosen.artist} / Wikimedia (${chosen.license})`,
      kind: "player",
      objectPosition,
      subject: clean,
      width: chosen.width,
      height: chosen.height,
    };
    remoteCache.set(cacheKey, result);
    return result;
  } catch {
    remoteCache.set(cacheKey, null);
    return null;
  }
}

/**
 * Resout automatiquement la meilleure vraie photo HD libre de droits pour une proposition :
 * - Vraie photo HD et nette du joueur / entraineur (validee par Gemini Vision)
 * - Vraie photo 4K de l'Allianz Arena sinon (jamais de photo floue, bruitee ou protegee)
 */
export async function resolveProposalPhoto(proposal) {
  const cat = String(proposal.category || "").toUpperCase();
  const m = proposal.visualMeta || {};

  const stadiumOnlyCats = new Set(["MATCHDAY", "COMPOSITION", "RÉSULTAT"]);
  if (stadiumOnlyCats.has(cat)) {
    return getAllianzFallback(cat);
  }

  const candidateNames = [m.photoSubject, m.quoteAuthor, m.playerName]
    .map((s) => String(s || "").trim())
    .filter((s) => s.length >= 4 && !/^(fc bayern|bayern|point m[eé]dical|joueur|mercato|à suivre)/i.test(s));

  for (const name of candidateNames) {
    const personPhoto = await fetchLicensedPersonPhoto(name);
    if (personPhoto) return personPhoto;
  }

  return getAllianzFallback(cat);
}
