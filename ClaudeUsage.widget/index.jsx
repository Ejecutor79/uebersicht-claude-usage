// Uso di Claude - Claude usage (Übersicht)
// Limiti 5 ore e settimanale, limiti per modello/funzione, crediti extra, previsione al ritmo attuale
// 5-hour and weekly limits, per-model/feature limits, extra credits, forecast at the current pace
// Dati: endpoint OAuth usato da Claude Code (serve Claude Code collegato: voce Portachiavi
// "Claude Code-credentials") - Data: OAuth endpoint used by Claude Code (needs Claude Code signed in)
// Cartella da copiare in Übersicht come ClaudeUsage.widget - Copy the folder into Übersicht as ClaudeUsage.widget

import { css } from "uebersicht";

// ---- CONFIGURAZIONE - CONFIGURATION ----
const LANG = "en";                        // "it" | "en"
const SOGLIE_NOTIFICHE = "50,75,90,100";  // soglie % per le notifiche, "" = nessuna - notification thresholds, "" = none
const VECCHIO_MIN = 15;                   // dati più vecchi di così: widget ingrigito - older data: widget greyed out
export const refreshFrequency = 300000;   // 5 minuti - 5 minutes (non scendere troppo - don't go too low)

// Übersicht non vede il PATH del Terminale: cerca node nei posti soliti
// Übersicht does not get the Terminal PATH: look for node in the usual places
export const command =
  `PATH=/opt/homebrew/bin:/usr/local/bin:$PATH node ClaudeUsage.widget/usage.mjs ${LANG} "${SOGLIE_NOTIFICHE}"`;

// Posizione e misure (widget medio di macOS 344x164) - Position and size (macOS medium widget)
export const className = `
  top: 20px;
  right: 20px;
  width: 344px;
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
        limitAt: "limite stimato", forecast: "stima a fine finestra", dataAt: "dati delle",
        d: "g", h: "h", m: "min", extra: "Extra",
        names: { seven_day_sonnet: "Sonnet", seven_day_opus: "Opus", seven_day_cowork: "Cowork",
                 seven_day_omelette: "Design", seven_day_oauth_apps: "App collegate" },
        err: "Risposta non valida", errCmd: "Errore comando", errApi: "Errore API" },
  en: { loading: "Loading…", h5: "5 hours", week: "Week", resets: "resets",
        limitAt: "limit at this pace", forecast: "projected", dataAt: "data from",
        d: "d", h: "h", m: "min", extra: "Extra",
        names: { seven_day_sonnet: "Sonnet", seven_day_opus: "Opus", seven_day_cowork: "Cowork",
                 seven_day_omelette: "Design", seven_day_oauth_apps: "Connected apps" },
        err: "Invalid response", errCmd: "Command error", errApi: "API error" },
};
const T = TXT[LANG] || TXT.en;
const LOC = LANG === "it" ? "it-IT" : "en-GB";
const EXTRA = Object.keys(T.names);

export const initialState = { dati: null, errore: null, ora: null };

// Tiene gli ultimi dati validi in caso di errore - Keeps last good data on error
export const updateState = (event, prev) => {
  let j = null;
  try { j = JSON.parse(event.output); } catch (e) {}
  if (j && j.five_hour && j.seven_day) return { dati: j, errore: null, ora: Date.now() };
  let msg = T.err;
  if (event.error) msg = T.errCmd;
  else if (j && j.errore) msg = j.errore;
  else if (j && j.error) msg = (j.error.message || j.error.type || T.errApi);
  return { ...prev, errore: msg };
};

const colore = (p) => (p >= 80 ? "#ff453a" : p >= 50 ? "#ff9f0a" : "#30d158");

const orario = (ms, settimana) => new Date(ms).toLocaleString(LOC, settimana
  ? { weekday: "short", hour: "2-digit", minute: "2-digit" } : { hour: "2-digit", minute: "2-digit" });

// "tra 2 h 10 min" / "tra 3 g 4 h"
const mancano = (ms) => {
  const min = Math.max(0, Math.round((ms - Date.now()) / 60000));
  const g = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  if (g) return `${g} ${T.d} ${h} ${T.h}`;
  if (h) return `${h} ${T.h} ${m} ${T.m}`;
  return `${m} ${T.m}`;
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

const Principale = ({ titolo, w, ore, settimana }) => {
  const p = Math.round(w.utilization || 0);
  const reset = w.resets_at ? new Date(w.resets_at).getTime() : null;
  const prev = previsione(w.utilization, w.resets_at, ore);
  return (
    <div className={css`flex: 1; min-width: 0;`}>
      <div className={css`display: flex; justify-content: space-between; align-items: baseline;`}>
        <span className={css`opacity: 0.8;`}>{titolo}</span>
        <span className={css`font-size: 17px; font-weight: 600;`}>{p}%</span>
      </div>
      <div className={css`margin: 4px 0 3px;`}><Barra p={p} e={trascorso(w.resets_at, ore)} /></div>
      {reset && (
        <div className={css`color: #aeaeb2; font-size: 11px; white-space: nowrap;`}>
          {T.resets} {orario(reset, settimana)} · {mancano(reset)}
        </div>
      )}
      {prev && (
        <div className={css`font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}
             style={{ color: prev.limite ? "#ff9f0a" : "#8e8e93" }}>
          {prev.limite ? `${T.limitAt} ${orario(prev.limite, settimana)}` : `${T.forecast} ~${prev.prevista}%`}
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
  (c / 100).toLocaleString(LOC, { style: "currency", currency: valuta || "USD", currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }));

export const render = ({ dati, errore, ora }) => {
  if (!dati) {
    return (
      <div>
        <div className={css`font-weight: 600;`}>Claude</div>
        <div className={css`opacity: 0.7; margin-top: 6px;`}>{errore || T.loading}</div>
      </div>
    );
  }
  const vecchio = Date.now() - ora > VECCHIO_MIN * 60000;
  const mini = EXTRA.filter((k) => dati[k] && typeof dati[k].utilization === "number")
    .map((k) => ({ nome: T.names[k], p: dati[k].utilization }));
  const x = dati.extra_usage;
  if (x && x.is_enabled) {
    const p = typeof x.utilization === "number" ? x.utilization
      : x.monthly_limit ? (100 * (x.used_credits || 0)) / x.monthly_limit : 0;
    mini.push({ nome: T.extra, p, nota: x.monthly_limit ? `${soldi(x.used_credits, x.currency)}/${soldi(x.monthly_limit, x.currency)}` : "" });
  }
  return (
    <div style={{ opacity: vecchio ? 0.55 : 1, filter: vecchio ? "grayscale(1)" : "none" }}>
      <div className={css`display: flex; justify-content: space-between; align-items: baseline; font-weight: 600;`}>
        <span>Claude</span>
        <span className={css`font-weight: 400; font-size: 10px; opacity: 0.6;`}>
          {errore && <span title={errore} className={css`color: #ff9f0a; opacity: 1; margin-right: 4px;`}>⚠︎</span>}
          {vecchio ? `${T.dataAt} ` : ""}{new Date(ora).toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
      <div className={css`display: flex; gap: 16px; margin-top: 6px;`}>
        <Principale titolo={T.h5} w={dati.five_hour} ore={5} />
        <Principale titolo={T.week} w={dati.seven_day} ore={168} settimana />
      </div>
      {mini.length > 0 && (
        <div className={css`display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; margin-top: 9px; padding-top: 7px; border-top: 1px solid rgba(255,255,255,0.14);`}>
          {mini.map((m) => <Mini key={m.nome} {...m} />)}
        </div>
      )}
    </div>
  );
};
