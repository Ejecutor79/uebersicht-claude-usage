# Claude Usage — Übersicht widget

Your Claude plan limits on the macOS desktop, the same numbers you see in *Settings → Usage*.
*I limiti del tuo piano Claude sulla scrivania di macOS. [Istruzioni in italiano più sotto](#italiano).*

![screenshot](screenshot.png)

- **5-hour** and **weekly** usage with reset time and countdown
- a white tick on each bar showing how much of the window has already passed: if the colored bar is ahead of the tick, you are using it faster than the window elapses
- **forecast at the current pace**: projected % at reset, or the estimated time you will hit 100%
- extra bars shown **only when your plan reports them**: Sonnet, Opus, Cowork, Claude Design, connected apps, **extra credits** (spent / monthly limit)
- **macOS notifications** when a limit crosses 50 / 75 / 90 / 100 % (configurable, once per threshold and window)
- greyed out when data is older than 15 minutes; ⚠ with the error on hover if the last refresh failed
- **English or Italian, automatically** from the macOS language (any other language falls back to English)
- **two layouts**: medium (344×164, everything) or small (164×164, only 5-hour and weekly, minimalist)

## How it works
The widget reads the usage endpoint used by Claude Code (`https://api.anthropic.com/api/oauth/usage`) with the Claude Code sign-in already stored in your macOS Keychain (item `Claude Code-credentials`). No API key, no browser cookie.
**It only reads the token: it never refreshes it and never writes to the Keychain**, so it cannot log you out of Claude Code. Claude Code renews its own token when you use it; the token lasts about 8 hours, so if you have not used Claude Code for a while the widget keeps the **last known numbers, greyed out** with the time they were read, and shows the Terminal command to refresh them: `claude -p hi` (sends a tiny message, which makes Claude Code renew its token) or, if that is not enough, `claude auth login`. The widget finds where `claude` is installed and shows the full path (for example `~/.local/bin/claude -p hi`), so the command works even if that folder is not in the Terminal's `PATH`. The last numbers are kept in `~/Library/Caches/ClaudeUsage.widget/ultimi.json` (percentages and reset times only, no credentials); if there are none yet, the widget shows the steps to sign in.

> The endpoint is not officially documented and may change. The extra bars appear only if the response contains them. Not affiliated with Anthropic.

## Setup

### 1. Requirements
- macOS with [Übersicht](http://tracesof.net/uebersicht/)
- [Node.js](https://nodejs.org) 18 or later (`node --version`; Homebrew: `brew install node`)
- [Claude Code](https://docs.claude.com/en/docs/claude-code) installed and **signed in with your Claude subscription** (run `claude` once and log in). Signing in with an API key is not enough: the usage limits belong to Pro / Max / Team plans.

### 2. Install
Download the repository (green **Code** button → *Download ZIP*), unzip it and move the `ClaudeUsage.widget` folder into the Übersicht widgets folder (Übersicht menu → *Open Widgets Folder*):
```
~/Library/Application Support/Übersicht/widgets/ClaudeUsage.widget
```
The folder name must stay `ClaudeUsage.widget` (the command refers to it).

### 3. First run
- macOS asks whether **node may access the Keychain item "Claude Code-credentials"**: choose **Always Allow** (otherwise it asks at every refresh).
- The first time a threshold is crossed, macOS may ask to allow notifications from **Script Editor** (notifications are sent with `osascript`): allow them in *System Settings → Notifications*.

### 4. Settings
At the top of `index.jsx`:

| Setting | Default | Meaning |
|---|---|---|
| `LINGUA` | `"auto"` | `"auto"` follows the first macOS language (Italian → Italian, anything else → English), or force `"it"` / `"en"`. Widget, notifications and error messages |
| `FORMATO` | `"medio"` | `"medio"` = medium 344×164 with everything; `"piccolo"` = small 164×164, only 5-hour and weekly |
| `SOGLIE_NOTIFICHE` | `"50,75,90,100"` | notification thresholds in %; `""` turns notifications off |
| `VECCHIO_MIN` | `15` | minutes after which the data is shown greyed out |
| `refreshFrequency` | `300000` | refresh interval in ms (5 min; please don't go much lower) |
| `className` → `top`, `right`/`left` | top-right | position on the desktop |

### Troubleshooting
Run the data script by hand from the widgets folder:
```bash
cd "$HOME/Library/Application Support/Übersicht/widgets"
node ClaudeUsage.widget/usage.mjs auto ""
```
- `Claude Code token not found`: sign in to Claude Code (`claude auth login` in Terminal).
- Greyed-out numbers with *"Not updating"*, or `Sign-in expired`: open Terminal and run `claude -p hi` (Claude Code renews its token; it uses a tiny bit of your plan), or sign in again with `claude auth login`. Signing in to the Claude app or website does not count: the widget uses the Claude Code sign-in. If Terminal says `command not found: claude`, use the full path, usually `~/.local/bin/claude`.
- `Usage API: HTTP 429`: too many requests, increase `refreshFrequency`.
- Widget stuck on *Command error*: Node.js not found in `/opt/homebrew/bin` or `/usr/local/bin`; edit the `PATH` in `command`.
- Reset the notification memory: delete `ClaudeUsage.widget/.notifiche.json`.

---

<a name="italiano"></a>
## Italiano

Il widget legge l'endpoint d'uso di Claude Code con l'accesso di Claude Code già salvato nel Portachiavi (voce `Claude Code-credentials`): niente chiave API né cookie. **Legge soltanto il token: non lo rinnova e non scrive nel Portachiavi**, quindi non può scollegarti da Claude Code. Il token lo rinnova Claude Code quando lo usi; dura circa 8 ore e, se è scaduto, il widget lascia visibili gli **ultimi numeri, in grigio**, con l'ora in cui sono stati letti e il comando da lanciare nel Terminale per aggiornarli: `claude -p hi` (manda un messaggio minimo e Claude Code rinnova il token) oppure, se non basta, `claude auth login`. Il widget cerca dove è installato `claude` e mostra il percorso completo (per esempio `~/.local/bin/claude -p hi`), così il comando funziona anche se quella cartella non è nel `PATH` del Terminale. Gli ultimi numeri restano in `~/Library/Caches/ClaudeUsage.widget/ultimi.json` (solo percentuali e orari di azzeramento, nessuna credenziale); se non ce ne sono ancora, il widget mostra i passi per accedere. L'accesso all'app Claude o al sito non vale: il widget usa quello di Claude Code. L'endpoint non è documentato ufficialmente e può cambiare.

**Cosa mostra**: testi in italiano o inglese secondo la lingua di macOS (altre lingue → inglese); formato medio completo o piccolo minimalista; uso 5 ore e settimanale con orario e conto alla rovescia dell'azzeramento; tacca bianca = parte della finestra già trascorsa; stima a fine finestra o orario stimato del limite al ritmo attuale; barre Sonnet, Opus, Cowork, Claude Design, app collegate e crediti extra solo se il piano le riporta; notifiche di macOS alle soglie; widget ingrigito con dati più vecchi di 15 minuti.

**Configurazione**
1. Requisiti: Übersicht, Node.js 18+ (`brew install node`), Claude Code installato e collegato con l'abbonamento Claude (non con una chiave API).
2. Scaricare il repository (pulsante verde **Code** → *Download ZIP*), scompattarlo e spostare la cartella `ClaudeUsage.widget` (senza rinominarla) nella cartella dei widget di Übersicht.
3. Al primo avvio scegliere **Consenti sempre** quando macOS chiede l'accesso di node alla voce del Portachiavi; consentire le notifiche di **Script Editor** in *Impostazioni di Sistema → Notifiche*.
4. In cima a `index.jsx`: `LINGUA` (`"auto"` = come macOS, italiano se la prima lingua è l'italiano, altrimenti inglese; oppure `"it"` / `"en"`), `FORMATO` (`"medio"` completo oppure `"piccolo"` minimalista con solo 5 ore e settimana), `SOGLIE_NOTIFICHE` (`""` = niente notifiche), `VECCHIO_MIN`, `refreshFrequency`, posizione in `className`.

**Problemi**: lanciare a mano `node ClaudeUsage.widget/usage.mjs auto ""` dalla cartella dei widget e leggere l'errore (vedi tabella sopra); per ripetere le notifiche cancellare `ClaudeUsage.widget/.notifiche.json`.

---
MIT License — see [LICENSE](LICENSE). Not affiliated with Anthropic.
