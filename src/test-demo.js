import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectBayernNews } from "./feeds.js";
import { filterAndClusterNews } from "./dedup.js";
import { renderProposalsToMedia } from "./render.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../public/demo");

const DEMO_SAMPLES = [
  {
    postId: "demo_01_breaking",
    category: "BREAKING NEWS",
    reliability: "CONFIRMÉ / RECOUPÉ",
    reliabilityScore: 4,
    clubConfirmed: false,
    kicker: "MERCATO • PREMIER LEAGUE",
    headline: "LE BAYERN ACCÉLÈRE SUR RIO NGUMOHA !",
    highlightWord: "RIO NGUMOHA",
    subheadline: "Selon Sky Sport Germany et Kicker, des contacts directs auraient lieu entre le Bayern Munich et Liverpool pour le jeune talent.",
    sourceSummary: "Sky Sport DE • Kicker",
    sourcePublishedAt: "2026-12-31T15:59:35Z",
    visualMeta: {
      bulletPoints: [
        "Sky Sport DE et Kicker confirment des discussions directes avec Liverpool.",
        "Aucun accord officiel annoncé par le FC Bayern à ce stade.",
        "Dossier suivi de près pour l'ouverture du mercato hivernal."
      ]
    }
  },
  {
    postId: "demo_02_rumeur",
    category: "RUMEUR DE TRANSFERT",
    reliability: "RUMEUR / NON CONFIRMÉ",
    reliabilityScore: 3,
    clubConfirmed: false,
    kicker: "MERCATO HIVERNAL • SKY SPORT DE",
    headline: "UNE PISTE POUR UN PRÊT DE MARCUS RASHFORD ?",
    highlightWord: "MARCUS RASHFORD",
    subheadline: "Le FC Bayern se serait renseigné sur les conditions d'un éventuel prêt cet hiver, sans offre formelle confirmée par le club.",
    sourceSummary: "Sky Sport Germany",
    sourcePublishedAt: "2026-12-26T19:40:00Z",
    visualMeta: {
      playerName: "MARCUS RASHFORD",
      otherClub: "PRÊT HIVERNAL (PISTE)"
    }
  },
  {
    postId: "demo_03_statistiques",
    category: "STATISTIQUES",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "CLASSEMENT UEFA 2026",
    headline: "LE BAYERN N°1 DU CLASSEMENT UEFA DES CLUBS !",
    highlightWord: "N°1",
    subheadline: "Le FC Bayern Munich termine l'année 2026 en tête du classement officiel des coefficients clubs de l'UEFA.",
    sourceSummary: "UEFA.com • fcbayern.com",
    sourcePublishedAt: "2026-12-30T08:56:20Z",
    visualMeta: {
      statValue: "#1",
      statLabel: "COEFFICIENTS CLUBS UEFA 2026",
      statBars: [
        { label: "FC Bayern Munich", value: "1er UEFA", percent: 100 },
        { label: "Régularité européenne", value: "Top 3 constant", percent: 92 },
        { label: "Bilan offensif 2026", value: "Élite Europe", percent: 88 }
      ]
    }
  },
  {
    postId: "demo_04_matchday",
    category: "MATCHDAY",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "BUNDESLIGA • JOURNÉE 16",
    headline: "JOUR DE MATCH À L'ALLIANZ ARENA",
    highlightWord: "ALLIANZ ARENA",
    subheadline: "Rendez-vous sous les projecteurs de Munich pour la reprise de la Bundesliga. Qui voyez-vous faire la différence ?",
    sourceSummary: "fcbayern.com",
    sourcePublishedAt: new Date().toISOString(),
    visualMeta: {
      homeTeam: "FC BAYERN",
      awayTeam: "ADVERSAIRE",
      competition: "BUNDESLIGA",
      matchDateTime: "SAM. 18H30 CET",
      stadium: "ALLIANZ ARENA"
    }
  },
  {
    postId: "demo_05_composition",
    category: "COMPOSITION",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "XI DE DÉPART",
    headline: "LA COMPO DU FC BAYERN",
    highlightWord: "FC BAYERN",
    subheadline: "Modèle tactique 4-2-3-1 généré automatiquement avec les 11 titulaires confirmés par le club.",
    sourceSummary: "fcbayern.com",
    sourcePublishedAt: new Date().toISOString(),
    visualMeta: {
      competition: "BUNDESLIGA • XI TYPE",
      formation: "4-2-3-1",
      startingXI: ["Neuer", "Davies", "Kim", "Upamecano", "Laimer", "Kimmich", "Pavlovic", "Coman", "Musiala", "Olise", "Kane"],
      bench: ["Ulreich", "Goretzka", "Gnabry", "Sané", "Müller", "Tel"]
    }
  },
  {
    postId: "demo_06_declaration",
    category: "DÉCLARATION",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "CONFÉRENCE DE PRESSE",
    headline: "EXEMPLE DE CARTE CITATION OFFICIELLE",
    highlightWord: "OFFICIELLE",
    subheadline: "Chaque déclaration publiée est issue mot pour mot d'une source vérifiée, jamais paraphrasée ni inventée.",
    sourceSummary: "fcbayern.com",
    sourcePublishedAt: new Date().toISOString(),
    visualMeta: {
      quoteText: "Nous voulons imposer notre intensité dès la première minute devant notre public à l'Allianz Arena.",
      quoteAuthor: "VINCENT KOMPANY",
      quoteRole: "Entraîneur du FC Bayern (Modèle de démonstration)"
    }
  },
  {
    postId: "demo_07_transfert_officiel",
    category: "TRANSFERT OFFICIEL",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "DÉPART OFFICIEL • FC BAYERN CAMPUS",
    headline: "DAVID HEINDL REJOINT LE SV RIED",
    highlightWord: "DAVID HEINDL",
    subheadline: "Le FC Bayern Munich a officialisé le transfert de David Heindl vers le SV Ried.",
    sourceSummary: "fcbayern.com",
    sourcePublishedAt: "2026-12-31T13:00:00Z",
    visualMeta: {
      playerName: "DAVID HEINDL",
      playerPosition: "FC BAYERN II",
      contractOrFee: "TRANSFERT OFFICIEL",
      otherClub: "SV RIED"
    }
  },
  {
    postId: "demo_08_blessure",
    category: "BLESSURE",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "POINT MÉDICAL • MODÈLE",
    headline: "POINT MÉDICAL OFFICIEL DU FC BAYERN",
    highlightWord: "POINT MÉDICAL",
    subheadline: "Gabarit dédié aux annonces médicales : affiche uniquement le diagnostic et la durée communiqués par le club ou recoupés.",
    sourceSummary: "fcbayern.com",
    sourcePublishedAt: new Date().toISOString(),
    visualMeta: {
      playerName: "JOUEUR FC BAYERN",
      injuryType: "Lésion musculaire",
      injuryDuration: "3 À 4 SEMAINES"
    }
  },
  {
    postId: "demo_09_resultat",
    category: "RÉSULTAT",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "BUNDESLIGA • SCORE FINAL",
    headline: "VICTOIRE MAÎTRISÉE À L'ALLIANZ ARENA",
    highlightWord: "ALLIANZ ARENA",
    subheadline: "Gabarit score final avec tableau d'affichage LED rouge Bayern et récapitulatif des buteurs vérifiés.",
    sourceSummary: "fcbayern.com • Bundesliga",
    sourcePublishedAt: new Date().toISOString(),
    visualMeta: {
      homeTeam: "FC BAYERN",
      awayTeam: "DORTMUND",
      scoreHome: "3",
      scoreAway: "1",
      competition: "BUNDESLIGA",
      scorers: ["14' Kane", "41' Musiala", "78' Olise"]
    }
  }
];

async function run() {
  console.log("=== 1. TEST LIVE COLLECTE RSS + ANTI-DOUBLON ===");
  const feedRes = await collectBayernNews({ freshnessHours: 48 });
  const clusters = filterAndClusterNews(feedRes.items, {});
  console.log(`Articles frais (<48h): ${feedRes.items.length} | Sujets regroupes: ${clusters.length}`);
  for (const c of clusters.slice(0, 5)) {
    console.log(`  - [${c.clubConfirmed ? "OFFICIEL" : "PRESSE"}] (${c.articles.length} src) ${c.latestPublishedAt} | ${c.leadTitle}`);
  }

  console.log("\n=== 2. TEST RENDU 1080x1350 PNG + PDF EDITABLE CANVA ===");
  const rendered = await renderProposalsToMedia(DEMO_SAMPLES, OUT_DIR);
  for (const r of rendered) {
    console.log(`  OK: ${r.category} -> ${r.pngFileName} + ${r.pdfFileName}`);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
