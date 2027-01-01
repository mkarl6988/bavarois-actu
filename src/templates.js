import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAllianzFallback } from "./media-fetcher.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LUCIDE_DIR = path.resolve(__dirname, "../node_modules/lucide-static/icons");

const iconCache = new Map();

/**
 * Charge une vraie icone vectorielle professionnelle Lucide (zero dessin maison).
 */
function lucideIcon(name, { size = 22, color = "currentColor", strokeWidth = 2.2, cls = "" } = {}) {
  const key = `${name}:${size}:${color}:${strokeWidth}:${cls}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const fullPath = path.join(LUCIDE_DIR, `${name}.svg`);
  if (!fs.existsSync(fullPath)) return "";
  let svg = fs.readFileSync(fullPath, "utf8");
  svg = svg
    .replace(/width="24"/, `width="${size}"`)
    .replace(/height="24"/, `height="${size}"`)
    .replace(/stroke="currentColor"/, `stroke="${color}"`)
    .replace(/stroke-width="2"/, `stroke-width="${strokeWidth}"`)
    .replace(/<svg/, `<svg class="ico ${cls}"`);
  iconCache.set(key, svg);
  return svg;
}

function esc(str = "") {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function highlightHeadline(headline = "", highlightWord = "") {
  const safe = esc(headline);
  if (!highlightWord || !highlightWord.trim()) return safe;
  const escapedTarget = esc(highlightWord.trim()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(${escapedTarget})`, "i");
  return safe.replace(re, `<span class="hl">$1</span>`);
}

function formatDateCet(iso) {
  try {
    return (
      new Intl.DateTimeFormat("en-US", {
        timeZone: "Europe/Paris",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(iso || Date.now())) + " CET"
    );
  } catch {
    return "";
  }
}

function resolvePhotoFallback(proposal, cat) {
  if (proposal.resolvedPhoto && proposal.resolvedPhoto.dataUri) {
    return proposal.resolvedPhoto;
  }
  return getAllianzFallback(cat) || { dataUri: "", credit: "", kind: "stadium", objectPosition: "center 30%" };
}

function renderReliabilityTag(p) {
  if (p.clubConfirmed || p.reliability === "OFFICIEL" || p.reliability === "OFFICIAL") {
    return `<span class="press-tag tag-official">${lucideIcon("badge-check", { size: 18, strokeWidth: 2.4 })} OFFICIAL</span>`;
  }
  if (String(p.reliability || "").includes("RECOUP") || String(p.reliability || "").includes("REPORT")) {
    return `<span class="press-tag tag-press">${lucideIcon("newspaper", { size: 17, strokeWidth: 2.2 })} PRESS REPORT</span>`;
  }
  return `<span class="press-tag tag-rumor">${lucideIcon("alert-triangle", { size: 17, strokeWidth: 2.3 })} RUMOR • UNCONFIRMED</span>`;
}

function renderBreaking(p) {
  const bullets = (p.visualMeta?.bulletPoints || []).filter(Boolean).slice(0, 3);
  return `
    <div class="editorial-bottom">
      <div class="tag-row">
        <span class="cat-flag flag-red">${lucideIcon("radio", { size: 20, strokeWidth: 2.4 })} BREAKING NEWS</span>
        ${renderReliabilityTag(p)}
      </div>
      ${p.kicker ? `<div class="eyebrow">${esc(p.kicker)}</div>` : ""}
      <h1 class="title-poster">${highlightHeadline(p.headline, p.highlightWord)}</h1>
      <div class="red-rule"></div>
      <p class="deck">${esc(p.subheadline)}</p>
      ${
        bullets.length
          ? `<div class="key-points">
              ${bullets.map((b) => `<div class="kp-item"><span class="kp-bar"></span><span>${esc(b)}</span></div>`).join("")}
            </div>`
          : ""
      }
    </div>
  `;
}

function renderTransferOfficial(p) {
  const m = p.visualMeta || {};
  const player = m.playerName || p.highlightWord || "FC BAYERN";
  return `
    <div class="editorial-bottom">
      <div class="tag-row">
        <span class="cat-flag flag-white">${lucideIcon("badge-check", { size: 20, color: "#DC052D", strokeWidth: 2.5 })} OFFICIAL TRANSFER</span>
        <span class="press-tag tag-official">${lucideIcon("arrow-left-right", { size: 17, strokeWidth: 2.3 })} CLUB STATEMENT</span>
      </div>
      ${p.kicker ? `<div class="eyebrow">${esc(p.kicker)}</div>` : ""}
      <h1 class="title-giant">${esc(player)}</h1>
      <p class="title-sub">${esc(p.headline)}</p>
      <div class="red-rule"></div>
      <p class="deck">${esc(p.subheadline)}</p>
      <div class="spec-strip cols-3">
        <div class="spec-cell">
          <div class="spec-k">Position / Role</div>
          <div class="spec-v">${esc(m.playerPosition || "FC Bayern")}</div>
        </div>
        <div class="spec-cell accent">
          <div class="spec-k">Deal</div>
          <div class="spec-v">${esc(m.contractOrFee || "Confirmed")}</div>
        </div>
        <div class="spec-cell">
          <div class="spec-k">Club</div>
          <div class="spec-v">${esc(m.otherClub || "FC Bayern")}</div>
        </div>
      </div>
    </div>
  `;
}

function renderTransferRumor(p) {
  const m = p.visualMeta || {};
  return `
    <div class="editorial-bottom">
      <div class="tag-row">
        <span class="cat-flag flag-amber">${lucideIcon("arrow-left-right", { size: 19, color: "#0B0B0F", strokeWidth: 2.4 })} TRANSFER RUMOR</span>
        <span class="press-tag tag-rumor">${lucideIcon("alert-triangle", { size: 17, strokeWidth: 2.3 })} UNCONFIRMED BY CLUB</span>
      </div>
      ${p.kicker ? `<div class="eyebrow">${esc(p.kicker)}</div>` : ""}
      <h1 class="title-poster">${highlightHeadline(p.headline, p.highlightWord)}</h1>
      <div class="amber-rule"></div>
      <p class="deck">${esc(p.subheadline)}</p>
      <div class="spec-strip cols-2">
        <div class="spec-cell">
          <div class="spec-k">Linked Player</div>
          <div class="spec-v">${esc(m.playerName || p.highlightWord || "Transfer Target")}</div>
        </div>
        <div class="spec-cell">
          <div class="spec-k">Status</div>
          <div class="spec-v">${esc(m.otherClub || m.contractOrFee || "Reported Interest")}</div>
        </div>
      </div>
    </div>
  `;
}

function renderInjury(p) {
  const m = p.visualMeta || {};
  return `
    <div class="editorial-bottom">
      <div class="tag-row">
        <span class="cat-flag flag-medical">
          <span class="med-square">${lucideIcon("cross", { size: 18, color: "#DC052D", strokeWidth: 2.8 })}</span>
          INJURY UPDATE
        </span>
        ${renderReliabilityTag(p)}
      </div>
      ${p.kicker ? `<div class="eyebrow">${esc(p.kicker)}</div>` : ""}
      <h1 class="title-poster">${highlightHeadline(p.headline, p.highlightWord)}</h1>
      <div class="red-rule"></div>
      <p class="deck">${esc(p.subheadline)}</p>
      <div class="spec-strip cols-2">
        <div class="spec-cell">
          <div class="spec-k">${lucideIcon("heart-pulse", { size: 16, color: "#DC052D", strokeWidth: 2.3 })} Player &amp; Diagnosis</div>
          <div class="spec-v">${esc([m.playerName, m.injuryType].filter(Boolean).join(" — ") || "Pending medical scans")}</div>
        </div>
        <div class="spec-cell accent">
          <div class="spec-k">${lucideIcon("clock", { size: 16, color: "#FFFFFF", strokeWidth: 2.3 })} Expected Return</div>
          <div class="spec-v">${esc(m.injuryDuration || "TBC")}</div>
        </div>
      </div>
    </div>
  `;
}

function renderMatchday(p) {
  const m = p.visualMeta || {};
  const home = m.homeTeam || "FC BAYERN";
  const away = m.awayTeam || "OPPONENT";
  return `
    <div class="match-center">
      <div class="tag-row center-row">
        <span class="cat-flag flag-red">${lucideIcon("trophy", { size: 19, strokeWidth: 2.2 })} ${esc(m.competition || "MATCHDAY")}</span>
      </div>
      <div class="match-watermark">MATCHDAY</div>
      <div class="fixture-block">
        <div class="fixture-team bayern-side">${esc(home)}</div>
        <div class="fixture-vs">VS</div>
        <div class="fixture-team">${esc(away)}</div>
      </div>
      <p class="deck center-deck">${esc(p.subheadline)}</p>
      <div class="spec-strip cols-3">
        <div class="spec-cell accent">
          <div class="spec-k">${lucideIcon("clock", { size: 16, color: "#FFFFFF", strokeWidth: 2.3 })} Kick-Off</div>
          <div class="spec-v">${esc(m.matchDateTime || p.suggestedTimeCet || "18:30 CET")}</div>
        </div>
        <div class="spec-cell">
          <div class="spec-k">${lucideIcon("map-pin", { size: 16, color: "#DC052D", strokeWidth: 2.3 })} Stadium</div>
          <div class="spec-v">${esc(m.stadium || "Allianz Arena")}</div>
        </div>
        <div class="spec-cell">
          <div class="spec-k">${lucideIcon("calendar", { size: 16, color: "#DC052D", strokeWidth: 2.3 })} Competition</div>
          <div class="spec-v">${esc(m.competition || "Bundesliga")}</div>
        </div>
      </div>
    </div>
  `;
}

function renderResult(p) {
  const m = p.visualMeta || {};
  const home = m.homeTeam || "FC BAYERN";
  const away = m.awayTeam || "OPPONENT";
  const sH = m.scoreHome ?? "-";
  const sA = m.scoreAway ?? "-";
  const scorers = (m.scorers || []).filter(Boolean).slice(0, 6);
  return `
    <div class="match-center">
      <div class="tag-row center-row">
        <span class="cat-flag flag-white">${lucideIcon("trophy", { size: 19, color: "#DC052D", strokeWidth: 2.3 })} FULL TIME • ${esc(m.competition || "FC BAYERN")}</span>
      </div>
      <div class="score-hero">
        <div class="score-team right">${esc(home)}</div>
        <div class="score-box">
          <span>${esc(sH)}</span>
          <span class="score-sep">-</span>
          <span>${esc(sA)}</span>
        </div>
        <div class="score-team left">${esc(away)}</div>
      </div>
      <h1 class="title-center">${highlightHeadline(p.headline, p.highlightWord)}</h1>
      <p class="deck center-deck">${esc(p.subheadline)}</p>
      ${
        scorers.length
          ? `<div class="scorers-strip">
              <span class="scorers-label">SCORERS</span>
              <span class="scorers-list">${scorers.map((s) => esc(s)).join(" &nbsp;•&nbsp; ")}</span>
            </div>`
          : ""
      }
    </div>
  `;
}

function renderLineup(p) {
  const m = p.visualMeta || {};
  const xi = (m.startingXI || []).filter(Boolean).slice(0, 11);
  const bench = (m.bench || []).filter(Boolean);
  const coords = [
    [50, 89],
    [15, 71], [38, 74], [62, 74], [85, 71],
    [35, 53], [65, 53],
    [17, 34], [50, 36], [83, 34],
    [50, 15],
  ];
  const playersMarkup = xi.length >= 11
    ? xi.map((name, idx) => {
        const [x, y] = coords[idx];
        return `
          <div class="xi-player" style="left:${x}%;top:${y}%;">
            <div class="xi-dot ${idx === 0 ? "gk" : ""}"></div>
            <div class="xi-name">${esc(name)}</div>
          </div>`;
      }).join("")
    : `<div class="xi-fallback"><h2 class="title-center">${highlightHeadline(p.headline, p.highlightWord)}</h2></div>`;

  return `
    <div class="lineup-wrap">
      <div class="lineup-top">
        <div>
          <div class="tag-row">
            <span class="cat-flag flag-red">${lucideIcon("users", { size: 19, strokeWidth: 2.3 })} STARTING XI • ${esc(m.formation || "4-2-3-1")}</span>
            ${renderReliabilityTag(p)}
          </div>
          <div class="lineup-sub">${esc(m.competition || p.headline)}</div>
        </div>
      </div>
      <div class="tactical-pitch">
        <div class="pitch-box top-box"></div>
        <div class="pitch-midline"></div>
        <div class="pitch-circle"></div>
        <div class="pitch-box bot-box"></div>
        ${playersMarkup}
      </div>
      <div class="bench-strip">
        <span class="bench-k">${lucideIcon("users", { size: 16, color: "#DC052D", strokeWidth: 2.3 })} BENCH</span>
        <span class="bench-v">${esc(bench.length ? bench.join("  •  ") : p.subheadline)}</span>
      </div>
    </div>
  `;
}

function renderStats(p) {
  const m = p.visualMeta || {};
  const rawStat = String(m.statValue || "").trim();
  let statValue = rawStat || "2027";
  if (statValue.length > 6) {
    const shortMatch = statValue.match(/(?:#\d+|N°\d+|1er|[+-]?\d+(?:[.,]\d+)?[%€M]?)/i);
    statValue = shortMatch ? shortMatch[0] : statValue.slice(0, 6);
  }
  const statFontSize = statValue.length <= 3 ? 168 : statValue.length <= 5 ? 128 : 96;
  const statLabel = m.statLabel || p.kicker || "KEY STAT";
  const bars = (m.statBars || []).slice(0, 3);
  return `
    <div class="editorial-bottom">
      <div class="tag-row">
        <span class="cat-flag flag-red">${lucideIcon("bar-chart-3", { size: 19, strokeWidth: 2.3 })} STATS</span>
        ${renderReliabilityTag(p)}
      </div>
      <div class="stat-hero-row">
        <div class="stat-number" style="font-size:${statFontSize}px">${esc(statValue)}</div>
        <div class="stat-aside">
          <div class="eyebrow">${esc(statLabel)}</div>
          <h1 class="title-stat">${highlightHeadline(p.headline, p.highlightWord)}</h1>
        </div>
      </div>
      <div class="red-rule"></div>
      <p class="deck">${esc(p.subheadline)}</p>
      ${
        bars.length
          ? `<div class="stat-bars">
              ${bars
                .map(
                  (b) => `
                <div class="sb-row">
                  <div class="sb-head">
                    <span>${esc(b.label)}</span>
                    <strong>${esc(b.value)}</strong>
                  </div>
                  <div class="sb-track"><div class="sb-fill" style="width:${Math.max(10, Math.min(100, Number(b.percent) || 75))}%"></div></div>
                </div>`
                )
                .join("")}
            </div>`
          : ""
      }
    </div>
  `;
}

function renderQuote(p) {
  const m = p.visualMeta || {};
  const quote = m.quoteText || p.subheadline || p.headline;
  const author = m.quoteAuthor || p.highlightWord || "FC Bayern";
  const role = m.quoteRole || p.kicker || "Statement";
  return `
    <div class="editorial-bottom quote-bottom">
      <div class="tag-row">
        <span class="cat-flag flag-white">${lucideIcon("quote", { size: 18, color: "#DC052D", strokeWidth: 2.4 })} QUOTE</span>
        ${renderReliabilityTag(p)}
      </div>
      <div class="quote-ico-wrap">${lucideIcon("quote", { size: 54, color: "#DC052D", strokeWidth: 2.2 })}</div>
      <blockquote class="editorial-quote">“${esc(quote)}”</blockquote>
      <div class="quote-sig">
        <div class="sig-bar"></div>
        <div>
          <div class="sig-author">${esc(author)}</div>
          <div class="sig-role">${esc(role)}</div>
        </div>
      </div>
    </div>
  `;
}

export function buildPostHtml(proposal) {
  const cat = (proposal.category || "BREAKING NEWS").toUpperCase();
  const photo = resolvePhotoFallback(proposal, cat);
  const bgUri = photo.dataUri || "";
  const isPlayerPhoto = photo.kind === "player";
  const objPos = photo.objectPosition || (isPlayerPhoto ? "center 18%" : "center 30%");
  const photoCredit = photo.credit || "";
  const sourceLine = proposal.sourceSummary || (proposal.sourceNames || []).join(" • ") || "Verified source";
  const dateLabel = formatDateCet(proposal.sourcePublishedAt);

  let bodyHtml;
  switch (cat) {
    case "TRANSFERT OFFICIEL":
      bodyHtml = renderTransferOfficial(proposal);
      break;
    case "RUMEUR DE TRANSFERT":
      bodyHtml = renderTransferRumor(proposal);
      break;
    case "BLESSURE":
      bodyHtml = renderInjury(proposal);
      break;
    case "MATCHDAY":
      bodyHtml = renderMatchday(proposal);
      break;
    case "RÉSULTAT":
      bodyHtml = renderResult(proposal);
      break;
    case "COMPOSITION":
      bodyHtml = renderLineup(proposal);
      break;
    case "STATISTIQUES":
      bodyHtml = renderStats(proposal);
      break;
    case "DÉCLARATION":
      bodyHtml = renderQuote(proposal);
      break;
    default:
      bodyHtml = renderBreaking(proposal);
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,wght@0,400;0,500;0,700;1,400&family=Montserrat:wght@700;800;900&family=Oswald:wght@600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: 1080px 1350px; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1080px;
      height: 1350px;
      overflow: hidden;
      background: #09090C;
      color: #FFFFFF;
      font-family: 'DM Sans', 'Segoe UI', Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }

    .poster {
      position: relative;
      width: 1080px;
      height: 1350px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 52px 62px 46px;
      background: #09090C;
    }

    .bg-photo {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      z-index: 0;
      filter: contrast(1.07) saturate(1.07);
      image-rendering: high-quality;
    }

    .bg-scrim {
      position: absolute;
      inset: 0;
      z-index: 1;
      background:
        linear-gradient(180deg,
          rgba(8, 8, 11, 0.72) 0%,
          rgba(8, 8, 11, 0.14) 24%,
          rgba(8, 8, 11, 0.45) 48%,
          rgba(8, 8, 11, 0.92) 70%,
          rgba(8, 8, 11, 0.98) 100%);
    }
    .bg-scrim.scrim-player {
      background:
        linear-gradient(180deg,
          rgba(8, 8, 11, 0.65) 0%,
          rgba(8, 8, 11, 0.04) 16%,
          rgba(8, 8, 11, 0.06) 40%,
          rgba(8, 8, 11, 0.78) 58%,
          rgba(8, 8, 11, 0.96) 76%,
          rgba(8, 8, 11, 0.99) 100%);
    }
    .bg-scrim.scrim-pitch {
      background:
        linear-gradient(180deg,
          rgba(8, 8, 11, 0.74) 0%,
          rgba(8, 8, 11, 0.42) 30%,
          rgba(8, 8, 11, 0.68) 70%,
          rgba(8, 8, 11, 0.96) 100%);
    }

    .top-accent {
      position: absolute;
      top: 0; left: 0; right: 0;
      height: 8px;
      background: #DC052D;
      z-index: 4;
    }

    .ico {
      display: inline-block;
      vertical-align: -0.18em;
      flex-shrink: 0;
    }

    .masthead, .content, .footer {
      position: relative;
      z-index: 3;
    }

    /* En-tete editorial sobre (sans faux logo IA) */
    .masthead {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .brand-slash {
      width: 6px;
      height: 36px;
      background: #DC052D;
    }
    .brand-name {
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      font-size: 25px;
      letter-spacing: 2.5px;
      line-height: 1;
    }
    .brand-meta {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 2.6px;
      color: rgba(255,255,255,0.68);
      text-transform: uppercase;
      margin-top: 4px;
    }
    .edition-date {
      font-family: 'Oswald', sans-serif;
      font-size: 19px;
      letter-spacing: 1.5px;
      color: rgba(255,255,255,0.78);
      text-transform: uppercase;
    }

    .content {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      padding: 36px 0 34px;
    }

    .editorial-bottom {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .tag-row {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .center-row { justify-content: center; }

    .cat-flag {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 10px 18px;
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      font-size: 18px;
      letter-spacing: 1.8px;
      text-transform: uppercase;
      border-radius: 2px;
    }
    .flag-red { background: #DC052D; color: #FFFFFF; }
    .flag-white { background: #FFFFFF; color: #0B0B0F; }
    .flag-amber { background: #F59E0B; color: #0B0B0F; }
    .flag-medical { background: #DC052D; color: #FFFFFF; padding-left: 10px; }
    .med-square {
      width: 28px; height: 28px;
      background: #FFFFFF;
      display: inline-flex; align-items: center; justify-content: center;
      border-radius: 2px;
    }

    .press-tag {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 9px 15px;
      font-family: 'Montserrat', sans-serif;
      font-weight: 800;
      font-size: 15px;
      letter-spacing: 1.4px;
      text-transform: uppercase;
      border-radius: 2px;
      background: rgba(15, 15, 20, 0.78);
      border: 1px solid rgba(255,255,255,0.28);
      color: #FFFFFF;
    }
    .tag-official { border-color: rgba(255,255,255,0.75); }
    .tag-rumor { border-color: rgba(245, 158, 11, 0.8); color: #FDE68A; }

    .eyebrow {
      font-family: 'Oswald', sans-serif;
      font-size: 24px;
      font-weight: 600;
      letter-spacing: 2.5px;
      color: #FF4D6A;
      text-transform: uppercase;
    }

    .title-poster {
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      font-size: 62px;
      line-height: 1.07;
      letter-spacing: -0.025em;
      color: #FFFFFF;
      text-transform: uppercase;
      text-shadow: 0 4px 24px rgba(0,0,0,0.55);
    }
    .title-giant {
      font-family: 'Oswald', sans-serif;
      font-weight: 700;
      font-size: 108px;
      line-height: 0.96;
      letter-spacing: 0.01em;
      text-transform: uppercase;
      color: #FFFFFF;
    }
    .title-sub {
      font-family: 'Montserrat', sans-serif;
      font-weight: 800;
      font-size: 30px;
      color: #FF4D6A;
      text-transform: uppercase;
      letter-spacing: -0.01em;
    }
    .title-center {
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      font-size: 46px;
      line-height: 1.1;
      letter-spacing: -0.02em;
      text-align: center;
      text-transform: uppercase;
    }
    .title-stat {
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      font-size: 46px;
      line-height: 1.08;
      letter-spacing: -0.02em;
      text-transform: uppercase;
    }
    .hl { color: #FF2E4D; }

    .red-rule { width: 88px; height: 5px; background: #DC052D; }
    .amber-rule { width: 88px; height: 5px; background: #F59E0B; }

    .deck {
      font-size: 27px;
      line-height: 1.42;
      color: rgba(255,255,255,0.9);
      font-weight: 400;
      max-width: 920px;
    }
    .center-deck { text-align: center; margin: 0 auto; max-width: 820px; }

    .key-points {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding-top: 12px;
      border-top: 1px solid rgba(255,255,255,0.16);
    }
    .kp-item {
      display: flex;
      align-items: flex-start;
      gap: 16px;
      font-size: 24px;
      line-height: 1.35;
      color: #F3F4F6;
      font-weight: 500;
    }
    .kp-bar {
      width: 4px;
      height: 24px;
      margin-top: 4px;
      background: #DC052D;
      flex-shrink: 0;
    }

    /* Bandes d'infos nettes (style broadcast TV / presse, angles vifs) */
    .spec-strip {
      display: grid;
      gap: 2px;
      background: rgba(255,255,255,0.16);
      border-top: 3px solid #DC052D;
      margin-top: 10px;
    }
    .cols-3 { grid-template-columns: repeat(3, 1fr); }
    .cols-2 { grid-template-columns: repeat(2, 1fr); }
    .spec-cell {
      background: rgba(11, 11, 15, 0.92);
      padding: 20px 24px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .spec-cell.accent { background: #DC052D; }
    .spec-k {
      display: flex; align-items: center; gap: 8px;
      font-family: 'Montserrat', sans-serif;
      font-weight: 700;
      font-size: 14px;
      letter-spacing: 1.6px;
      text-transform: uppercase;
      color: rgba(255,255,255,0.72);
    }
    .spec-cell.accent .spec-k { color: rgba(255,255,255,0.92); }
    .spec-v {
      font-family: 'Oswald', sans-serif;
      font-weight: 700;
      font-size: 31px;
      line-height: 1.1;
      text-transform: uppercase;
      color: #FFFFFF;
    }

    /* MATCHDAY & RESULTAT */
    .match-center {
      margin: auto 0;
      display: flex;
      flex-direction: column;
      gap: 26px;
      width: 100%;
    }
    .match-watermark {
      text-align: center;
      font-family: 'Oswald', sans-serif;
      font-size: 26px;
      letter-spacing: 8px;
      color: rgba(255,255,255,0.65);
    }
    .fixture-block {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 24px 0;
      border-top: 1px solid rgba(255,255,255,0.2);
      border-bottom: 1px solid rgba(255,255,255,0.2);
    }
    .fixture-team {
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      font-size: 74px;
      line-height: 1;
      letter-spacing: -0.02em;
      text-transform: uppercase;
      text-align: center;
    }
    .bayern-side { color: #FFFFFF; }
    .fixture-vs {
      font-family: 'Oswald', sans-serif;
      font-weight: 700;
      font-size: 32px;
      letter-spacing: 4px;
      color: #FFFFFF;
      background: #DC052D;
      padding: 4px 20px;
    }

    .score-hero {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 32px;
      padding: 32px 0;
      border-top: 1px solid rgba(255,255,255,0.22);
      border-bottom: 1px solid rgba(255,255,255,0.22);
    }
    .score-team {
      flex: 1;
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      font-size: 40px;
      text-transform: uppercase;
      letter-spacing: -0.02em;
    }
    .score-team.right { text-align: right; }
    .score-team.left { text-align: left; }
    .score-box {
      display: flex;
      align-items: center;
      gap: 16px;
      background: #DC052D;
      padding: 12px 38px;
      font-family: 'Oswald', sans-serif;
      font-weight: 700;
      font-size: 112px;
      line-height: 1;
    }
    .score-sep { opacity: 0.7; font-size: 78px; }
    .scorers-strip {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 18px;
      padding: 18px 24px;
      background: rgba(11,11,15,0.88);
      border-left: 5px solid #DC052D;
      font-size: 22px;
    }
    .scorers-label {
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      font-size: 15px;
      letter-spacing: 2px;
      color: #FF4D6A;
    }
    .scorers-list { font-weight: 600; color: #FFFFFF; }

    /* COMPOSITION TACTIQUE */
    .lineup-wrap {
      display: flex;
      flex-direction: column;
      gap: 18px;
      width: 100%;
    }
    .lineup-sub {
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      font-size: 36px;
      margin-top: 10px;
      text-transform: uppercase;
      letter-spacing: -0.02em;
    }
    .tactical-pitch {
      position: relative;
      width: 100%;
      height: 700px;
      background: rgba(10, 14, 12, 0.74);
      border: 2px solid rgba(255,255,255,0.34);
    }
    .pitch-box {
      position: absolute;
      left: 50%;
      transform: translateX(-50%);
      width: 440px;
      height: 122px;
      border: 2px solid rgba(255,255,255,0.22);
    }
    .top-box { top: -2px; border-top: none; }
    .bot-box { bottom: -2px; border-bottom: none; }
    .pitch-midline {
      position: absolute;
      left: 0; right: 0; top: 50%;
      height: 2px;
      background: rgba(255,255,255,0.22);
    }
    .pitch-circle {
      position: absolute;
      left: 50%; top: 50%;
      transform: translate(-50%, -50%);
      width: 170px; height: 170px;
      border-radius: 50%;
      border: 2px solid rgba(255,255,255,0.22);
    }
    .xi-player {
      position: absolute;
      transform: translate(-50%, -50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 7px;
    }
    .xi-dot {
      width: 34px; height: 34px;
      border-radius: 50%;
      background: #DC052D;
      border: 3px solid #FFFFFF;
      box-shadow: 0 4px 14px rgba(0,0,0,0.65);
    }
    .xi-dot.gk { background: #111827; border-color: #F59E0B; }
    .xi-name {
      padding: 4px 12px;
      background: rgba(9, 9, 12, 0.94);
      border-bottom: 2px solid #DC052D;
      font-family: 'Oswald', sans-serif;
      font-weight: 700;
      font-size: 22px;
      letter-spacing: 0.8px;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .xi-fallback {
      position: absolute; inset: 40px;
      display: flex; align-items: center; justify-content: center;
    }
    .bench-strip {
      display: flex;
      align-items: center;
      gap: 18px;
      padding: 16px 22px;
      background: rgba(11,11,15,0.92);
      border-left: 4px solid #DC052D;
      font-size: 21px;
    }
    .bench-k {
      display: inline-flex; align-items: center; gap: 8px;
      font-family: 'Montserrat', sans-serif;
      font-weight: 800; font-size: 15px; letter-spacing: 1.5px; color: #FF4D6A;
      flex-shrink: 0;
    }
    .bench-v { color: #E5E7EB; font-weight: 500; }

    /* STATISTIQUES */
    .stat-hero-row {
      display: flex;
      align-items: flex-end;
      gap: 32px;
      width: 100%;
    }
    .stat-number {
      font-family: 'Oswald', sans-serif;
      font-weight: 700;
      font-size: 168px;
      line-height: 0.86;
      color: #FFFFFF;
      border-left: 8px solid #DC052D;
      padding-left: 24px;
      flex-shrink: 0;
      max-width: 340px;
      white-space: nowrap;
    }
    .stat-aside {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding-bottom: 6px;
      flex: 1;
      min-width: 0;
      overflow-wrap: break-word;
    }
    .stat-bars {
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding-top: 14px;
      border-top: 1px solid rgba(255,255,255,0.16);
    }
    .sb-head {
      display: flex;
      justify-content: space-between;
      font-size: 22px;
      margin-bottom: 7px;
      font-weight: 500;
    }
    .sb-head strong {
      font-family: 'Oswald', sans-serif;
      font-size: 25px;
      letter-spacing: 0.5px;
    }
    .sb-track {
      height: 10px;
      background: rgba(255,255,255,0.15);
    }
    .sb-fill {
      height: 100%;
      background: #DC052D;
    }

    /* DECLARATION */
    .quote-bottom { gap: 24px; }
    .quote-ico-wrap { opacity: 0.95; }
    .editorial-quote {
      font-family: 'Montserrat', sans-serif;
      font-weight: 800;
      font-size: 48px;
      line-height: 1.22;
      letter-spacing: -0.02em;
      color: #FFFFFF;
    }
    .quote-sig {
      display: flex;
      align-items: center;
      gap: 18px;
      padding-top: 18px;
      border-top: 1px solid rgba(255,255,255,0.18);
    }
    .sig-bar { width: 5px; height: 54px; background: #DC052D; }
    .sig-author {
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      font-size: 30px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .sig-role {
      font-size: 21px;
      color: rgba(255,255,255,0.72);
      margin-top: 2px;
    }

    /* PIED DE PAGE EDITORIAL SOBRE */
    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 20px;
      border-top: 1px solid rgba(255,255,255,0.18);
    }
    .footer-handle {
      font-family: 'Montserrat', sans-serif;
      font-weight: 900;
      font-size: 23px;
      letter-spacing: 1px;
      color: #FFFFFF;
    }
    .footer-source {
      font-size: 17px;
      color: rgba(255,255,255,0.78);
      text-align: right;
      line-height: 1.3;
    }
    .footer-source strong { color: #FFFFFF; font-weight: 700; }
    .footer-credit {
      font-size: 13px;
      color: rgba(255,255,255,0.5);
      margin-top: 2px;
    }
  </style>
</head>
<body>
  <div class="poster">
    <div class="top-accent"></div>
    ${bgUri ? `<img class="bg-photo" style="object-position:${esc(objPos)};" src="${bgUri}" alt="" />` : ""}
    <div class="bg-scrim ${isPlayerPhoto ? "scrim-player" : cat === "COMPOSITION" ? "scrim-pitch" : ""}"></div>

    <header class="masthead">
      <div class="brand">
        <div class="brand-slash"></div>
        <div>
          <div class="brand-name">BAVAROIS ACTU</div>
          <div class="brand-meta">FC Bayern Munich</div>
        </div>
      </div>
      ${dateLabel ? `<div class="edition-date">${esc(dateLabel)}</div>` : ""}
    </header>

    <main class="content">
      ${bodyHtml}
    </main>

    <footer class="footer">
      <div class="footer-handle">@bavarois.actu</div>
      <div class="footer-source">
        <div>Source: <strong>${esc(sourceLine)}</strong></div>
        ${photoCredit ? `<div class="footer-credit">Photo: ${esc(photoCredit)}</div>` : ""}
      </div>
    </footer>
  </div>
</body>
</html>`;
}
