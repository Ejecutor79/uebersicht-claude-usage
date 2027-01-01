// Uso di Claude - Claude usage (Übersicht)
// Limiti 5 ore e settimanale, limiti per modello/funzione, crediti extra, previsione al ritmo attuale
// 5-hour and weekly limits, per-model/feature limits, extra credits, forecast at the current pace
// Dati: endpoint OAuth usato da Claude Code (serve Claude Code collegato: voce Portachiavi
// "Claude Code-credentials") - Data: OAuth endpoint used by Claude Code (needs Claude Code signed in)
// Cartella da copiare in Übersicht come ClaudeUsage.widget - Copy the folder into Übersicht as ClaudeUsage.widget

import { css, run } from "uebersicht";

// ---- CONFIGURAZIONE - CONFIGURATION ----
// "auto" = segue la prima lingua di macOS; se non c'è la traduzione, inglese
// "auto" = follows the first macOS language; English if there is no translation for it
// Per aggiungere una lingua basta aggiungere il suo dizionario a TXT - To add a language, add its dictionary to TXT
const LINGUA = "auto";                    // "auto" | "it" | "en"
const SOGLIE_NOTIFICHE = "50,75,90,100";  // soglie % per le notifiche, "" = nessuna - notification thresholds, "" = none
const VECCHIO_MIN = 15;                   // dati più vecchi di così: widget ingrigito - older data: widget greyed out
export const refreshFrequency = 300000;   // 5 minuti - 5 minutes (non scendere troppo - don't go too low)

// Übersicht non vede il PATH del Terminale: cerca node nei posti soliti
// Übersicht does not get the Terminal PATH: look for node in the usual places
export const command =
  `PATH=/opt/homebrew/bin:/usr/local/bin:$PATH node ClaudeUsage.widget/usage.mjs ${LINGUA} "${SOGLIE_NOTIFICHE}"`;

// Formato - Layout: "medio" = 344x164 completo - full (medium macOS widget)
//                   "piccolo" = 164x164 solo 5 ore e settimana - 5-hour and weekly only (small macOS widget)
const FORMATO = "medio";                  // "medio" | "piccolo"
const PICCOLO = FORMATO === "piccolo";

// Posizione - Position: cambia top e left (o right) - change top and left (or right)
export const className = `
  top: 20px;
  right: 20px;
  width: ${PICCOLO ? 164 : 344}px;
  min-height: 164px;
  box-sizing: border-box;
  padding: 10px 16px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  font: 12px -apple-system, "SF Pro Text", "Helvetica Neue", sans-serif;
  color: #f2f2f7;
  background: rgba(44, 48, 64, 0.55);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 26px;
`;
// ----------------------------------------

const TXT = {
  it: { loading: "Caricamento…", h5: "5 ore", week: "Settimana", resets: "azzera",
        limitAt: "limite stimato", forecast: "stima a fine finestra", dataAt: "dati delle", dataDay: "dati di",
        d: "g", h: "h", m: "min", extra: "Extra",
        names: { seven_day_sonnet: "Sonnet", seven_day_opus: "Opus", seven_day_cowork: "Cowork",
                 seven_day_omelette: "Design", seven_day_oauth_apps: "App collegate" },
        login: { titolo: "Accesso scaduto", passi: ["Apri l'app Terminale", "Scrivi questo comando e premi Invio:", "Accedi nel browser che si apre"], poi: "Il widget riparte da solo entro 5 minuti",
                 altrimenti: "Se non basta:", aggiorna: "Dati fermi. Per aggiornarli, nel Terminale:" }, azzerato: "già azzerato",
        err: "Risposta non valida", errCmd: "Errore comando", errApi: "Errore API" },
  en: { loading: "Loading…", h5: "5 hours", week: "Week", resets: "resets",
        limitAt: "limit at this pace", forecast: "projected", dataAt: "data from", dataDay: "data from",
        d: "d", h: "h", m: "min", extra: "Extra",
        names: { seven_day_sonnet: "Sonnet", seven_day_opus: "Opus", seven_day_cowork: "Cowork",
                 seven_day_omelette: "Design", seven_day_oauth_apps: "Connected apps" },
        login: { titolo: "Sign-in expired", passi: ["Open the Terminal app", "Type this command and press Return:", "Sign in in the browser that opens"], poi: "The widget restarts by itself within 5 minutes",
                 altrimenti: "If that is not enough:", aggiorna: "Not updating. To refresh, in Terminal:" }, azzerato: "already reset",
        err: "Invalid response", errCmd: "Command error", errApi: "API error" },
};
// ---- LINGUA - LANGUAGE ----
const scegli = (s) => { const c = String(s || "").replace(/[^a-z]/gi, "").slice(0, 2).toLowerCase(); return TXT[c] ? c : "en"; };
let lingua = scegli(LINGUA !== "auto" ? LINGUA : navigator.language);
if (LINGUA === "auto") {
  run("defaults read -g AppleLanguages 2>/dev/null | sed -n 2p")
    .then((o) => { if (o && o.trim()) lingua = scegli(o); }).catch(() => {});
}
const t = () => TXT[lingua];                         // testi nella lingua scelta - texts in the chosen language
const loc = () => (lingua === "it" ? "it-IT" : "en-GB");
const EXTRA = Object.keys(TXT.en.names);

export const initialState = { dati: null, errore: null, ora: null };

// Tiene gli ultimi dati validi in caso di errore - Keeps last good data on error
export const updateState = (event, prev) => {
  let j = null;
  try { j = JSON.parse(event.output); } catch (e) {}
  if (j && j.five_hour && j.seven_day) return { dati: j, errore: null, login: null, ora: Date.now() };
  let msg = t().err;
  if (event.error) msg = t().errCmd;
  else if (j && j.errore) msg = j.errore;
  else if (j && j.error) msg = (j.error.message || j.error.type || t().errApi);
  const u = j && j.login && !prev.dati && j.ultimi && j.ultimi.dati && j.ultimi.dati.five_hour && j.ultimi.dati.seven_day ? j.ultimi : null;
  return { ...prev, ...(u ? { dati: u.dati, ora: u.ora } : {}), errore: msg, login: (j && j.login) || null, claude: (j && j.claude) || "claude" };
};

const colore = (p) => (p >= 80 ? "#ff453a" : p >= 50 ? "#ff9f0a" : "#30d158");

const orario = (ms, settimana) => new Date(ms).toLocaleString(loc(), settimana
  ? { weekday: "short", hour: "2-digit", minute: "2-digit" } : { hour: "2-digit", minute: "2-digit" });

// "tra 2 h 10 min" / "tra 3 g 4 h"
const mancano = (ms) => {
  const min = Math.max(0, Math.round((ms - Date.now()) / 60000));
  const g = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  if (g) return `${g} ${t().d} ${h} ${t().h}`;
  if (h) return `${h} ${t().h} ${m} ${t().m}`;
  return `${m} ${t().m}`;
};

// Quota di finestra già trascorsa (0-1) - Share of the window already elapsed (0-1)
const trascorso = (iso, ore) => {
  if (!iso) return null;
  const rimasto = (new Date(iso).getTime() - Date.now()) / 3600000;
  return Math.min(1, Math.max(0, 1 - rimasto / ore));
};

// Previsione lineare dal ritmo medio della finestra - Linear forecast from the window's average pace
const previsione = (p, iso, ore) => {
  const e = trascorso(iso, ore);
  if (e === null || e < 0.03 || !p) return null;
  const prevista = p / e;
  if (prevista < 100) return { prevista: Math.round(prevista) };
  const inizio = new Date(iso).getTime() - ore * 3600000;
  return { limite: inizio + (100 / prevista) * ore * 3600000 };   // quando arriva al 100% - when it hits 100%
};

const Barra = ({ p, e, alta = 4 }) => (
  <div className={css`position: relative; border-radius: 2px; background: rgba(255,255,255,0.15); overflow: hidden;`}
       style={{ height: alta }}>
    <div style={{ width: Math.min(100, p) + "%", height: "100%", background: colore(p), borderRadius: 2 }} />
    {e !== null && e !== undefined && (
      <div style={{ position: "absolute", top: 0, left: e * 100 + "%", width: 2, height: "100%", background: "rgba(255,255,255,0.8)" }} />
    )}
  </div>
);

const Principale = ({ titolo, w, ore, settimana, fermo }) => {
  const p = Math.round(w.utilization || 0);
  const reset = w.resets_at ? new Date(w.resets_at).getTime() : null;
  const prev = fermo || (reset && reset <= Date.now()) ? null : previsione(w.utilization, w.resets_at, ore);
  return (
    <div className={css`flex: 1; min-width: 0;`}>
      <div className={css`display: flex; justify-content: space-between; align-items: baseline;`}>
        <span className={css`opacity: 0.8;`}>{titolo}</span>
        <span className={css`font-size: 17px; font-weight: 600;`}>{p}%</span>
      </div>
      <div className={css`margin: 4px 0 3px;`}><Barra p={p} e={trascorso(w.resets_at, ore)} /></div>
      {reset && (
        <div className={css`color: #aeaeb2; font-size: 11px; white-space: nowrap;`}>
          {reset <= Date.now() ? t().azzerato : PICCOLO ? `${t().resets} ${orario(reset, settimana)}` : `${t().resets} ${orario(reset, settimana)} · ${mancano(reset)}`}
        </div>
      )}
      {prev && !PICCOLO && (
        <div className={css`font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}
             style={{ color: prev.limite ? "#ff9f0a" : "#8e8e93" }}>
          {prev.limite ? `${t().limitAt} ${orario(prev.limite, settimana)}` : `${t().forecast} ~${prev.prevista}%`}
        </div>
      )}
    </div>
  );
};

const Mini = ({ nome, p, nota }) => (
  <div className={css`min-width: 0;`}>
    <div className={css`display: flex; justify-content: space-between; font-size: 11px; color: #d1d1d6;`}>
      <span className={css`white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>{nome}{nota ? ` ${nota}` : ""}</span>
      <span>{Math.round(p)}%</span>
    </div>
    <div className={css`margin-top: 2px;`}><Barra p={p} alta={3} /></div>
  </div>
);

// Crediti: importi in centesimi (come li riportano i client della community) - amounts in cents (as community clients report)
const soldi = (c, valuta) => (c == null ? "" :
  (c / 100).toLocaleString(loc(), { style: "currency", currency: valuta || "USD", currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }));

// Accesso scaduto: passi da fare, al posto dei dati - Sign-in expired: what to do, instead of the data
// tipo "usa": basta usare Claude Code, che rinnova il token - just use Claude Code, it renews its token
// altrimenti serve un nuovo login - otherwise a new sign-in is needed
const Login = ({ tipo, claude }) => {
  const l = t().login, usa = tipo === "usa";
  const Comando = ({ c }) => <div className={css`margin: 2px 0 2px 14px; padding: 2px 8px; border-radius: 6px; background: rgba(0,0,0,0.4); font: 12px Menlo, monospace; color: #fff; width: fit-content; -webkit-user-select: text;`}>{c}</div>;
  return (
    <div>
      <div className={css`font-weight: 600; color: #ff9f0a; margin-bottom: 4px;`}>Claude · {l.titolo}</div>
      {(usa ? [l.passi[0], l.passi[1], l.altrimenti] : l.passi).map((p, i) => (
        <div key={i} className={css`line-height: 17px;`}>
          {i + 1}. {p}
          {i === 1 && <Comando c={claude + (usa ? " -p hi" : " auth login")} />}
          {i === 2 && usa && <Comando c={claude + " auth login"} />}
        </div>
      ))}
      {!PICCOLO && <div className={css`margin-top: 4px; font-size: 11px; color: #aeaeb2;`}>{l.poi}</div>}
    </div>
  );
};

export const render = ({ dati, errore, login, claude, ora }) => {
  if (login && !dati) return <Login tipo={login} claude={claude} />;
  if (!dati) {
    return (
      <div>
        <div className={css`font-weight: 600;`}>Claude</div>
        <div className={css`opacity: 0.7; margin-top: 6px;`}>{errore || t().loading}</div>
      </div>
    );
  }
  const vecchio = !!login || Date.now() - ora > VECCHIO_MIN * 60000;
  const oggi = new Date(ora).toDateString() === new Date().toDateString();
  const mini = EXTRA.filter((k) => dati[k] && typeof dati[k].utilization === "number")
    .map((k) => ({ nome: t().names[k], p: dati[k].utilization }));
  const x = dati.extra_usage;
  if (x && x.is_enabled) {
    const p = typeof x.utilization === "number" ? x.utilization
      : x.monthly_limit ? (100 * (x.used_credits || 0)) / x.monthly_limit : 0;
    mini.push({ nome: t().extra, p, nota: x.monthly_limit ? `${soldi(x.used_credits, x.currency)}/${soldi(x.monthly_limit, x.currency)}` : "" });
  }
  return (
    <div>
    <div style={{ opacity: vecchio ? 0.55 : 1, filter: vecchio ? "grayscale(1)" : "none" }}>
      <div className={css`display: flex; justify-content: space-between; align-items: baseline; font-weight: 600;`}>
        <span>Claude</span>
        <span className={css`font-weight: 400; font-size: 10px; opacity: 0.6;`}>
          {errore && !login && <span title={errore} className={css`color: #ff9f0a; opacity: 1; margin-right: 4px;`}>⚠︎</span>}
          {vecchio ? `${oggi ? t().dataAt : t().dataDay} ` : ""}{new Date(ora).toLocaleString(loc(), { ...(oggi ? {} : { weekday: "short" }), hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
      <div className={css`display: flex; gap: ${PICCOLO ? 8 : 16}px; margin-top: 6px;`} style={{ flexDirection: PICCOLO ? "column" : "row" }}>
        <Principale titolo={t().h5} w={dati.five_hour} ore={5} fermo={!!login} />
        <Principale titolo={t().week} w={dati.seven_day} ore={168} settimana fermo={!!login} />
      </div>
      {mini.length > 0 && !PICCOLO && (
        <div className={css`display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; margin-top: 9px; padding-top: 7px; border-top: 1px solid rgba(255,255,255,0.14);`}>
          {mini.map((m) => <Mini key={m.nome} {...m} />)}
        </div>
      )}
    </div>
    {login && (
      <div className={css`margin-top: 8px; font-size: 11px; color: #d1d1d6; white-space: ${PICCOLO ? "normal" : "nowrap"};`}>
        {!PICCOLO && <div className={css`margin-bottom: 3px;`}>{t().login.aggiorna}</div>}
        <span className={css`padding: 2px 6px; border-radius: 5px; background: rgba(0,0,0,0.4); font: 11px Menlo, monospace; color: #fff; -webkit-user-select: text;`}>{claude}{login === "usa" ? " -p hi" : " auth login"}</span>
      </div>
    )}
    </div>
  );
};
