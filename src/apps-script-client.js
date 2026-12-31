/**
 * Client HTTP leger vers la Web App Google Apps Script (0 EUR/mois)
 * qui pilote Google Sheets (Propositions, A_Publier, Historique, Logs)
 * et envoie les emails Gmail de validation avec boutons Accepter / Modifier / Refuser.
 */

function getConfig() {
  const url = process.env.APPS_SCRIPT_URL;
  const secret = process.env.APPS_SCRIPT_SECRET;
  if (!url || !secret) {
    return null;
  }
  return { url, secret };
}

export function isAppsScriptConfigured() {
  return Boolean(getConfig());
}

async function postAction(action, payload = {}) {
  const cfg = getConfig();
  if (!cfg) {
    throw new Error("APPS_SCRIPT_URL ou APPS_SCRIPT_SECRET non configure.");
  }
  const res = await fetch(cfg.url, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      secret: cfg.secret,
      action,
      payload,
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Apps Script HTTP ${res.status}: ${text.slice(0, 250)}`);
  }
  try {
    const json = JSON.parse(text);
    if (json.ok === false) {
      throw new Error(`Apps Script error: ${json.error || text}`);
    }
    return json;
  } catch (err) {
    if (err.message.startsWith("Apps Script error:")) throw err;
    throw new Error(`Apps Script non-JSON response: ${text.slice(0, 250)}`);
  }
}

export async function fetchHistory() {
  if (!isAppsScriptConfigured()) {
    return { urls: [], fingerprints: [], recentTitles: [] };
  }
  const data = await postAction("get_history", {});
  return {
    urls: data.urls || [],
    fingerprints: data.fingerprints || [],
    recentTitles: data.recentTitles || [],
  };
}

export async function submitProposal(proposal) {
  return postAction("create_proposal", proposal);
}

export async function logRun(stats) {
  if (!isAppsScriptConfigured()) return { skipped: true };
  return postAction("log_run", stats);
}

export async function sendErrorAlert(context, errorMessage) {
  if (!isAppsScriptConfigured()) return { skipped: true };
  return postAction("send_error", {
    context,
    errorMessage: String(errorMessage).slice(0, 1500),
    timestamp: new Date().toISOString(),
  });
}
