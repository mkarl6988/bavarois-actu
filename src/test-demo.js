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
    kicker: "MERCATO",
    headline: "Le Bayern en contact direct avec Liverpool pour Rio Ngumoha",
    highlightWord: "Rio Ngumoha",
    subheadline: "D'après Sky Sport Germany et Kicker, Munich suit de très près le jeune ailier et aurait pris contact avec les Reds.",
    sourceSummary: "Sky Sport DE • Kicker",
    sourcePublishedAt: "2026-12-31T15:59:35Z",
    visualMeta: {
      photoSubject: "Rio Ngumoha",
      bulletPoints: [
        "Discussions directes évoquées entre le Bayern et Liverpool.",
        "Aucune offre officielle confirmée par les deux clubs.",
        "Dossier suivi à l'approche du mercato d'hiver."
      ]
    }
  },
  {
    postId: "demo_02_rumeur",
    category: "RUMEUR DE TRANSFERT",
    reliability: "RUMEUR / NON CONFIRMÉ",
    reliabilityScore: 3,
    clubConfirmed: false,
    kicker: "MERCATO D'HIVER",
    headline: "Le Bayern s'est-il renseigné pour un prêt de Marcus Rashford ?",
    highlightWord: "Marcus Rashford",
    subheadline: "Selon Sky Sport DE, le club bavarois aurait pris la température sur un éventuel prêt cet hiver, sans démarche officielle.",
    sourceSummary: "Sky Sport Germany",
    sourcePublishedAt: "2026-12-26T19:40:00Z",
    visualMeta: {
      photoSubject: "Marcus Rashford",
      playerName: "Marcus Rashford",
      otherClub: "Prêt évoqué (non confirmé)"
    }
  },
  {
    postId: "demo_03_statistiques",
    category: "STATISTIQUES",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "CLASSEMENT UEFA 2026",
    headline: "Le Bayern termine 2026 en tête du classement UEFA",
    highlightWord: "en tête",
    subheadline: "Le club bavarois occupe la première place du classement officiel des coefficients clubs publié par l'UEFA.",
    sourceSummary: "UEFA.com • fcbayern.com",
    sourcePublishedAt: "2026-12-30T08:56:20Z",
    visualMeta: {
      photoSubject: "Harry Kane",
      statValue: "#1",
      statLabel: "COEFFICIENTS CLUBS UEFA 2026",
      statBars: [
        { label: "Classement général UEFA", value: "1er d'Europe", percent: 100 },
        { label: "Régularité sur 5 saisons", value: "Top 3 constant", percent: 92 },
        { label: "Bilan européen 2026", value: "Référence", percent: 86 }
      ]
    }
  },
  {
    postId: "demo_04_matchday",
    category: "MATCHDAY",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "BUNDESLIGA • J16",
    headline: "Jour de match à l'Allianz Arena",
    highlightWord: "Allianz Arena",
    subheadline: "Retour de la Bundesliga à Munich. Votre pronostic pour ce choc ?",
    sourceSummary: "fcbayern.com",
    sourcePublishedAt: new Date().toISOString(),
    visualMeta: {
      homeTeam: "FC BAYERN",
      awayTeam: "DORTMUND",
      competition: "BUNDESLIGA",
      matchDateTime: "Sam. 18h30",
      stadium: "Allianz Arena"
    }
  },
  {
    postId: "demo_05_composition",
    category: "COMPOSITION",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "XI DE DÉPART",
    headline: "La compo du Bayern",
    highlightWord: "Bayern",
    subheadline: "Banc : Ulreich, Goretzka, Gnabry, Sané, Müller, Tel",
    sourceSummary: "fcbayern.com",
    sourcePublishedAt: new Date().toISOString(),
    visualMeta: {
      competition: "Bundesliga • Allianz Arena",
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
    headline: "Vincent Kompany avant le choc de Bundesliga",
    highlightWord: "Kompany",
    subheadline: "Déclaration en conférence de presse d'avant-match.",
    sourceSummary: "fcbayern.com",
    sourcePublishedAt: new Date().toISOString(),
    visualMeta: {
      photoSubject: "Vincent Kompany",
      quoteText: "Nous voulons imposer notre rythme dès la première minute devant notre public à l'Allianz Arena.",
      quoteAuthor: "Vincent Kompany",
      quoteRole: "Entraîneur du FC Bayern"
    }
  },
  {
    postId: "demo_07_transfert_officiel",
    category: "TRANSFERT OFFICIEL",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "DÉPART OFFICIEL • CAMPUS",
    headline: "David Heindl rejoint le SV Ried",
    highlightWord: "David Heindl",
    subheadline: "Le FC Bayern a officialisé aujourd'hui le transfert du défenseur formé au club vers le SV Ried.",
    sourceSummary: "fcbayern.com",
    sourcePublishedAt: "2026-12-31T13:00:00Z",
    visualMeta: {
      playerName: "David Heindl",
      playerPosition: "FC Bayern II",
      contractOrFee: "Transfert définitif",
      otherClub: "SV Ried"
    }
  },
  {
    postId: "demo_08_blessure",
    category: "BLESSURE",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "INFIRMERIE",
    headline: "Coup dur : lésion musculaire confirmée à l'entraînement",
    highlightWord: "lésion musculaire",
    subheadline: "Le club a communiqué le bilan médical suite aux examens passés ce matin à la Säbener Straße.",
    sourceSummary: "fcbayern.com",
    sourcePublishedAt: new Date().toISOString(),
    visualMeta: {
      photoSubject: "Jamal Musiala",
      playerName: "Jamal Musiala",
      injuryType: "Lésion musculaire",
      injuryDuration: "3 à 4 semaines"
    }
  },
  {
    postId: "demo_09_resultat",
    category: "RÉSULTAT",
    reliability: "OFFICIEL",
    reliabilityScore: 5,
    clubConfirmed: true,
    kicker: "BUNDESLIGA",
    headline: "Le Bayern s'impose avec autorité à domicile",
    highlightWord: "avec autorité",
    subheadline: "Trois buts et une prestation maîtrisée devant les 75 000 supporters de l'Allianz Arena.",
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
