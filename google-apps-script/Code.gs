/**
 * BAVAROIS ACTU — Web App Google Apps Script (0 EUR / mois)
 * ---------------------------------------------------------
 * A coller dans : Google Sheet "Bavarois Actu - Redaction & Historique"
 *   -> Extensions -> Apps Script -> coller ce fichier -> Enregistrer
 *   -> Parametres du projet -> Proprietes de script :
 *        APPS_SCRIPT_SECRET = <une longue phrase secrete aleatoire>
 *        NOTIFY_EMAIL       = mkarl6988@gmail.com
 *   -> Deployer -> Nouveau deploiement -> Application Web
 *        Executer en tant que : Moi (mkarl6988@gmail.com)
 *        Qui a acces          : Tout le monde
 *   -> Copier l'URL de l'application Web dans le secret GitHub APPS_SCRIPT_URL.
 */

const SHEET_PROPOSITIONS = "Propositions";
const SHEET_A_PUBLIER = "A_Publier";
const SHEET_HISTORIQUE = "Historique";
const SHEET_LOGS = "Logs";

function getProp_(key, fallback) {
  return PropertiesService.getScriptProperties().getProperty(key) || fallback || "";
}

function getSecret_() {
  const s = getProp_("APPS_SCRIPT_SECRET", "");
  if (!s) throw new Error("Propriete de script APPS_SCRIPT_SECRET non configuree.");
  return s;
}

function getNotifyEmail_() {
  return getProp_("NOTIFY_EMAIL", Session.getEffectiveUser().getEmail());
}

function signPostToken_(postId) {
  const raw = Utilities.computeHmacSha256Signature(postId, getSecret_());
  return raw
    .map(function (b) {
      return ("0" + (b & 0xff).toString(16)).slice(-2);
    })
    .join("")
    .slice(0, 24);
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function htmlPage_(title, bodyHtml) {
  const html =
    '<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>" + title + " — Bavarois Actu</title>" +
    "<style>" +
    "body{font-family:Inter,Segoe UI,Arial,sans-serif;background:#0A0A0E;color:#fff;margin:0;padding:24px;}" +
    ".wrap{max-width:740px;margin:0 auto;background:#14141B;border:1px solid #2b2b36;border-radius:16px;padding:28px;border-top:6px solid #DC052D;}" +
    "h1{margin:0 0 12px;font-size:24px;} p{color:#d1d5db;line-height:1.5;}" +
    "label{display:block;font-weight:700;margin:16px 0 6px;color:#f3f4f6;font-size:14px;}" +
    "input,textarea{width:100%;box-sizing:border-box;background:#0A0A0E;color:#fff;border:1px solid #374151;border-radius:8px;padding:12px;font-size:14px;font-family:inherit;}" +
    "textarea{min-height:220px;line-height:1.45;}" +
    ".btn{display:inline-block;padding:12px 22px;border-radius:8px;font-weight:700;text-decoration:none;border:none;cursor:pointer;font-size:15px;margin-right:10px;margin-top:14px;}" +
    ".btn-ok{background:#10B981;color:#052e16;} .btn-save{background:#DC052D;color:#fff;} .btn-no{background:#374151;color:#fff;}" +
    "img.preview{max-width:340px;border-radius:10px;border:1px solid #374151;display:block;margin:14px 0;}" +
    ".badge{display:inline-block;padding:4px 10px;border-radius:6px;background:#DC052D;font-size:12px;font-weight:700;letter-spacing:1px;}" +
    "</style></head><body><div class='wrap'>" +
    bodyHtml +
    "</div></body></html>";
  return HtmlService.createHtmlOutput(html).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function escapeHtml_(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatParisNow_() {
  return Utilities.formatDate(new Date(), "Europe/Paris", "yyyy-MM-dd HH:mm:ss");
}

function findProposalRow_(sheet, postId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === String(postId).trim()) {
      return i + 2;
    }
  }
  return -1;
}

/**
 * Endpoints POST appele par GitHub Actions (authentifie par secret)
 * OU par le formulaire web de modification (authentifie par token HMAC du post)
 */
function doPost(e) {
  try {
    // Cas 1 : soumission du formulaire HTML "Modifier avant de publier"
    if (e.parameter && e.parameter.formAction) {
      return handleEditFormSubmit_(e.parameter);
    }

    const body = JSON.parse((e.postData && e.postData.contents) || "{}");
    if (!body.secret || body.secret !== getSecret_()) {
      return jsonResponse_({ ok: false, error: "Unauthorized" });
    }

    const action = body.action;
    const payload = body.payload || {};

    if (action === "get_history") {
      return jsonResponse_(handleGetHistory_());
    }
    if (action === "create_proposal") {
      return jsonResponse_(handleCreateProposal_(payload));
    }
    if (action === "log_run") {
      return jsonResponse_(handleLogRun_(payload));
    }
    if (action === "send_error") {
      return jsonResponse_(handleSendError_(payload));
    }
    return jsonResponse_({ ok: false, error: "Unknown action: " + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

/**
 * Endpoints GET pour les boutons Gmail :
 *   ?action=approve&id=POST_ID&token=HMAC
 *   ?action=edit&id=POST_ID&token=HMAC
 *   ?action=reject&id=POST_ID&token=HMAC
 */
function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    const action = p.action || "";
    const postId = p.id || "";
    const token = p.token || "";

    if (!action || !postId || token !== signPostToken_(postId)) {
      return htmlPage_("Accès refusé", "<h1>Accès non autorisé</h1><p>Lien invalide ou expiré.</p>");
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_PROPOSITIONS);
    const rowNum = findProposalRow_(sheet, postId);
    if (rowNum < 0) {
      return htmlPage_("Introuvable", "<h1>Proposition introuvable</h1><p>ID : " + escapeHtml_(postId) + "</p>");
    }

    const row = sheet.getRange(rowNum, 1, 1, 17).getValues()[0];
    const currentStatus = String(row[2] || "");

    if (action === "approve") {
      if (currentStatus === "VALIDE" || currentStatus === "PUBLIE") {
        return htmlPage_(
          "Déjà validé",
          "<h1>Déjà validé</h1><p>La publication <strong>" + escapeHtml_(postId) + "</strong> a déjà été transmise à la file Instagram (anti-doublon actif).</p>"
        );
      }
      queueForInstagram_(ss, sheet, rowNum, row);
      return htmlPage_(
        "Publication validée",
        "<span class='badge'>@BAVAROIS.ACTU</span><h1>Publication validée !</h1>" +
          "<p>Le post <strong>" + escapeHtml_(row[6]) + "</strong> a été ajouté à l'onglet <code>A_Publier</code>. Le Zap Zapier va le publier automatiquement sur <strong>@bavarois.actu</strong> d'ici quelques minutes.</p>" +
          (row[12] ? "<img class='preview' src='" + escapeHtml_(row[12]) + "' alt='Visuel'/>" : "")
      );
    }

    if (action === "reject") {
      sheet.getRange(rowNum, 3).setValue("REFUSE");
      appendHistory_(ss, row[15], row[9], row[6], row[3], "REFUSE", postId);
      return htmlPage_(
        "Proposition refusée",
        "<span class='badge'>@BAVAROIS.ACTU</span><h1>Proposition refusée</h1>" +
          "<p>Le sujet <strong>" + escapeHtml_(row[6]) + "</strong> a été archivé comme refusé et enregistré dans l'anti-doublon.</p>"
      );
    }

    if (action === "edit") {
      const selfUrl = ScriptApp.getService().getUrl();
      return htmlPage_(
        "Modifier la publication",
        "<span class='badge'>" + escapeHtml_(row[3]) + "</span>" +
          "<h1>Modifier avant de publier</h1>" +
          (row[12] ? "<img class='preview' src='" + escapeHtml_(row[12]) + "' alt='Aperçu visuel'/>" : "") +
          (row[13]
            ? "<p><a style='color:#FF4D6A' href='" + escapeHtml_(row[13]) + "' target='_blank'>Télécharger le PDF vectoriel éditable pour Canva</a></p>"
            : "") +
          "<form method='POST' action='" + escapeHtml_(selfUrl) + "'>" +
          "<input type='hidden' name='postId' value='" + escapeHtml_(postId) + "'/>" +
          "<input type='hidden' name='token' value='" + escapeHtml_(token) + "'/>" +
          "<label>URL de l'image PNG/JPG finale (1080×1350) — remplace-la si tu as modifié le visuel dans Canva :</label>" +
          "<input type='text' name='imageUrl' value='" + escapeHtml_(row[12]) + "'/>" +
          "<label>Légende Instagram (FR + hashtags) :</label>" +
          "<textarea name='caption'>" + escapeHtml_(row[8]) + "</textarea>" +
          "<button class='btn btn-ok' type='submit' name='formAction' value='save_and_publish'>Enregistrer et Publier sur Instagram</button>" +
          "<button class='btn btn-save' type='submit' name='formAction' value='save_only'>Enregistrer sans publier</button>" +
          "</form>"
      );
    }

    return htmlPage_("Action inconnue", "<h1>Action inconnue</h1>");
  } catch (err) {
    return htmlPage_("Erreur", "<h1>Erreur</h1><p>" + escapeHtml_(String(err)) + "</p>");
  }
}

function handleEditFormSubmit_(p) {
  const postId = p.postId || "";
  const token = p.token || "";
  if (!postId || token !== signPostToken_(postId)) {
    return htmlPage_("Refusé", "<h1>Jeton invalide</h1>");
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PROPOSITIONS);
  const rowNum = findProposalRow_(sheet, postId);
  if (rowNum < 0) return htmlPage_("Introuvable", "<h1>Proposition introuvable</h1>");

  if (p.caption !== undefined) sheet.getRange(rowNum, 9).setValue(p.caption);
  if (p.imageUrl !== undefined && p.imageUrl.trim()) sheet.getRange(rowNum, 13).setValue(p.imageUrl.trim());

  const updatedRow = sheet.getRange(rowNum, 1, 1, 17).getValues()[0];
  if (p.formAction === "save_and_publish") {
    const status = String(updatedRow[2] || "");
    if (status !== "VALIDE" && status !== "PUBLIE") {
      queueForInstagram_(ss, sheet, rowNum, updatedRow);
    }
    return htmlPage_(
      "Modifié et validé",
      "<span class='badge'>@BAVAROIS.ACTU</span><h1>Modifications enregistrées et publication envoyée !</h1>" +
        "<p>La ligne a été ajoutée à <code>A_Publier</code> pour publication automatique via Zapier.</p>"
    );
  }
  return htmlPage_(
    "Brouillon mis à jour",
    "<span class='badge'>@BAVAROIS.ACTU</span><h1>Modifications enregistrées</h1>" +
      "<p>La proposition reste en statut <strong>EN_ATTENTE</strong>. Rien n'a été publié.</p>"
  );
}

function queueForInstagram_(ss, propSheet, rowNum, row) {
  const pubSheet = ss.getSheetByName(SHEET_A_PUBLIER);
  propSheet.getRange(rowNum, 3).setValue("VALIDE");
  pubSheet.appendRow([
    row[0], // Post_ID
    formatParisNow_(), // Date_Validation
    row[3], // Categorie
    row[12], // Image_URL
    row[8], // Caption
    row[9], // Sources
    row[4], // Fiabilite
    "PRET_ZAPIER", // Statut_Publication
  ]);
  appendHistory_(ss, row[15], row[9], row[6], row[3], "VALIDE", row[0]);
}

function appendHistory_(ss, fingerprint, urlSource, title, category, decision, postId) {
  const hist = ss.getSheetByName(SHEET_HISTORIQUE);
  hist.appendRow([formatParisNow_(), fingerprint, urlSource, title, category, decision, postId]);
}

function handleGetHistory_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const urls = [];
  const fingerprints = [];
  const recentTitles = [];

  const hist = ss.getSheetByName(SHEET_HISTORIQUE);
  if (hist && hist.getLastRow() >= 2) {
    const start = Math.max(2, hist.getLastRow() - 250);
    const rows = hist.getRange(start, 1, hist.getLastRow() - start + 1, 7).getValues();
    rows.forEach(function (r) {
      if (r[1]) fingerprints.push(String(r[1]));
      if (r[2]) {
        String(r[2])
          .split(/\s+/)
          .forEach(function (u) {
            if (u.indexOf("http") === 0) urls.push(u);
          });
      }
      if (r[3]) recentTitles.push(String(r[3]));
    });
  }

  const props = ss.getSheetByName(SHEET_PROPOSITIONS);
  if (props && props.getLastRow() >= 2) {
    const startP = Math.max(2, props.getLastRow() - 120);
    const pRows = props.getRange(startP, 1, props.getLastRow() - startP + 1, 16).getValues();
    pRows.forEach(function (r) {
      if (r[15]) fingerprints.push(String(r[15]));
      if (r[6]) recentTitles.push(String(r[6]));
      if (r[9]) {
        String(r[9])
          .split(/\s+/)
          .forEach(function (u) {
            if (u.indexOf("http") === 0) urls.push(u);
          });
      }
    });
  }

  return { ok: true, urls: urls, fingerprints: fingerprints, recentTitles: recentTitles };
}

function handleCreateProposal_(d) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PROPOSITIONS);
  const isStory = d.formatType === "STORY_MANUAL";
  const initialStatus = isStory ? "STORY_MANUELLE" : d.autoPublish ? "VALIDE" : "EN_ATTENTE";

  const row = [
    d.postId,
    formatParisNow_(),
    initialStatus,
    d.category,
    d.reliability,
    d.clubConfirmed ? "OUI" : "NON",
    d.headline,
    d.subheadline,
    d.captionFr,
    d.sources,
    d.sourcePublishedAt,
    d.suggestedTimeCet,
    d.imagePngUrl || "",
    d.pdfCanvaUrl || "",
    d.canvaTemplateUrl || "",
    d.fingerprint || "",
    isStory ? "Story 9:16 prete (poser sticker natif dans l'app Instagram)" : d.autoPublish ? "Auto-publie (Phase 2 officiel)" : "En attente de validation Gmail",
  ];
  sheet.appendRow(row);
  const rowNum = sheet.getLastRow();

  appendHistory_(ss, d.fingerprint, d.sources, d.originalTitle || d.headline, d.category, initialStatus, d.postId);

  if (isStory) {
    sendStoryEmail_(d);
    return { ok: true, postId: d.postId, mode: "STORY_MANUAL_SENT" };
  }

  if (d.autoPublish) {
    queueForInstagram_(ss, sheet, rowNum, row);
    return { ok: true, postId: d.postId, mode: "AUTO_QUEUED" };
  }

  sendValidationEmail_(d);
  return { ok: true, postId: d.postId, mode: "AWAITING_VALIDATION" };
}

function sendStoryEmail_(d) {
  const sheetUrl = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  const htmlBody =
    '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;background:#0A0A0E;color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #262632;">' +
    '<div style="background:#DC052D;padding:18px 24px;font-weight:800;font-size:18px;letter-spacing:1px;">BAVAROIS ACTU — STORY INTERACTIVE PRÊTE (15s SUR MOBILE)</div>' +
    '<div style="padding:24px;">' +
    '<span style="display:inline-block;padding:5px 12px;border-radius:4px;background:#DC052D;color:#fff;font-weight:700;font-size:12px;">' + escapeHtml_(d.category) + "</span>" +
    '<h2 style="margin:12px 0 8px;color:#fff;font-size:22px;">' + escapeHtml_(d.headline) + "</h2>" +
    '<div style="background:#14141B;border-left:4px solid #DC052D;padding:16px;border-radius:6px;margin:16px 0;">' +
    '<div style="font-size:12px;font-weight:800;color:#FF4D6A;letter-spacing:1px;margin-bottom:8px;">STICKER À POSER DANS L\'APP INSTAGRAM</div>' +
    '<div style="font-size:15px;line-height:1.5;color:#ffffff;font-weight:600;">' + escapeHtml_(d.subheadline) + "</div>" +
    "</div>" +
    (d.imagePngUrl
      ? '<div style="text-align:center;margin:18px 0;"><img src="' + escapeHtml_(d.imagePngUrl) + '" alt="Story 1080x1920" style="max-width:300px;width:100%;border-radius:10px;border:1px solid #333;"/></div>' +
        '<div style="text-align:center;margin:16px 0;"><a href="' + escapeHtml_(d.imagePngUrl) + '" style="display:inline-block;padding:13px 22px;background:#FFFFFF;color:#0A0A0E;font-weight:800;text-decoration:none;border-radius:6px;">TÉLÉCHARGER LA STORY 1080×1920</a></div>'
      : "") +
    (d.pdfCanvaUrl ? '<p style="font-size:13px;color:#cbd5e1;">Version éditable Canva : <a href="' + escapeHtml_(d.pdfCanvaUrl) + '" style="color:#FF4D6A;">Télécharger le PDF vectoriel</a></p>' : "") +
    '<p style="font-size:12px;color:#94a3b8;margin-top:16px;">Rappel : Meta interdit la pose automatique de stickers interactifs via API. Enregistre l\'image sur ton mobile, ajoute le sticker dans la zone en pointillés, et publie en 15 secondes ! <a href="' + sheetUrl + '" style="color:#94a3b8;">Ouvrir le Google Sheet</a></p>' +
    "</div></div>";

  MailApp.sendEmail({
    to: getNotifyEmail_(),
    subject: "[Bavarois Actu • Story prête] " + d.headline,
    htmlBody: htmlBody,
  });
}

function sendValidationEmail_(d) {
  const webAppUrl = ScriptApp.getService().getUrl();
  const token = signPostToken_(d.postId);
  const approveUrl = webAppUrl + "?action=approve&id=" + encodeURIComponent(d.postId) + "&token=" + token;
  const editUrl = webAppUrl + "?action=edit&id=" + encodeURIComponent(d.postId) + "&token=" + token;
  const rejectUrl = webAppUrl + "?action=reject&id=" + encodeURIComponent(d.postId) + "&token=" + token;
  const sheetUrl = SpreadsheetApp.getActiveSpreadsheet().getUrl();

  const relColor = d.clubConfirmed ? "#10B981" : String(d.reliability).indexOf("RECOUP") >= 0 ? "#3B82F6" : "#F59E0B";
  const sourcesHtml = String(d.sources || "")
    .split(/\n+/)
    .filter(Boolean)
    .map(function (u) {
      return '<li><a href="' + escapeHtml_(u) + '" style="color:#DC052D;">' + escapeHtml_(u) + "</a></li>";
    })
    .join("");

  const htmlBody =
    '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:680px;margin:0 auto;background:#0A0A0E;color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #262632;">' +
    '<div style="background:#DC052D;padding:18px 24px;font-weight:800;font-size:18px;letter-spacing:1px;">BAVAROIS ACTU — VALIDATION INSTAGRAM (@bavarois.actu)</div>' +
    '<div style="padding:24px;">' +
    '<div style="margin-bottom:14px;">' +
    '<span style="display:inline-block;padding:5px 12px;border-radius:6px;background:#DC052D;color:#fff;font-weight:700;font-size:12px;margin-right:8px;">' + escapeHtml_(d.category) + "</span>" +
    '<span style="display:inline-block;padding:5px 12px;border-radius:6px;background:' + relColor + ';color:#0A0A0E;font-weight:800;font-size:12px;">' + escapeHtml_(d.reliability) + " (" + escapeHtml_(d.reliabilityScore || "?") + "/5)</span>" +
    "</div>" +
    '<h2 style="margin:6px 0 10px;color:#fff;font-size:22px;">' + escapeHtml_(d.headline) + "</h2>" +
    '<p style="color:#cbd5e1;font-size:14px;margin:0 0 18px;">Confirmé par le club : <strong>' + (d.clubConfirmed ? "OUI" : "NON") + "</strong> &bull; Heure proposée : <strong>" + escapeHtml_(d.suggestedTimeCet) + "</strong></p>" +
    (d.imagePngUrl
      ? '<div style="text-align:center;margin:18px 0;"><img src="' + escapeHtml_(d.imagePngUrl) + '" alt="Visuel 1080x1350" style="max-width:420px;width:100%;border-radius:10px;border:1px solid #333;"/></div>'
      : '<p style="color:#f59e0b;">Aperçu image non hébergé (vérifie MEDIA_BASE_URL).</p>') +
    '<div style="margin:18px 0;text-align:center;">' +
    '<a href="' + approveUrl + '" style="display:inline-block;padding:13px 22px;background:#10B981;color:#052e16;font-weight:800;text-decoration:none;border-radius:8px;margin:6px;">ACCEPTER &amp; PUBLIER</a>' +
    '<a href="' + editUrl + '" style="display:inline-block;padding:13px 22px;background:#FFFFFF;color:#0A0A0E;font-weight:800;text-decoration:none;border-radius:8px;margin:6px;">MODIFIER</a>' +
    '<a href="' + rejectUrl + '" style="display:inline-block;padding:13px 22px;background:#374151;color:#FFFFFF;font-weight:800;text-decoration:none;border-radius:8px;margin:6px;">REFUSER</a>' +
    "</div>" +
    '<div style="background:#14141B;border-left:4px solid #DC052D;padding:16px;border-radius:8px;margin:18px 0;">' +
    '<div style="font-size:12px;font-weight:800;color:#FF4D6A;letter-spacing:1px;margin-bottom:8px;">LÉGENDE INSTAGRAM PROPOSÉE</div>' +
    '<div style="white-space:pre-line;font-size:14px;line-height:1.5;color:#f1f5f9;">' + escapeHtml_(d.captionFr) + "</div>" +
    "</div>" +
    '<div style="font-size:13px;color:#cbd5e1;margin-top:16px;">' +
    "<strong>Sources vérifiées</strong> (date source : " + escapeHtml_(d.sourcePublishedAt) + ") :" +
    '<ul style="margin:6px 0 14px;padding-left:18px;">' + sourcesHtml + "</ul>" +
    (d.pdfCanvaUrl ? '<p>Éditer ce visuel dans Canva Gratuit : <a href="' + escapeHtml_(d.pdfCanvaUrl) + '" style="color:#FF4D6A;">Télécharger le PDF vectoriel</a> &bull; <a href="' + escapeHtml_(d.canvaTemplateUrl) + '" style="color:#FF4D6A;">Dossier modèles Canva</a></p>' : "") +
    '<p><a href="' + sheetUrl + '" style="color:#94a3b8;">Ouvrir le Google Sheet Rédaction &amp; Historique</a></p>' +
    "</div></div></div>";

  MailApp.sendEmail({
    to: getNotifyEmail_(),
    subject: "[Bavarois Actu • À valider] " + d.category + " — " + d.headline,
    htmlBody: htmlBody,
  });
}

function handleLogRun_(s) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const logs = ss.getSheetByName(SHEET_LOGS);
  logs.appendRow([
    formatParisNow_(),
    s.status || "OK",
    s.articlesScanned || 0,
    s.newCandidates || 0,
    s.proposalsCreated || 0,
    s.durationSec || 0,
    s.errorMessage || "",
  ]);
  return { ok: true };
}

function handleSendError_(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const logs = ss.getSheetByName(SHEET_LOGS);
  logs.appendRow([formatParisNow_(), "ERROR", 0, 0, 0, 0, (e.context || "") + " — " + (e.errorMessage || "")]);
  MailApp.sendEmail({
    to: getNotifyEmail_(),
    subject: "[ALERTE ERREUR • Bavarois Actu] " + (e.context || "Incident veille"),
    body:
      "Une erreur s'est produite sur l'automatisation Bavarois Actu :\n\n" +
      "Contexte : " + (e.context || "N/A") + "\n" +
      "Date : " + formatParisNow_() + " (Europe/Paris)\n\n" +
      "Détails :\n" + (e.errorMessage || "Aucun détail"),
  });
  return { ok: true };
}
