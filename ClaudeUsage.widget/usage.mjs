#!/usr/bin/env node
// usage.mjs — dati uso Claude per il widget Übersicht - Claude usage data for the Übersicht widget
// Legge i limiti dall'endpoint OAuth usato da Claude Code. SOLA LETTURA: legge il token dal Portachiavi,
// non lo rinnova e non scrive nulla nelle credenziali di Claude Code.
// Reads the limits from the OAuth usage endpoint used by Claude Code. READ-ONLY: it only reads the token
// from the Keychain, never refreshes it and never writes to Claude Code's credentials.
// Manda una notifica di macOS alle soglie - Sends a macOS notification at thresholds
// Stampa sempre un JSON: i dati dell'endpoint oppure {"errore": "..."}
// Always prints JSON: the endpoint data or {"errore": "..."}
// Uso - Usage: node usage.mjs [auto|it|en] [soglie, es. 50,75,90,100 | "" = no notifications]

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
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
// Percorso completo di claude: ~/.local/bin spesso non è nel PATH del Terminale
// Full path to claude: ~/.local/bin is often not in the Terminal's PATH
const CLAUDE = [[join(homedir(), ".local/bin/claude"), "~/.local/bin/claude"],
  ["/opt/homebrew/bin/claude", "/opt/homebrew/bin/claude"], ["/usr/local/bin/claude", "/usr/local/bin/claude"]]
  .find(([f]) => existsSync(f))?.[1] || "claude";

const ERRORI = {
  it: { signIn: `Accesso scaduto: apri il Terminale e lancia ${CLAUDE} -p hi oppure ${CLAUDE} auth login`, read: "Lettura uso",
        notFound: "Token Claude Code non trovato", invalid: "Credenziali Claude Code non valide", api: "API uso" },
  en: { signIn: `Sign-in expired: open Terminal and run ${CLAUDE} -p hi or ${CLAUDE} auth login`, read: "Reading usage",
        notFound: "Claude Code token not found", invalid: "Invalid Claude Code credentials", api: "Usage API" },
};
const E = () => ERRORI[LINGUA] || ERRORI.en;
const SOGLIE = (process.argv[3] ?? "50,75,90,100").split(",").map(Number).filter((n) => n > 0);
const FILE_NOTIFICHE = join(dirname(fileURLToPath(import.meta.url)), ".notifiche.json");

// Ultimi dati validi, da mostrare in grigio ad accesso scaduto (solo percentuali e orari, nessuna credenziale)
// Last good data, shown greyed out when the sign-in has expired (percentages and times only, no credentials)
const CARTELLA_ULTIMI = join(homedir(), "Library", "Caches", "ClaudeUsage.widget");
const FILE_ULTIMI = join(CARTELLA_ULTIMI, "ultimi.json");
const ultimi = () => { try { return JSON.parse(readFileSync(FILE_ULTIMI, "utf8")); } catch (e) { return null; } };
const salvaUltimi = (j) => {
  const dati = {};
  for (const k of Object.keys(j)) {
    const w = j[k];
    if (w && typeof w.utilization === "number" && "resets_at" in w) dati[k] = { utilization: w.utilization, resets_at: w.resets_at };
  }
  try { mkdirSync(CARTELLA_ULTIMI, { recursive: true }); writeFileSync(FILE_ULTIMI, JSON.stringify({ ora: Date.now(), dati })); } catch (e) {}
};

const SERVIZIO = "Claude Code-credentials";
const URL_USO  = "https://api.anthropic.com/api/oauth/usage";

const esci = (o) => { if (o.login) o.claude = CLAUDE; process.stdout.write(JSON.stringify(o)); process.exit(0); };

// Errore leggibile con la causa di rete (es. ENOTFOUND, ECONNRESET) - Readable error with network cause
const dettaglio = (e) => {
  const c = e && e.cause;
  const cod = c && (c.code || c.errno || c.name);
  return cod ? `${e.message} (${cod}${c.hostname ? " " + c.hostname : ""})` : (e && e.message) || String(e);
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// Solo lettura del Portachiavi - Keychain read only
function leggi() {
  const json = execFileSync("/usr/bin/security",
    ["find-generic-password", "-s", SERVIZIO, "-w"], { encoding: "utf8" }).trim();
  return JSON.parse(json);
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
  let cred;
  try { cred = leggi(); } catch (e) { esci({ errore: E().notFound, login: true }); }
  const o = cred.claudeAiOauth;
  if (!o || !o.accessToken) esci({ errore: E().invalid, login: true });

  // Token scaduto: non lo rinnoviamo, lo rinnova Claude Code quando lo usi - Expired: Claude Code renews it when used
  if (o.expiresAt && o.expiresAt <= Date.now()) esci({ errore: E().signIn, login: "usa", ultimi: ultimi() });

  const r = await uso(o.accessToken);
  if (r.status === 401) esci({ errore: E().signIn, login: true, ultimi: ultimi() });
  const t = await r.text();
  if (!r.ok) esci({ errore: `${E().api}: HTTP ${r.status}` });

  const j = JSON.parse(t);
  j.token_scade = o.expiresAt || null;
  controllaSoglie(j);
  salvaUltimi(j);
  esci(j);
} catch (e) {
  esci({ errore: dettaglio(e) });
}
