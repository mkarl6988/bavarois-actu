import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { fetchLicensedPersonPhoto, getAllianzFallback } from "./media-fetcher.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LUCIDE_DIR = path.resolve(__dirname, "../node_modules/lucide-static/icons");

function esc(str = "") {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function hl(text = "", target = "") {
  const safe = esc(text);
  if (!target || !target.trim()) return safe;
  const re = new RegExp(`(${esc(target.trim()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i");
  return safe.replace(re, `<span class="hl">$1</span>`);
}

function ico(name, { size = 20, color = "currentColor", sw = 2.3 } = {}) {
  const p = path.join(LUCIDE_DIR, `${name}.svg`);
  if (!fs.existsSync(p)) return "";
  return fs
    .readFileSync(p, "utf8")
    .replace(/width="24"/, `width="${size}"`)
    .replace(/height="24"/, `height="${size}"`)
    .replace(/stroke="currentColor"/, `stroke="${color}"`)
    .replace(/stroke-width="2"/, `stroke-width="${sw}"`)
    .replace(/<svg/, `<svg style="display:inline-block;vertical-align:-0.18em;flex-shrink:0;"`);
}

const FONTS = `
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Montserrat:wght@700;800;900&family=Oswald:wght@600;700&display=swap" rel="stylesheet" />
`;

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #09090C; color: #fff; font-family: 'DM Sans', Arial, sans-serif; overflow: hidden; -webkit-font-smoothing: antialiased; }
  .top-accent { position: absolute; top: 0; left: 0; right: 0; height: 8px; background: #DC052D; z-index: 10; }
  .masthead { position: relative; z-index: 5; display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand-slash { width: 6px; height: 34px; background: #DC052D; }
  .brand-name { font-family: 'Montserrat', sans-serif; font-weight: 900; font-size: 24px; letter-spacing: 2.5px; line-height: 1; }
  .brand-meta { font-size: 12px; font-weight: 700; letter-spacing: 2.6px; color: rgba(255,255,255,0.68); text-transform: uppercase; margin-top: 4px; }
  .series-tag { font-family: 'Oswald', sans-serif; font-size: 18px; letter-spacing: 2px; color: #fff; background: rgba(10,10,14,0.8); border: 1px solid rgba(255,255,255,0.28); padding: 7px 14px; text-transform: uppercase; }
  .flag { display: inline-flex; align-items: center; gap: 9px; padding: 10px 18px; font-family: 'Montserrat', sans-serif; font-weight: 900; font-size: 17px; letter-spacing: 1.6px; text-transform: uppercase; }
  .flag-red { background: #DC052D; color: #fff; }
  .flag-white { background: #fff; color: #09090C; }
  .hl { color: #FF2E4D; }
  .footer { position: relative; z-index: 5; display: flex; align-items: center; justify-content: space-between; padding-top: 18px; border-top: 1px solid rgba(255,255,255,0.18); }
  .footer-handle { font-family: 'Montserrat', sans-serif; font-weight: 900; font-size: 22px; letter-spacing: 1px; }
  .footer-right { text-align: right; font-size: 14px; color: rgba(255,255,255,0.68); line-height: 1.3; }
  .footer-right strong { color: #fff; }
`;

async function resolvePersonOrStadium(name, fallbackCat = "MATCHDAY") {
  if (name && name.trim()) {
    const p = await fetchLicensedPersonPhoto(name);
    if (p) return p;
  }
  return getAllianzFallback(fallbackCat);
}

export async function buildCreativeFeedHtml(item) {
  if (item.template === "DUEL") {
    const [pL, pR] = await Promise.all([
      resolvePersonOrStadium(item.playerLeft.name),
      resolvePersonOrStadium(item.playerRight.name),
    ]);
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/>${FONTS}<style>
      @page { size: 1080px 1350px; margin: 0; }
      ${BASE_CSS}
      .poster { position: relative; width: 1080px; height: 1350px; display: flex; flex-direction: column; justify-content: space-between; padding: 50px 58px 44px; }
      .split-bg { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr 1fr; z-index: 0; }
      .split-half { position: relative; overflow: hidden; }
      .split-half img { width: 100%; height: 100%; object-fit: cover; object-position: center 16%; filter: contrast(1.06); }
      .split-divider { position: absolute; top: 0; bottom: 0; left: 50%; width: 5px; background: #DC052D; transform: translateX(-50%); z-index: 2; }
      .scrim { position: absolute; inset: 0; z-index: 3; background: linear-gradient(180deg, rgba(9,9,12,0.72) 0%, rgba(9,9,12,0.08) 18%, rgba(9,9,12,0.14) 44%, rgba(9,9,12,0.88) 65%, rgba(9,9,12,0.98) 100%); }
      .vs-badge { position: absolute; left: 50%; top: 44%; transform: translate(-50%, -50%); z-index: 4; width: 88px; height: 88px; background: #DC052D; border: 4px solid #fff; display: flex; align-items: center; justify-content: center; font-family: 'Oswald', sans-serif; font-weight: 700; font-size: 38px; letter-spacing: 2px; }
      .body { position: relative; z-index: 5; margin-top: auto; padding-bottom: 24px; display: flex; flex-direction: column; gap: 20px; }
      .duel-names { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; }
      .p-col { display: flex; flex-direction: column; gap: 6px; }
      .p-col.right { text-align: right; }
      .p-first { font-family: 'Oswald', sans-serif; font-size: 24px; letter-spacing: 2.5px; color: #FF4D6A; text-transform: uppercase; }
      .p-last { font-family: 'Montserrat', sans-serif; font-weight: 900; font-size: 56px; line-height: 0.96; text-transform: uppercase; letter-spacing: -0.02em; }
      .p-stat { font-size: 20px; color: rgba(255,255,255,0.82); margin-top: 6px; }
      .p-stat strong { color: #fff; font-weight: 700; }
      .question-bar { background: rgba(16,16,22,0.94); border-left: 6px solid #DC052D; padding: 22px 26px; display: flex; align-items: center; justify-content: space-between; gap: 20px; }
      .q-text { font-family: 'Montserrat', sans-serif; font-weight: 800; font-size: 28px; line-height: 1.22; }
      .q-cta { font-family: 'Oswald', sans-serif; font-size: 20px; letter-spacing: 1.5px; background: #fff; color: #09090C; padding: 10px 18px; white-space: nowrap; text-transform: uppercase; font-weight: 700; }
    </style></head><body><div class="poster">
      <div class="top-accent"></div>
      <div class="split-bg"><div class="split-half"><img src="${pL.dataUri}"/></div><div class="split-half"><img src="${pR.dataUri}"/></div></div>
      <div class="split-divider"></div><div class="scrim"></div><div class="vs-badge">VS</div>
      <header class="masthead">
        <div class="brand"><div class="brand-slash"></div><div><div class="brand-name">BAVAROIS ACTU</div><div class="brand-meta">FC Bayern Munich</div></div></div>
        <div class="series-tag">${ico("swords", { size: 17, color: "#DC052D" })} ${esc(item.series)}</div>
      </header>
      <main class="body">
        <div><span class="flag flag-red">${ico("bar-chart-3", { size: 18 })} ${esc(item.badge)}</span></div>
        <div class="duel-names">
          <div class="p-col"><div class="p-first">${esc(item.playerLeft.first)}</div><div class="p-last">${esc(item.playerLeft.last)}</div><div class="p-stat">${item.playerLeft.statHtml}</div></div>
          <div class="p-col right"><div class="p-first">${esc(item.playerRight.first)}</div><div class="p-last">${esc(item.playerRight.last)}</div><div class="p-stat">${item.playerRight.statHtml}</div></div>
        </div>
        <div class="question-bar"><div class="q-text">${esc(item.question)}</div><div class="q-cta">${esc(item.cta || "Vote en comm'")}</div></div>
      </main>
      <footer class="footer">
        <div class="footer-handle">@bavarois.actu</div>
        <div class="footer-right"><div>Stats : <strong>${esc(item.sourceSummary)}</strong></div><div>Photos : Wikimedia Commons (CC BY-SA)</div></div>
      </footer>
    </div></body></html>`;
  }

  if (item.template === "INTRUS") {
    const cards = await Promise.all(
      item.players.slice(0, 4).map(async (p) => ({ ...p, photo: await resolvePersonOrStadium(p.name) }))
    );
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/>${FONTS}<style>
      @page { size: 1080px 1350px; margin: 0; }
      ${BASE_CSS}
      .poster { position: relative; width: 1080px; height: 1350px; display: flex; flex-direction: column; justify-content: space-between; padding: 48px 56px 42px; background: #09090C; }
      .head-block { position: relative; z-index: 5; display: flex; flex-direction: column; gap: 12px; margin-top: 22px; }
      .title { font-family: 'Montserrat', sans-serif; font-weight: 900; font-size: 50px; line-height: 1.04; text-transform: uppercase; letter-spacing: -0.02em; }
      .sub { font-size: 22px; color: rgba(255,255,255,0.8); }
      .grid { position: relative; z-index: 5; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 392px 392px; gap: 16px; height: 800px; margin: 22px 0 18px; }
      .card { position: relative; overflow: hidden; min-height: 0; border: 1px solid rgba(255,255,255,0.2); background: #14141B; }
      .card img { width: 100%; height: 100%; object-fit: cover; object-position: center 15%; }
      .card-scrim { position: absolute; inset: 0; background: linear-gradient(180deg, transparent 48%, rgba(9,9,12,0.92) 100%); }
      .card-num { position: absolute; top: 14px; left: 14px; background: #DC052D; font-family: 'Oswald', sans-serif; font-weight: 700; font-size: 22px; padding: 4px 12px; }
      .card-name { position: absolute; bottom: 16px; left: 18px; right: 18px; font-family: 'Montserrat', sans-serif; font-weight: 900; font-size: 28px; text-transform: uppercase; }
    </style></head><body><div class="poster">
      <div class="top-accent"></div>
      <header class="masthead">
        <div class="brand"><div class="brand-slash"></div><div><div class="brand-name">BAVAROIS ACTU</div><div class="brand-meta">FC Bayern Munich</div></div></div>
        <div class="series-tag">${ico("search", { size: 17, color: "#DC052D" })} ${esc(item.series)}</div>
      </header>
      <div class="head-block">
        <div><span class="flag flag-red">${ico("puzzle", { size: 18 })} ${esc(item.badge)}</span></div>
        <h1 class="title">${hl(item.headline, item.highlightWord)}</h1>
        <p class="sub">${esc(item.subheadline)}</p>
      </div>
      <div class="grid">
        ${cards.map((c) => `<div class="card"><img src="${c.photo.dataUri}"/><div class="card-scrim"></div><div class="card-num">${esc(c.num)}</div><div class="card-name">${esc(c.name)}</div></div>`).join("")}
      </div>
      <footer class="footer">
        <div class="footer-handle">@bavarois.actu</div>
        <div class="footer-right"><div>Indice : <strong>${esc(item.hint || "Histoire FC Bayern")}</strong></div><div>Photos : Wikimedia Commons (CC BY-SA)</div></div>
      </footer>
    </div></body></html>`;
  }

  if (item.template === "BUDGET") {
    const allianz = getAllianzFallback("MATCHDAY");
    const rows = await Promise.all(
      item.rows.map(async (r) => ({
        ...r,
        items: await Promise.all(r.items.map(async (it) => ({ ...it, photo: await resolvePersonOrStadium(it.name) }))),
      }))
    );
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/>${FONTS}<style>
      @page { size: 1080px 1350px; margin: 0; }
      ${BASE_CSS}
      .poster { position: relative; width: 1080px; height: 1350px; display: flex; flex-direction: column; justify-content: space-between; padding: 46px 54px 40px; }
      .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: 0; }
      .scrim { position: absolute; inset: 0; z-index: 1; background: rgba(9,9,12,0.88); }
      .top-head { position: relative; z-index: 5; display: flex; align-items: flex-end; justify-content: space-between; margin-top: 18px; padding-bottom: 16px; border-bottom: 2px solid #DC052D; }
      .title { font-family: 'Montserrat', sans-serif; font-weight: 900; font-size: 44px; line-height: 1.04; text-transform: uppercase; letter-spacing: -0.02em; max-width: 660px; }
      .budget-pill { background: #DC052D; padding: 12px 22px; font-family: 'Oswald', sans-serif; font-weight: 700; font-size: 36px; white-space: nowrap; }
      .rows { position: relative; z-index: 5; display: flex; flex-direction: column; gap: 18px; flex: 1; justify-content: center; margin: 18px 0; }
      .r-label { font-family: 'Oswald', sans-serif; font-size: 19px; letter-spacing: 2.2px; color: #FF4D6A; margin-bottom: 8px; }
      .r-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
      .p-card { position: relative; height: 215px; overflow: hidden; border: 1px solid rgba(255,255,255,0.2); background: #14141B; }
      .p-card img { width: 100%; height: 100%; object-fit: cover; object-position: center 16%; }
      .p-scrim { position: absolute; inset: 0; background: linear-gradient(180deg, transparent 40%, rgba(9,9,12,0.94) 100%); }
      .p-price { position: absolute; top: 10px; right: 10px; background: #fff; color: #09090C; font-family: 'Oswald', sans-serif; font-weight: 700; font-size: 22px; padding: 2px 10px; }
      .p-name { position: absolute; bottom: 12px; left: 14px; right: 14px; font-family: 'Montserrat', sans-serif; font-weight: 900; font-size: 22px; text-transform: uppercase; }
    </style></head><body><div class="poster">
      <div class="top-accent"></div><img class="bg" src="${allianz.dataUri}"/><div class="scrim"></div>
      <header class="masthead">
        <div class="brand"><div class="brand-slash"></div><div><div class="brand-name">BAVAROIS ACTU</div><div class="brand-meta">FC Bayern Munich</div></div></div>
        <div class="series-tag">${ico("wallet", { size: 17, color: "#DC052D" })} ${esc(item.series)}</div>
      </header>
      <div class="top-head">
        <h1 class="title">${esc(item.headline)}</h1>
        <div class="budget-pill">${esc(item.badge)}</div>
      </div>
      <div class="rows">
        ${rows.map((r) => `<div><div class="r-label">1 JOUEUR AU CHOIX • ${esc(r.role)}</div><div class="r-grid">${r.items.map((it) => `<div class="p-card"><img src="${it.photo.dataUri}"/><div class="p-scrim"></div><div class="p-price">${esc(it.price)}</div><div class="p-name">${esc(it.display || it.name)}</div></div>`).join("")}</div></div>`).join("")}
      </div>
      <footer class="footer">
        <div class="footer-handle">@bavarois.actu</div>
        <div class="footer-right"><div>Donne ton trio + le total en commentaire !</div><div>Photos : Wikimedia Commons (CC BY / CC BY-SA)</div></div>
      </footer>
    </div></body></html>`;
  }

  if (item.template === "DEVINE_NUMEROS") {
    const bg = getAllianzFallback("COMPOSITION");
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/>${FONTS}<style>
      @page { size: 1080px 1350px; margin: 0; }
      ${BASE_CSS}
      .poster { position: relative; width: 1080px; height: 1350px; display: flex; flex-direction: column; justify-content: space-between; padding: 50px 60px 44px; }
      .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 45%; z-index: 0; }
      .scrim { position: absolute; inset: 0; z-index: 1; background: linear-gradient(180deg, rgba(9,9,12,0.82) 0%, rgba(9,9,12,0.68) 40%, rgba(9,9,12,0.96) 100%); }
      .body { position: relative; z-index: 5; margin: auto 0; display: flex; flex-direction: column; gap: 22px; }
      .title { font-family: 'Montserrat', sans-serif; font-weight: 900; font-size: 60px; line-height: 1.03; text-transform: uppercase; letter-spacing: -0.02em; }
      .jerseys { display: flex; align-items: center; gap: 18px; }
      .j-box { background: #DC052D; padding: 10px 26px; font-family: 'Oswald', sans-serif; font-weight: 700; font-size: 46px; }
      .j-box.alt { background: #fff; color: #09090C; }
      .clues { display: flex; flex-direction: column; gap: 14px; }
      .clue { display: flex; align-items: flex-start; gap: 18px; background: rgba(14,14,19,0.9); border-left: 5px solid #DC052D; padding: 20px 24px; }
      .c-n { font-family: 'Oswald', sans-serif; font-weight: 700; font-size: 28px; color: #FF4D6A; line-height: 1; margin-top: 2px; }
      .c-t { font-size: 24px; line-height: 1.35; color: #F3F4F6; font-weight: 500; }
    </style></head><body><div class="poster">
      <div class="top-accent"></div><img class="bg" src="${bg.dataUri}"/><div class="scrim"></div>
      <header class="masthead">
        <div class="brand"><div class="brand-slash"></div><div><div class="brand-name">BAVAROIS ACTU</div><div class="brand-meta">FC Bayern Munich</div></div></div>
        <div class="series-tag">${ico("shirt", { size: 17, color: "#DC052D" })} ${esc(item.series)}</div>
      </header>
      <main class="body">
        <div><span class="flag flag-white">${ico("search", { size: 18, color: "#DC052D" })} ${esc(item.badge)}</span></div>
        <h1 class="title">${hl(item.headline, item.highlightWord)}</h1>
        <div class="jerseys">
          ${(item.numbers || []).map((n, idx) => `${idx > 0 ? ico("arrow-right", { size: 32, color: "#fff", sw: 2.6 }) : ""}<div class="j-box ${idx % 2 === 1 ? "alt" : ""}">${esc(n)}</div>`).join("")}
        </div>
        <div class="clues">
          ${(item.clues || []).slice(0, 4).map((t, i) => `<div class="clue"><div class="c-n">0${i + 1}</div><div class="c-t">${esc(t)}</div></div>`).join("")}
        </div>
      </main>
      <footer class="footer">
        <div class="footer-handle">@bavarois.actu</div>
        <div class="footer-right"><div>Écris ton nom en commentaire !</div><div>Photo : ${esc(bg.credit)}</div></div>
      </footer>
    </div></body></html>`;
  }

  // Default: QUIZ
  const photo = await resolvePersonOrStadium(item.photoSubject || "", "MATCHDAY");
  const isPlayer = photo.kind === "player";
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/>${FONTS}<style>
    @page { size: 1080px 1350px; margin: 0; }
    ${BASE_CSS}
    .poster { position: relative; width: 1080px; height: 1350px; display: flex; flex-direction: column; justify-content: space-between; padding: 50px 60px 44px; }
    .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: ${isPlayer ? "center 18%" : "center 24%"}; z-index: 0; }
    .scrim { position: absolute; inset: 0; z-index: 1; background: linear-gradient(180deg, rgba(9,9,12,0.72) 0%, rgba(9,9,12,${isPlayer ? "0.08" : "0.22"}) 26%, rgba(9,9,12,0.88) 54%, rgba(9,9,12,0.98) 100%); }
    .body { position: relative; z-index: 5; margin-top: auto; padding-bottom: 24px; display: flex; flex-direction: column; gap: 22px; }
    .kicker { font-family: 'Oswald', sans-serif; font-size: 22px; letter-spacing: 2.5px; color: #FF4D6A; text-transform: uppercase; }
    .q-title { font-family: 'Montserrat', sans-serif; font-weight: 900; font-size: 50px; line-height: 1.09; letter-spacing: -0.02em; text-transform: uppercase; }
    .choices { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 8px; }
    .choice { display: flex; align-items: center; gap: 18px; background: rgba(16,16,22,0.92); border: 1px solid rgba(255,255,255,0.22); padding: 22px 24px; }
    .c-letter { width: 46px; height: 46px; background: #DC052D; display: flex; align-items: center; justify-content: center; font-family: 'Oswald', sans-serif; font-weight: 700; font-size: 26px; flex-shrink: 0; }
    .c-val { font-family: 'Montserrat', sans-serif; font-weight: 800; font-size: 28px; }
    .cta-line { font-size: 22px; color: rgba(255,255,255,0.82); border-left: 4px solid #fff; padding-left: 16px; }
  </style></head><body><div class="poster">
    <div class="top-accent"></div><img class="bg" src="${photo.dataUri}"/><div class="scrim"></div>
    <header class="masthead">
      <div class="brand"><div class="brand-slash"></div><div><div class="brand-name">BAVAROIS ACTU</div><div class="brand-meta">FC Bayern Munich</div></div></div>
      <div class="series-tag">${ico("help-circle", { size: 17, color: "#DC052D" })} ${esc(item.series)}</div>
    </header>
    <main class="body">
      <div><span class="flag flag-red">${ico("trophy", { size: 18 })} ${esc(item.badge)}</span></div>
      ${item.kicker ? `<div class="kicker">${esc(item.kicker)}</div>` : ""}
      <h1 class="q-title">${hl(item.headline, item.highlightWord)}</h1>
      <div class="choices">
        ${(item.choices || []).map((c) => `<div class="choice"><div class="c-letter">${esc(c.letter)}</div><div class="c-val">${esc(c.label)}</div></div>`).join("")}
      </div>
      <div class="cta-line">${esc(item.ctaLine || "Donne ta réponse en commentaire.")}</div>
    </main>
    <footer class="footer">
      <div class="footer-handle">@bavarois.actu</div>
      <div class="footer-right"><div>Réponse vérifiée en légende</div><div>Photo : ${esc(photo.credit)}</div></div>
    </footer>
  </div></body></html>`;
}

export async function buildStoryHtml(story) {
  const photo = await resolvePersonOrStadium(story.photoSubject || "", "MATCHDAY");
  const pos = photo.kind === "player" ? "center 18%" : "center 30%";
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/>${FONTS}<style>
    @page { size: 1080px 1920px; margin: 0; }
    ${BASE_CSS}
    .story { position: relative; width: 1080px; height: 1920px; display: flex; flex-direction: column; justify-content: space-between; padding: 130px 64px 120px; }
    .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: ${pos}; z-index: 0; }
    .scrim { position: absolute; inset: 0; z-index: 1; background: linear-gradient(180deg, rgba(9,9,12,0.72) 0%, rgba(9,9,12,0.12) 22%, rgba(9,9,12,0.28) 44%, rgba(9,9,12,0.92) 66%, rgba(9,9,12,0.98) 100%); }
    .body { position: relative; z-index: 5; margin-top: auto; display: flex; flex-direction: column; gap: 26px; padding-bottom: 36px; }
    .st-title { font-family: 'Montserrat', sans-serif; font-weight: 900; font-size: 62px; line-height: 1.06; text-transform: uppercase; letter-spacing: -0.025em; }
    .st-sub { font-size: 28px; line-height: 1.38; color: rgba(255,255,255,0.86); }
    .sticker-zone { margin-top: 14px; border: 3px dashed rgba(255,255,255,0.42); background: rgba(255,255,255,0.06); padding: 48px 34px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; }
    .sz-label { font-family: 'Oswald', sans-serif; font-size: 26px; letter-spacing: 2.5px; color: #FF4D6A; text-transform: uppercase; }
    .sz-sub { font-size: 22px; color: rgba(255,255,255,0.75); }
  </style></head><body><div class="story">
    <div class="top-accent"></div><img class="bg" src="${photo.dataUri}"/><div class="scrim"></div>
    <header class="masthead">
      <div class="brand"><div class="brand-slash"></div><div><div class="brand-name">BAVAROIS ACTU</div><div class="brand-meta">Format Story 9:16</div></div></div>
      <div class="series-tag">${esc(story.series)}</div>
    </header>
    <main class="body">
      <div><span class="flag flag-red">${ico(story.iconName || "message-square", { size: 20 })} ${esc(story.badge)}</span></div>
      <h1 class="st-title">${esc(story.headline)}</h1>
      <p class="st-sub">${esc(story.subheadline)}</p>
      <div class="sticker-zone">
        <div class="sz-label">${esc(story.stickerHint || "INTERAGIS ICI")}</div>
        <div class="sz-sub">${esc(story.stickerSub || "Zone réservée au sticker interactif Instagram")}</div>
      </div>
    </main>
    <footer class="footer">
      <div class="footer-handle">@bavarois.actu</div>
      <div class="footer-right"><div>Story interactive prête à poster</div><div>Photo : ${esc(photo.credit)}</div></div>
    </footer>
  </div></body></html>`;
}

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  for (const p of [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ]) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

export async function renderHtmlAsset({ html, width, height, baseName, outputDir }) {
  fs.mkdirSync(outputDir, { recursive: true });
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const dpr = width === 1080 && height === 1350 ? 4 / 3 : 1;
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr });
    const page = await ctx.newPage();
    await page.setContent(html, { waitUntil: "networkidle", timeout: 20000 }).catch(() => {});
    await page.evaluate(() => document.fonts?.ready).catch(() => {});

    const pngPath = path.join(outputDir, `${baseName}.png`);
    const pdfPath = path.join(outputDir, `${baseName}_canva.pdf`);
    await page.screenshot({ path: pngPath, type: "png", clip: { x: 0, y: 0, width, height } });
    await page.pdf({
      path: pdfPath,
      width: `${width}px`,
      height: `${height}px`,
      printBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    await ctx.close();
    return { pngPath, pdfPath, pngFileName: `${baseName}.png`, pdfFileName: `${baseName}_canva.pdf` };
  } finally {
    await browser.close();
  }
}
