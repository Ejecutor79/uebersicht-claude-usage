#!/usr/bin/env node
// usage.mjs — dati uso Claude per il widget Übersicht - Claude usage data for the Übersicht widget
// Legge i limiti dall'endpoint OAuth usato da Claude Code e tiene vivo il token di Claude Code
// Reads the limits from the OAuth usage endpoint used by Claude Code and keeps its token alive
// Manda una notifica di macOS alle soglie - Sends a macOS notification at thresholds
// Stampa sempre un JSON: i dati dell'endpoint oppure {"errore": "..."}
// Always prints JSON: the endpoint data or {"errore": "..."}
// Uso - Usage: node usage.mjs [auto|it|en] [soglie, es. 50,75,90,100 | "" = no notifications]

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// "auto" = prima lingua di macOS; tutto ciò che non è italiano diventa inglese - anything not Italian becomes English
function linguaDi(a) {
  if (a && a !== "auto") return a === "it" ? "it" : "en";
  try {
    const o = execFileSync("/usr/bin/defaults", ["read", "-g", "AppleLanguages"], { encoding: "utf8" });
    return /^\s*\(?\s*"?it/i.test(o.split("\n").slice(1).join("\n")) ? "it" : "en";
  } catch (e) { return "en"; }
}
const LINGUA = linguaDi(process.argv[2]);
const ERRORI = {
  it: { noRefresh: "Manca il refresh token: rifai l'accesso in Claude Code", renew: "Rinnovo token",
        noToken: "risposta senza token", read: "Lettura uso", notFound: "Token Claude Code non trovato",
        invalid: "Credenziali Claude Code non valide", api: "API uso" },
  en: { noRefresh: "No refresh token: sign in to Claude Code again", renew: "Token renewal",
        noToken: "response without token", read: "Reading usage", notFound: "Claude Code token not found",
        invalid: "Invalid Claude Code credentials", api: "Usage API" },
};
const E = () => ERRORI[LINGUA] || ERRORI.en;
const SOGLIE = (process.argv[3] ?? "50,75,90,100").split(",").map(Number).filter((n) => n > 0);
const FILE_NOTIFICHE = join(dirname(fileURLToPath(import.meta.url)), ".notifiche.json");

const SERVIZIO   = "Claude Code-credentials";
const CLIENT_ID  = "9d1c250a-e61b-44d9-88ed-5944d1962f5e";
const URL_TOKEN  = [
  "https://platform.claude.com/v1/oauth/token",
  "https://console.anthropic.com/v1/oauth/token",
];
const URL_USO    = "https://api.anthropic.com/api/oauth/usage";
const MARGINE_MS = 60 * 60 * 1000; // rinnova se scade entro un'ora

const esci = (o) => { process.stdout.write(JSON.stringify(o)); process.exit(0); };

// Errore leggibile con la causa di rete (es. ENOTFOUND, ECONNRESET) - Readable error with network cause
const dettaglio = (e) => {
  const c = e && e.cause;
  const cod = c && (c.code || c.errno || c.name);
  return cod ? `${e.message} (${cod}${c.hostname ? " " + c.hostname : ""})` : (e && e.message) || String(e);
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

function leggi() {
  const json = execFileSync("/usr/bin/security",
    ["find-generic-password", "-s", SERVIZIO, "-w"], { encoding: "utf8" }).trim();
  const attr = execFileSync("/usr/bin/security",
    ["find-generic-password", "-s", SERVIZIO], { encoding: "utf8" });
  const m = attr.match(/"acct"<blob>="([^"]*)"/);
  return { cred: JSON.parse(json), account: m ? m[1] : process.env.USER };
}

function scrivi(account, cred) {
  execFileSync("/usr/bin/security",
    ["add-generic-password", "-U", "-a", account, "-s", SERVIZIO, "-w", JSON.stringify(cred)]);
}

async function rinnova(o) {
  if (!o.refreshToken) throw new Error(E().noRefresh);
  let ultimo = "";
  for (const url of URL_TOKEN) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grant_type: "refresh_token", refresh_token: o.refreshToken, client_id: CLIENT_ID }),
        signal: AbortSignal.timeout(15000),
      });
      const t = await r.text();
      if (!r.ok) { ultimo = `${E().renew}: HTTP ${r.status}`; continue; }
      const j = JSON.parse(t);
      if (!j.access_token) { ultimo = `${E().renew}: ${E().noToken}`; continue; }
      o.accessToken = j.access_token;
      if (j.refresh_token) o.refreshToken = j.refresh_token;
      if (j.expires_in) o.expiresAt = Date.now() + j.expires_in * 1000;
      if (j.scope) o.scopes = j.scope.split(" ");
      return;
    } catch (e) {
      ultimo = `${E().renew}: ` + dettaglio(e);
    }
  }
  throw new Error(ultimo);
}

const usoUna = (tok) => fetch(URL_USO, {
  headers: {
    "Authorization": `Bearer ${tok}`,
    "anthropic-beta": "oauth-2025-04-20",
    "Content-Type": "application/json",
  },
  signal: AbortSignal.timeout(15000),
});

// Tre tentativi a 3 s di distanza sugli errori di rete - Three attempts, 3 s apart, on network errors
async function uso(tok) {
  let err;
  for (let i = 0; i < 3; i++) {
    try { return await usoUna(tok); } catch (e) { err = e; await pausa(3000); }
  }
  throw new Error(`${E().read}: ` + dettaglio(err));
}

// ---- Notifiche alle soglie - Threshold notifications ----
// Una sola notifica per soglia e per finestra; si azzera quando cambia resets_at.
// One notification per threshold and window; reset when resets_at changes.
const NOMI = {
  it: { five_hour: "limite 5 ore", seven_day: "limite settimanale", seven_day_sonnet: "settimana Sonnet",
        seven_day_opus: "settimana Opus", seven_day_cowork: "settimana Cowork",
        seven_day_omelette: "settimana Claude Design", seven_day_oauth_apps: "settimana app collegate" },
  en: { five_hour: "5-hour limit", seven_day: "weekly limit", seven_day_sonnet: "weekly Sonnet",
        seven_day_opus: "weekly Opus", seven_day_cowork: "weekly Cowork",
        seven_day_omelette: "weekly Claude Design", seven_day_oauth_apps: "weekly connected apps" },
};

function notifica(titolo, testo) {
  try {
    execFileSync("/usr/bin/osascript", ["-e",
      `display notification ${JSON.stringify(testo)} with title ${JSON.stringify(titolo)}`]);
  } catch (e) { /* notifiche non disponibili - notifications unavailable */ }
}

function controllaSoglie(j) {
  if (!SOGLIE.length) return;
  let st = {};
  try { st = JSON.parse(readFileSync(FILE_NOTIFICHE, "utf8")); } catch (e) {}
  let cambiato = false;
  for (const k of Object.keys(NOMI.it)) {
    const w = j[k];
    if (!w || typeof w.utilization !== "number") continue;
    const reg = st[k] && st[k].resets_at === w.resets_at ? st[k] : { resets_at: w.resets_at, fatte: [] };
    const nuove = SOGLIE.filter((s) => w.utilization >= s && !reg.fatte.includes(s));
    if (nuove.length && st[k]) {            // niente notifiche al primo avvio - none on first run
      const s = Math.max(...nuove);
      const quando = w.resets_at ? new Date(w.resets_at).toLocaleString(LINGUA === "it" ? "it-IT" : "en-GB",
        { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "";
      notifica("Claude", LINGUA === "it"
        ? `${NOMI.it[k]} al ${Math.round(w.utilization)}% (soglia ${s}%)${quando ? " · azzera " + quando : ""}`
        : `${NOMI.en[k]} at ${Math.round(w.utilization)}% (threshold ${s}%)${quando ? " · resets " + quando : ""}`);
    }
    if (nuove.length || !st[k] || st[k].resets_at !== w.resets_at) {
      reg.fatte = [...new Set([...reg.fatte, ...nuove])];
      st[k] = reg; cambiato = true;
    }
  }
  if (cambiato) { try { writeFileSync(FILE_NOTIFICHE, JSON.stringify(st)); } catch (e) {} }
}

try {
  let lettura;
  try { lettura = leggi(); } catch (e) { esci({ errore: E().notFound }); }
  const { cred, account } = lettura;
  const o = cred.claudeAiOauth;
  if (!o || !o.accessToken) esci({ errore: E().invalid });

  let rinnovato = false;
  if (!o.expiresAt || o.expiresAt - Date.now() < MARGINE_MS) {
    await rinnova(o); scrivi(account, cred); rinnovato = true;
  }

  let r = await uso(o.accessToken);
  if (r.status === 401 && !rinnovato) {
    await rinnova(o); scrivi(account, cred); rinnovato = true;
    r = await uso(o.accessToken);
  }
  const t = await r.text();
  if (!r.ok) esci({ errore: `${E().api}: HTTP ${r.status}` });

  const j = JSON.parse(t);
  j.token_scade = o.expiresAt || null;
  j.token_rinnovato = rinnovato;
  controllaSoglie(j);
  esci(j);
} catch (e) {
  esci({ errore: dettaglio(e) });
}
