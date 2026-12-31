/**
 * 9 gabarits sportifs professionnels 1080x1350 (4:5 Instagram Portrait)
 * Charte : Rouge Bayern (#DC052D), Noir profond (#0A0A0E), Blanc pur (#FFFFFF)
 * 100 % graphique / SVG / CSS (zero photo protegee par le droit d'auteur)
 * Double sortie : PNG haute def pour Instagram + PDF vectoriel editable dans Canva Gratuit.
 */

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
    return new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso || Date.now()));
  } catch {
    return "";
  }
}

function reliabilityBadge(reliability = "RUMEUR / NON CONFIRMÉ", clubConfirmed = false) {
  if (clubConfirmed || reliability === "OFFICIEL") {
    return { label: "OFFICIEL CLUB", cls: "rel-official" };
  }
  if (reliability.includes("RECOUP")) {
    return { label: "INFO RECOUPÉE", cls: "rel-corroborated" };
  }
  return { label: "RUMEUR • NON CONFIRMÉ", cls: "rel-rumor" };
}

function renderReliabilityMeter(score = 3, isRumor = true) {
  const clamped = Math.max(1, Math.min(5, Number(score) || 3));
  const bars = Array.from({ length: 5 }, (_, idx) => {
    const active = idx < clamped;
    return `<span class="meter-seg ${active ? (isRumor ? "active-amber" : "active-red") : ""}"></span>`;
  }).join("");
  return `
    <div class="meter-box">
      <div class="meter-label">INDICE DE FIABILITÉ <strong>${clamped}/5</strong></div>
      <div class="meter-bars">${bars}</div>
    </div>`;
}

function teamCode(name = "") {
  const up = String(name).toUpperCase().trim();
  if (up.includes("BAYERN")) return "FCB";
  const cleaned = up.replace(/^(FC|SV|VFB|TSG|RB|SC|1\.\s*FC|BORUSSIA|EINTRACHT|BAYER)\s+/i, "").trim();
  return (cleaned || up).replace(/[^A-Z0-9]/g, "").slice(0, 3) || "CLB";
}

function renderBreakingBody(p) {
  const bullets = (p.visualMeta?.bulletPoints || []).filter(Boolean).slice(0, 3);
  return `
    <div class="hero-visual breaking-stage">
      <svg class="stage-bg-svg" viewBox="0 0 1080 560" preserveAspectRatio="none">
        <defs>
          <linearGradient id="slashRed" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#DC052D" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#5B0011" stop-opacity="0.12"/>
          </linearGradient>
        </defs>
        <polygon points="730,0 1080,0 1080,560 590,560" fill="url(#slashRed)"/>
        <polygon points="708,0 718,0 578,560 568,560" fill="#DC052D" fill-opacity="0.55"/>
        <text x="48" y="485" font-family="Anton, Impact, sans-serif" font-size="250" fill="#FFFFFF" fill-opacity="0.04" letter-spacing="8">BREAKING</text>
      </svg>
      <div class="breaking-pill"><span class="pulse-dot"></span> ALERTE INFO • ${esc(p.kicker || "FC BAYERN")}</div>
      <h1 class="headline-xl">${highlightHeadline(p.headline, p.highlightWord)}</h1>
      <p class="subheadline">${esc(p.subheadline)}</p>
    </div>
    ${
      bullets.length
        ? `<div class="editorial-card">
            <div class="card-kicker">L'ESSENTIEL VÉRIFIÉ</div>
            <ul class="fact-list">
              ${bullets.map((b) => `<li><span class="fact-bullet"></span><span>${esc(b)}</span></li>`).join("")}
            </ul>
          </div>`
        : `<div class="editorial-card accent-card">
            <div class="card-kicker">POINT RÉDACTION</div>
            <p class="card-text">${esc(p.subheadline)}</p>
          </div>`
    }
  `;
}

function renderTransferOfficialBody(p) {
  const m = p.visualMeta || {};
  const player = m.playerName || p.highlightWord || "FC BAYERN";
  return `
    <div class="hero-visual official-stage">
      <svg class="stage-bg-svg" viewBox="0 0 1080 620" preserveAspectRatio="none">
        <defs>
          <radialGradient id="spot" cx="50%" cy="35%" r="60%">
            <stop offset="0%" stop-color="#DC052D" stop-opacity="0.85"/>
            <stop offset="100%" stop-color="#0A0A0E" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="1080" height="620" fill="url(#spot)"/>
        <polygon points="0,470 1080,350 1080,620 0,620" fill="#DC052D" fill-opacity="0.22"/>
        <path d="M540 90 L700 160 L700 320 C700 430 615 505 540 540 C465 505 380 430 380 320 L380 160 Z" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="4"/>
        <text x="540" y="340" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="165" fill="#FFFFFF" fill-opacity="0.09" letter-spacing="10">FCB</text>
      </svg>
      <div class="official-stamp">✓ OFFICIEL • COMMUNIQUÉ CLUB</div>
      <div class="eyebrow-center">${esc(p.kicker || "TRANSFERT OFFICIEL")}</div>
      <h1 class="headline-hero-center">${esc(player.toUpperCase())}</h1>
      <p class="subheadline-center">${esc(p.headline)}</p>
    </div>
    <div class="meta-grid-3">
      <div class="meta-tile">
        <span class="meta-k">POSTE / RÔLE</span>
        <span class="meta-v">${esc(m.playerPosition || "ÉQUIPE PRO")}</span>
      </div>
      <div class="meta-tile highlight-tile">
        <span class="meta-k">CONTRAT / OPÉRATION</span>
        <span class="meta-v">${esc(m.contractOrFee || "CONFIRMÉ")}</span>
      </div>
      <div class="meta-tile">
        <span class="meta-k">PROVENANCE / CLUB</span>
        <span class="meta-v">${esc(m.otherClub || "FC BAYERN")}</span>
      </div>
    </div>
    <div class="editorial-card compact-card">
      <p class="card-text">${esc(p.subheadline)}</p>
    </div>
  `;
}

function renderTransferRumorBody(p) {
  const m = p.visualMeta || {};
  return `
    <div class="hero-visual rumor-stage">
      <svg class="stage-bg-svg" viewBox="0 0 1080 560" preserveAspectRatio="none">
        <circle cx="910" cy="145" r="95" fill="none" stroke="#DC052D" stroke-opacity="0.32" stroke-width="2"/>
        <circle cx="910" cy="145" r="185" fill="none" stroke="#DC052D" stroke-opacity="0.2" stroke-width="2" stroke-dasharray="10 10"/>
        <circle cx="910" cy="145" r="280" fill="none" stroke="#FFFFFF" stroke-opacity="0.09" stroke-width="1.5"/>
        <line x1="910" y1="145" x2="1080" y2="20" stroke="#DC052D" stroke-width="2.5" stroke-opacity="0.45"/>
        <circle cx="910" cy="145" r="8" fill="#DC052D" fill-opacity="0.7"/>
      </svg>
      <div class="rumor-banner">
        <span class="rumor-tag">RUMEUR MERCATO</span>
        <span class="rumor-disclaimer">NON CONFIRMÉ PAR LE CLUB</span>
      </div>
      <div class="kicker-line">${esc(p.kicker || "PISTE MERCATO • FC BAYERN")}</div>
      <h1 class="headline-xl">${highlightHeadline(p.headline, p.highlightWord)}</h1>
      <p class="subheadline">${esc(p.subheadline)}</p>
    </div>
    <div class="rumor-bottom-grid">
      <div class="meta-grid-2">
        <div class="meta-tile">
          <span class="meta-k">JOUEUR CIBLÉ</span>
          <span class="meta-v">${esc(m.playerName || p.highlightWord || "À SUIVRE")}</span>
        </div>
        <div class="meta-tile">
          <span class="meta-k">CLUB / CONTEXTE</span>
          <span class="meta-v">${esc(m.otherClub || m.contractOrFee || "DISCUSSIONS")}</span>
        </div>
      </div>
      ${renderReliabilityMeter(p.reliabilityScore || 3, true)}
    </div>
  `;
}

function renderInjuryBody(p) {
  const m = p.visualMeta || {};
  return `
    <div class="hero-visual injury-stage">
      <svg class="stage-bg-svg" viewBox="0 0 1080 540" preserveAspectRatio="none">
        <path d="M0 360 L260 360 L300 360 L330 230 L375 450 L420 170 L460 390 L495 360 L1080 360" fill="none" stroke="#DC052D" stroke-width="5" stroke-opacity="0.55"/>
        <rect x="860" y="70" width="120" height="34" rx="4" fill="#DC052D" fill-opacity="0.22"/>
        <rect x="903" y="27" width="34" height="120" rx="4" fill="#DC052D" fill-opacity="0.22"/>
      </svg>
      <div class="medical-pill"><span class="med-cross">+</span> POINT MÉDICAL • BLESSURE</div>
      <div class="kicker-line">${esc(p.kicker || "INFIRMERIE FC BAYERN")}</div>
      <h1 class="headline-xl">${highlightHeadline(p.headline, p.highlightWord)}</h1>
      <p class="subheadline">${esc(p.subheadline)}</p>
    </div>
    <div class="meta-grid-2">
      <div class="meta-tile">
        <span class="meta-k">JOUEUR &amp; DIAGNOSTIC</span>
        <span class="meta-v">${esc([m.playerName, m.injuryType].filter(Boolean).join(" — ") || "POINT MÉDICAL")}</span>
      </div>
      <div class="meta-tile highlight-tile">
        <span class="meta-k">INDISPONIBILITÉ</span>
        <span class="meta-v">${esc(m.injuryDuration || "À PRÉCISER")}</span>
      </div>
    </div>
  `;
}

function renderMatchdayBody(p) {
  const m = p.visualMeta || {};
  const home = m.homeTeam || "FC BAYERN";
  const away = m.awayTeam || "ADVERSAIRE";
  return `
    <div class="hero-visual matchday-stage">
      <svg class="stage-bg-svg" viewBox="0 0 1080 680" preserveAspectRatio="none">
        <defs>
          <linearGradient id="beamL" x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0%" stop-color="#DC052D" stop-opacity="0.6"/>
            <stop offset="100%" stop-color="#DC052D" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="beamR" x1="1" y1="0" x2="0.4" y2="1">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <polygon points="0,0 440,0 760,680 180,680" fill="url(#beamL)"/>
        <polygon points="1080,0 640,0 320,680 900,680" fill="url(#beamR)"/>
        <text x="540" y="390" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="215" fill="#FFFFFF" fill-opacity="0.06" letter-spacing="10">MATCHDAY</text>
      </svg>
      <div class="comp-pill">${esc(m.competition || p.kicker || "JOUR DE MATCH • FC BAYERN")}</div>
      <div class="versus-lockup">
        <div class="team-box team-bayern">
          <div class="team-crest red-crest">${esc(teamCode(home))}</div>
          <div class="team-name">${esc(home)}</div>
        </div>
        <div class="vs-circle">VS</div>
        <div class="team-box">
          <div class="team-crest dark-crest">${esc(teamCode(away))}</div>
          <div class="team-name">${esc(away)}</div>
        </div>
      </div>
      <p class="subheadline-center">${esc(p.subheadline)}</p>
    </div>
    <div class="meta-grid-3">
      <div class="meta-tile highlight-tile">
        <span class="meta-k">COUP D'ENVOI</span>
        <span class="meta-v">${esc(m.matchDateTime || p.suggestedTimeCet || "AUJOURD'HUI")}</span>
      </div>
      <div class="meta-tile">
        <span class="meta-k">STADE</span>
        <span class="meta-v">${esc(m.stadium || "ALLIANZ ARENA")}</span>
      </div>
      <div class="meta-tile">
        <span class="meta-k">COMPÉTITION</span>
        <span class="meta-v">${esc(m.competition || "BUNDESLIGA")}</span>
      </div>
    </div>
  `;
}

function renderResultBody(p) {
  const m = p.visualMeta || {};
  const home = m.homeTeam || "FC BAYERN";
  const away = m.awayTeam || "ADVERSAIRE";
  const sH = m.scoreHome ?? "-";
  const sA = m.scoreAway ?? "-";
  const scorers = (m.scorers || []).filter(Boolean).slice(0, 6);
  return `
    <div class="hero-visual result-stage">
      <div class="comp-pill red-pill">SCORE FINAL • ${esc(m.competition || "FC BAYERN")}</div>
      <div class="scoreboard">
        <div class="sb-team">${esc(home)}</div>
        <div class="sb-score">
          <span>${esc(sH)}</span>
          <span class="sb-dash">:</span>
          <span>${esc(sA)}</span>
        </div>
        <div class="sb-team">${esc(away)}</div>
      </div>
      <h1 class="headline-md-center">${highlightHeadline(p.headline, p.highlightWord)}</h1>
      <p class="subheadline-center">${esc(p.subheadline)}</p>
    </div>
    ${
      scorers.length
        ? `<div class="editorial-card">
            <div class="card-kicker">BUTEURS &amp; FAITS MARQUANTS</div>
            <div class="scorers-grid">
              ${scorers.map((s) => `<div class="scorer-pill">⚽ ${esc(s)}</div>`).join("")}
            </div>
          </div>`
        : ""
    }
  `;
}

function renderLineupBody(p) {
  const m = p.visualMeta || {};
  const xi = (m.startingXI || []).filter(Boolean).slice(0, 11);
  const bench = (m.bench || []).filter(Boolean);
  const coords = [
    [50, 88],
    [16, 70], [38, 73], [62, 73], [84, 70],
    [35, 53], [65, 53],
    [18, 34], [50, 36], [82, 34],
    [50, 16],
  ];
  const playersMarkup = xi.length >= 11
    ? xi.map((name, idx) => {
        const [x, y] = coords[idx];
        return `
          <div class="pitch-node" style="left:${x}%;top:${y}%;">
            <div class="node-jersey ${idx === 0 ? "gk" : ""}">${idx + 1}</div>
            <div class="node-name">${esc(name)}</div>
          </div>`;
      }).join("")
    : `<div class="pitch-fallback">
        <h2 class="headline-md-center">${highlightHeadline(p.headline, p.highlightWord)}</h2>
        <p class="subheadline-center">${esc(p.subheadline)}</p>
      </div>`;

  return `
    <div class="lineup-header">
      <div class="comp-pill red-pill">XI TITULAIRE • ${esc(m.formation || "4-2-3-1")}</div>
      <div class="lineup-title">${esc(m.competition || p.headline)}</div>
    </div>
    <div class="pitch-wrap">
      <svg class="pitch-svg" viewBox="0 0 920 680" preserveAspectRatio="none">
        <rect x="0" y="0" width="920" height="680" rx="20" fill="#111218" stroke="#DC052D" stroke-width="3"/>
        <rect x="24" y="24" width="872" height="632" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2"/>
        <line x1="24" y1="340" x2="896" y2="340" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2"/>
        <circle cx="460" cy="340" r="82" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2"/>
        <circle cx="460" cy="340" r="5" fill="#DC052D"/>
        <rect x="245" y="24" width="430" height="125" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2"/>
        <rect x="245" y="531" width="430" height="125" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2"/>
      </svg>
      ${playersMarkup}
    </div>
    ${
      bench.length
        ? `<div class="bench-bar"><strong>REMPLAÇANTS :</strong> ${esc(bench.join(" • "))}</div>`
        : `<div class="bench-bar">${esc(p.subheadline)}</div>`
    }
  `;
}

function renderStatsBody(p) {
  const m = p.visualMeta || {};
  const statValue = m.statValue || "2026";
  const statLabel = m.statLabel || p.kicker || "CHIFFRE CLÉ FC BAYERN";
  const bars = (m.statBars || []).slice(0, 3);
  return `
    <div class="hero-visual stats-stage">
      <div class="stat-ring-wrap">
        <svg class="stat-ring" viewBox="0 0 340 340">
          <circle cx="170" cy="170" r="146" fill="none" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="18"/>
          <circle cx="170" cy="170" r="146" fill="none" stroke="#DC052D" stroke-width="18" stroke-dasharray="680 920" stroke-linecap="round" transform="rotate(-90 170 170)"/>
        </svg>
        <div class="stat-hero-val">${esc(statValue)}</div>
      </div>
      <div class="stat-hero-label">${esc(statLabel)}</div>
      <h1 class="headline-md-center">${highlightHeadline(p.headline, p.highlightWord)}</h1>
      <p class="subheadline-center">${esc(p.subheadline)}</p>
    </div>
    ${
      bars.length
        ? `<div class="editorial-card">
            <div class="card-kicker">DONNÉES VÉRIFIÉES</div>
            <div class="bars-list">
              ${bars
                .map(
                  (b) => `
                <div class="bar-row">
                  <div class="bar-meta"><span>${esc(b.label)}</span><strong>${esc(b.value)}</strong></div>
                  <div class="bar-track"><div class="bar-fill" style="width:${Math.max(8, Math.min(100, Number(b.percent) || 70))}%"></div></div>
                </div>`
                )
                .join("")}
            </div>
          </div>`
        : ""
    }
  `;
}

function renderQuoteBody(p) {
  const m = p.visualMeta || {};
  const quote = m.quoteText || p.subheadline || p.headline;
  const author = m.quoteAuthor || p.highlightWord || "FC BAYERN";
  const role = m.quoteRole || p.kicker || "DÉCLARATION";
  return `
    <div class="hero-visual quote-stage">
      <svg class="quote-mark-svg" viewBox="0 0 220 170">
        <text x="0" y="165" font-family="Georgia, serif" font-size="250" font-weight="900" fill="#DC052D" fill-opacity="0.88">“</text>
      </svg>
      <div class="kicker-line">${esc(p.kicker || "DÉCLARATION • FC BAYERN")}</div>
      <blockquote class="quote-main">« ${esc(quote)} »</blockquote>
      <div class="quote-divider"></div>
      <div class="quote-author-card">
        <div class="author-bar"></div>
        <div>
          <div class="author-name">${esc(author.toUpperCase())}</div>
          <div class="author-role">${esc(role)}</div>
        </div>
      </div>
    </div>
    <div class="editorial-card compact-card">
      <p class="card-text">${esc(p.headline)}</p>
    </div>
  `;
}

export function buildPostHtml(proposal) {
  const cat = (proposal.category || "BREAKING NEWS").toUpperCase();
  const rel = reliabilityBadge(proposal.reliability, proposal.clubConfirmed);
  const sourceLine = proposal.sourceSummary || (proposal.sourceNames || []).join(" • ") || "Source vérifiée";
  const dateLabel = formatDateCet(proposal.sourcePublishedAt);

  let bodyHtml;
  switch (cat) {
    case "TRANSFERT OFFICIEL":
      bodyHtml = renderTransferOfficialBody(proposal);
      break;
    case "RUMEUR DE TRANSFERT":
      bodyHtml = renderTransferRumorBody(proposal);
      break;
    case "BLESSURE":
      bodyHtml = renderInjuryBody(proposal);
      break;
    case "MATCHDAY":
      bodyHtml = renderMatchdayBody(proposal);
      break;
    case "RÉSULTAT":
      bodyHtml = renderResultBody(proposal);
      break;
    case "COMPOSITION":
      bodyHtml = renderLineupBody(proposal);
      break;
    case "STATISTIQUES":
      bodyHtml = renderStatsBody(proposal);
      break;
    case "DÉCLARATION":
      bodyHtml = renderQuoteBody(proposal);
      break;
    default:
      bodyHtml = renderBreakingBody(proposal);
  }

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow+Condensed:wght@600;700;800&family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: 1080px 1350px; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1080px;
      height: 1350px;
      overflow: hidden;
      background: #0A0A0E;
      color: #FFFFFF;
      font-family: 'Inter', 'Segoe UI', Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .canvas {
      position: relative;
      width: 1080px;
      height: 1350px;
      padding: 46px 54px 44px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background:
        radial-gradient(circle at 12% 8%, rgba(220, 5, 45, 0.34), transparent 46%),
        radial-gradient(circle at 92% 88%, rgba(220, 5, 45, 0.22), transparent 48%),
        linear-gradient(155deg, #13131A 0%, #0A0A0E 55%, #12060A 100%);
    }
    .bg-lozenge {
      position: absolute;
      inset: 0;
      pointer-events: none;
      opacity: 0.42;
      z-index: 0;
    }
    .top-stripe {
      position: absolute;
      top: 0; left: 0; right: 0;
      height: 10px;
      background: linear-gradient(90deg, #DC052D 0%, #FF2A4E 55%, #FFFFFF 100%);
      z-index: 3;
    }
    .masthead, .main-content, .footer {
      position: relative;
      z-index: 2;
    }
    .masthead {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 24px;
      border-bottom: 1px solid rgba(255,255,255,0.12);
    }
    .brand-lockup {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .brand-shield {
      width: 58px;
      height: 58px;
      background: #DC052D;
      clip-path: polygon(50% 0%, 100% 18%, 100% 72%, 50% 100%, 0% 72%, 0% 18%);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: 'Anton', Impact, sans-serif;
      font-size: 26px;
      letter-spacing: 1px;
      color: #FFFFFF;
      box-shadow: 0 8px 24px rgba(220,5,45,0.45);
    }
    .brand-title {
      font-family: 'Anton', Impact, sans-serif;
      font-size: 32px;
      letter-spacing: 2px;
      line-height: 1;
    }
    .brand-sub {
      font-family: 'Barlow Condensed', sans-serif;
      font-size: 16px;
      letter-spacing: 3px;
      color: #B8BDC9;
      margin-top: 4px;
      text-transform: uppercase;
    }
    .cat-pill {
      padding: 10px 22px;
      background: rgba(220,5,45,0.18);
      border: 2px solid #DC052D;
      border-radius: 6px;
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 800;
      font-size: 22px;
      letter-spacing: 2.2px;
      text-transform: uppercase;
      color: #FFFFFF;
    }

    .main-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 26px;
      padding: 24px 0;
    }

    .hero-visual {
      position: relative;
      border-radius: 22px;
      padding: 46px 44px;
      background: linear-gradient(145deg, rgba(26,26,35,0.92), rgba(12,12,17,0.96));
      border: 1px solid rgba(255,255,255,0.11);
      box-shadow: 0 24px 60px rgba(0,0,0,0.55);
      overflow: hidden;
    }
    .stage-bg-svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
    .hero-visual > *:not(.stage-bg-svg):not(.quote-mark-svg) {
      position: relative;
      z-index: 2;
    }

    .breaking-pill, .medical-pill, .comp-pill {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      padding: 10px 20px;
      border-radius: 6px;
      background: #DC052D;
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 800;
      font-size: 23px;
      letter-spacing: 2px;
      text-transform: uppercase;
      margin-bottom: 24px;
    }
    .comp-pill { background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.22); }
    .comp-pill.red-pill { background: #DC052D; border-color: #DC052D; }
    .pulse-dot {
      width: 12px; height: 12px; border-radius: 50%; background: #FFFFFF;
      box-shadow: 0 0 0 5px rgba(255,255,255,0.28);
    }
    .med-cross {
      font-size: 26px; font-weight: 900; line-height: 1;
      background: #FFFFFF; color: #DC052D; width: 28px; height: 28px;
      display: inline-flex; align-items: center; justify-content: center; border-radius: 4px;
    }

    .kicker-line {
      font-family: 'Barlow Condensed', sans-serif;
      font-size: 23px;
      font-weight: 700;
      letter-spacing: 2.8px;
      color: #FF4D6A;
      text-transform: uppercase;
      margin-bottom: 14px;
    }
    .headline-xl {
      font-family: 'Anton', Impact, sans-serif;
      font-size: 76px;
      line-height: 1.04;
      letter-spacing: 1px;
      text-transform: uppercase;
      color: #FFFFFF;
      margin-bottom: 22px;
      text-shadow: 0 6px 24px rgba(0,0,0,0.65);
    }
    .headline-hero-center {
      font-family: 'Anton', Impact, sans-serif;
      font-size: 92px;
      line-height: 1;
      letter-spacing: 2px;
      text-align: center;
      color: #FFFFFF;
      margin: 14px 0 18px;
    }
    .headline-md-center {
      font-family: 'Anton', Impact, sans-serif;
      font-size: 54px;
      line-height: 1.08;
      text-align: center;
      text-transform: uppercase;
      margin: 14px 0;
    }
    .hl {
      color: #FF2E4D;
    }
    .subheadline, .subheadline-center {
      font-size: 26px;
      line-height: 1.42;
      color: #E2E6F0;
      font-weight: 500;
    }
    .subheadline-center { text-align: center; max-width: 820px; margin: 0 auto; }

    .official-stage, .matchday-stage, .result-stage, .stats-stage {
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .official-stamp {
      display: inline-block;
      padding: 12px 28px;
      background: #FFFFFF;
      color: #0A0A0E;
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 800;
      font-size: 24px;
      letter-spacing: 2.5px;
      border-radius: 999px;
      border: 3px solid #DC052D;
      margin-bottom: 22px;
    }
    .eyebrow-center {
      font-family: 'Barlow Condensed', sans-serif;
      font-size: 24px;
      letter-spacing: 4px;
      color: #FF4D6A;
      font-weight: 700;
    }

    .rumor-banner {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 22px;
      flex-wrap: wrap;
    }
    .rumor-tag {
      padding: 10px 20px;
      background: #F59E0B;
      color: #0A0A0E;
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 800;
      font-size: 22px;
      letter-spacing: 2px;
      border-radius: 6px;
    }
    .rumor-disclaimer {
      padding: 9px 18px;
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(245,158,11,0.55);
      color: #FCD34D;
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 700;
      font-size: 20px;
      letter-spacing: 1.5px;
      border-radius: 6px;
    }
    .rumor-bottom-grid {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .meter-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 20px 28px;
      border-radius: 16px;
      background: rgba(20,20,27,0.92);
      border: 1px solid rgba(255,255,255,0.12);
    }
    .meter-label {
      font-family: 'Barlow Condensed', sans-serif;
      font-size: 24px;
      letter-spacing: 2px;
      color: #B8BDC9;
    }
    .meter-label strong { color: #FFFFFF; margin-left: 8px; font-size: 28px; }
    .meter-bars { display: flex; gap: 10px; }
    .meter-seg {
      width: 64px; height: 18px; border-radius: 4px;
      background: rgba(255,255,255,0.12);
    }
    .meter-seg.active-amber { background: linear-gradient(90deg, #DC052D, #F59E0B); }
    .meter-seg.active-red { background: #DC052D; }

    .editorial-card {
      padding: 30px 36px;
      border-radius: 18px;
      background: rgba(20,20,28,0.9);
      border: 1px solid rgba(255,255,255,0.1);
      border-left: 7px solid #DC052D;
    }
    .compact-card { padding: 24px 32px; }
    .card-kicker {
      font-family: 'Barlow Condensed', sans-serif;
      font-size: 20px;
      font-weight: 800;
      letter-spacing: 2.5px;
      color: #FF4D6A;
      margin-bottom: 14px;
    }
    .card-text { font-size: 24px; line-height: 1.45; color: #F1F5F9; }
    .fact-list { list-style: none; display: flex; flex-direction: column; gap: 14px; }
    .fact-list li {
      display: flex; align-items: flex-start; gap: 14px;
      font-size: 24px; line-height: 1.38; color: #F1F5F9;
    }
    .fact-bullet {
      width: 11px; height: 11px; margin-top: 10px; flex-shrink: 0;
      background: #DC052D; transform: rotate(45deg);
    }

    .meta-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
    .meta-grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; }
    .meta-tile {
      padding: 22px 24px;
      border-radius: 16px;
      background: rgba(20,20,28,0.92);
      border: 1px solid rgba(255,255,255,0.11);
      display: flex; flex-direction: column; gap: 8px;
    }
    .meta-tile.highlight-tile {
      background: linear-gradient(145deg, rgba(220,5,45,0.32), rgba(20,20,28,0.95));
      border-color: rgba(220,5,45,0.75);
    }
    .meta-k {
      font-family: 'Barlow Condensed', sans-serif;
      font-size: 18px; font-weight: 700; letter-spacing: 2px; color: #B8BDC9;
    }
    .meta-v {
      font-family: 'Barlow Condensed', sans-serif;
      font-size: 31px; font-weight: 800; color: #FFFFFF; line-height: 1.1;
    }

    .versus-lockup {
      display: flex; align-items: center; justify-content: center; gap: 44px;
      margin: 26px 0 32px; width: 100%;
    }
    .team-box { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 16px; }
    .team-crest {
      width: 146px; height: 146px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      font-family: 'Anton', Impact, sans-serif; font-size: 46px; letter-spacing: 2px;
      border: 5px solid #FFFFFF;
    }
    .red-crest { background: linear-gradient(145deg, #DC052D, #8F031D); box-shadow: 0 0 40px rgba(220,5,45,0.55); }
    .dark-crest { background: linear-gradient(145deg, #272733, #111118); border-color: rgba(255,255,255,0.45); }
    .team-name {
      font-family: 'Anton', Impact, sans-serif; font-size: 40px; letter-spacing: 1px; text-transform: uppercase;
    }
    .vs-circle {
      width: 82px; height: 82px; border-radius: 50%; background: #FFFFFF; color: #0A0A0E;
      display: flex; align-items: center; justify-content: center;
      font-family: 'Anton', Impact, sans-serif; font-size: 34px; flex-shrink: 0;
    }

    .scoreboard {
      display: flex; align-items: center; justify-content: space-between; gap: 24px;
      width: 100%; padding: 28px 34px; border-radius: 18px;
      background: rgba(0,0,0,0.48); border: 2px solid rgba(220,5,45,0.7);
      margin: 10px 0 24px;
    }
    .sb-team {
      flex: 1; font-family: 'Anton', Impact, sans-serif; font-size: 38px; text-transform: uppercase;
    }
    .sb-score {
      display: flex; align-items: center; gap: 18px;
      font-family: 'Anton', Impact, sans-serif; font-size: 108px; line-height: 1; color: #FFFFFF;
      padding: 8px 32px; background: #DC052D; border-radius: 14px;
    }
    .sb-dash { opacity: 0.7; font-size: 76px; }
    .scorers-grid { display: flex; flex-wrap: wrap; gap: 12px; }
    .scorer-pill {
      padding: 10px 18px; border-radius: 8px; background: rgba(255,255,255,0.08);
      font-size: 21px; font-weight: 600;
    }

    .lineup-header { display: flex; align-items: center; justify-content: space-between; }
    .lineup-title { font-family: 'Anton', Impact, sans-serif; font-size: 34px; letter-spacing: 1px; }
    .pitch-wrap { position: relative; width: 100%; height: 680px; }
    .pitch-svg { width: 100%; height: 100%; display: block; }
    .pitch-node {
      position: absolute; transform: translate(-50%, -50%);
      display: flex; flex-direction: column; align-items: center; gap: 6px;
    }
    .node-jersey {
      width: 58px; height: 58px; border-radius: 50%; background: #DC052D;
      border: 3px solid #FFFFFF; display: flex; align-items: center; justify-content: center;
      font-family: 'Anton', Impact, sans-serif; font-size: 26px;
      box-shadow: 0 6px 18px rgba(0,0,0,0.65);
    }
    .node-jersey.gk { background: #111827; border-color: #F59E0B; color: #FCD34D; }
    .node-name {
      padding: 4px 12px; background: rgba(10,10,14,0.92); border: 1px solid rgba(255,255,255,0.2);
      border-radius: 6px; font-family: 'Barlow Condensed', sans-serif; font-weight: 800;
      font-size: 21px; letter-spacing: 1px; white-space: nowrap; text-transform: uppercase;
    }
    .pitch-fallback {
      position: absolute; inset: 40px; display: flex; flex-direction: column; align-items: center; justify-content: center;
    }
    .bench-bar {
      padding: 18px 24px; border-radius: 12px; background: rgba(20,20,28,0.92);
      border-left: 5px solid #DC052D; font-size: 20px; color: #E2E6F0;
    }

    .stat-ring-wrap {
      position: relative; width: 310px; height: 310px;
      display: flex; align-items: center; justify-content: center; margin-bottom: 14px;
    }
    .stat-ring { position: absolute; inset: 0; width: 100%; height: 100%; }
    .stat-hero-val {
      font-family: 'Anton', Impact, sans-serif; font-size: 112px; line-height: 1; color: #FFFFFF;
    }
    .stat-hero-label {
      font-family: 'Barlow Condensed', sans-serif; font-size: 26px; font-weight: 800;
      letter-spacing: 3px; color: #FF4D6A; text-transform: uppercase;
    }
    .bars-list { display: flex; flex-direction: column; gap: 16px; }
    .bar-meta { display: flex; justify-content: space-between; font-size: 22px; margin-bottom: 6px; }
    .bar-track { height: 16px; border-radius: 999px; background: rgba(255,255,255,0.1); overflow: hidden; }
    .bar-fill { height: 100%; background: linear-gradient(90deg, #DC052D, #FF4D6A); border-radius: 999px; }

    .quote-stage { padding: 56px 50px; }
    .quote-mark-svg { position: absolute; top: 14px; right: 32px; width: 170px; height: 130px; opacity: 0.28; }
    .quote-main {
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 800; font-size: 54px; line-height: 1.15;
      color: #FFFFFF; margin: 16px 0 32px;
    }
    .quote-divider { width: 110px; height: 6px; background: #DC052D; margin-bottom: 24px; }
    .quote-author-card { display: flex; align-items: center; gap: 18px; }
    .author-bar { width: 6px; height: 58px; background: #FFFFFF; border-radius: 3px; }
    .author-name { font-family: 'Anton', Impact, sans-serif; font-size: 36px; letter-spacing: 1.5px; }
    .author-role { font-size: 22px; color: #B8BDC9; font-weight: 600; }

    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 22px;
      border-top: 1px solid rgba(255,255,255,0.14);
      gap: 16px;
    }
    .footer-handle {
      font-family: 'Anton', Impact, sans-serif;
      font-size: 28px;
      letter-spacing: 1.5px;
      color: #FFFFFF;
    }
    .footer-right {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .rel-badge {
      padding: 8px 16px;
      border-radius: 6px;
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 800;
      font-size: 19px;
      letter-spacing: 1.5px;
    }
    .rel-official { background: rgba(16,185,129,0.2); border: 1.5px solid #10B981; color: #6EE7B7; }
    .rel-corroborated { background: rgba(255,255,255,0.12); border: 1.5px solid #FFFFFF; color: #FFFFFF; }
    .rel-rumor { background: rgba(245,158,11,0.18); border: 1.5px solid #F59E0B; color: #FCD34D; }
    .source-box {
      text-align: right;
      font-size: 17px;
      color: #B8BDC9;
      line-height: 1.25;
      max-width: 440px;
    }
    .source-box strong { color: #FFFFFF; }
  </style>
</head>
<body>
  <div class="canvas">
    <div class="top-stripe"></div>
    <svg class="bg-lozenge" width="1080" height="1350">
      <defs>
        <pattern id="bavariaDiamonds" width="68" height="68" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
          <polygon points="34,0 68,34 34,68 0,34" fill="none" stroke="#FFFFFF" stroke-opacity="0.06" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="1080" height="1350" fill="url(#bavariaDiamonds)"/>
    </svg>

    <header class="masthead">
      <div class="brand-lockup">
        <div class="brand-shield">BA</div>
        <div>
          <div class="brand-title">BAVAROIS ACTU</div>
          <div class="brand-sub">FC BAYERN MUNICH • MÉDIA FR</div>
        </div>
      </div>
      <div class="cat-pill">${esc(cat)}</div>
    </header>

    <main class="main-content">
      ${bodyHtml}
    </main>

    <footer class="footer">
      <div class="footer-handle">@BAVAROIS.ACTU</div>
      <div class="footer-right">
        <span class="rel-badge ${rel.cls}">${rel.label}</span>
        <div class="source-box">
          <div><strong>Source :</strong> ${esc(sourceLine)}</div>
          ${dateLabel ? `<div>${esc(dateLabel)} CET</div>` : ""}
        </div>
      </div>
    </footer>
  </div>
</body>
</html>`;
}
