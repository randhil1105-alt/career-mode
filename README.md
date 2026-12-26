# career-mode

THSL player career creation system for Discord, built as a drop-in module for an existing **discord.js v14** bot.

> Repository note: when this task started, the branch contained only this README and no bot source, so there were no existing commands in Git to modify. The career system is therefore packaged as a modular attachment layer: your existing bot keeps all of its commands and routing, and this module adds only `/career` plus its own `career:*` component interactions.

## Features

- **`/career create`** — interactive flow for a new player:
  1. Modal: player name and jersey number (1–99)
  2. Select menus: starting THSL team, skin tone, hair, boots, gender, position
  3. Position choices: **LW, RW, CM, CDM, CB, GK**
  4. Review step with **Back**, **Cancel**, and **Create Career**
- **`/career profile`** — private ephemeral profile showing:
  - Team (with club manager)
  - Position
  - OVR (position-based initial rating)
  - Manager liking (0–100 with label and bar)
  - Appearance (skin tone, hair, boots, gender)
  - Career statistics (appearances, goals, assists, clean sheets, player of the match, cards, average rating, season)
- **Per-user single-player universes** — each Discord user gets an independent save file; two users can pick the same THSL team and never see each other's player.
- **Durable persistence** — atomic, fsynced JSON writes per user; saved careers are reloaded after a process restart.
- **Safe replacement** — if a user already has a career, `/career create` asks before replacing it, and the existing save is untouched until confirmed.

## Attach to an existing discord.js v14 bot (preserves existing commands)

Install dependencies and add two lines to your existing client setup:

```js
import { Client, GatewayIntentBits } from 'discord.js';
import { attachCareerSystem, registerCareerCommands } from './src/career/attach.js';

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

attachCareerSystem(client, {
  dataDir: process.env.CAREER_DATA_DIR || './data',
});

client.once('ready', async () => {
  await registerCareerCommands(client, {
    guildId: process.env.DISCORD_GUILD_ID, // optional; guild commands appear immediately
  });
});

client.login(process.env.DISCORD_BOT_TOKEN);
```

How this stays additive:

- `attachCareerSystem` adds one `interactionCreate` listener that returns immediately for every interaction except `/career` and `career:*` custom IDs. Your existing command/component handlers continue to receive their interactions normally (do not add a second overlapping `/career` handler).
- `registerCareerCommands` calls `commands.create()` with only the `/career` command. It does **not** call a bulk overwrite/set and does **not** delete or replace any existing commands. If your bot already defines `/career`, remove your old definition first or skip this call and merge the subcommands from `buildCareerCommandData()`.
- No privileged intents are required beyond `Guilds`.

## Standalone runner

This repository also includes a minimal standalone bot entry and health endpoint:

```bash
npm install
DISCORD_BOT_TOKEN="your-bot-token" \
DISCORD_GUILD_ID="your-guild-id" \
CAREER_DATA_DIR="./data" \
npm start
```

- `DISCORD_CLIENT_ID` is not required: the command is registered through the logged-in client.
- With `DISCORD_GUILD_ID`, `/career` is registered to that guild (immediate). Without it, the command is registered globally and may take time to appear in Discord.
- A health endpoint is served on `0.0.0.0:$PORT` (default `3000`) at `/` and `/health`. It reports bot connection status and the number of saved careers; the bot runs even if no token is configured so hosting health checks can pass, but Discord features require the token.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DISCORD_BOT_TOKEN` | Yes, for Discord | Bot token used to log in. `DISCORD_TOKEN` is also accepted as an alias. |
| `DISCORD_GUILD_ID` | Optional | Registers `/career` to one guild instantly; otherwise global registration is used. |
| `CAREER_DATA_DIR` | Optional | Directory for saved universes. Defaults to `./data`. `DATA_DIR` is accepted as a fallback. |
| `PORT` | Optional | Health server port (platform-provided in AppJet). Defaults to `3000`. |

## Persistence and isolation

- Each Discord user has one file: `<CAREER_DATA_DIR>/universes/<sha256(userId)>.json`.
- Filenames are hashes of the user ID, so arbitrary IDs cannot traverse outside the data directory.
- A save envelope stores `userId` and the career; reads verify the owner matches the requested user.
- Writes go to a temporary file, are `fsync`ed, then atomically renamed into place (with a best-effort directory fsync).
- Saves are independent: no global team roster or shared universe is used, so unlimited users may choose the same THSL club. A user's draft/menu session is also bound to their Discord user ID; another user cannot advance it.
- Career statistics start at zero with `season: 1`; the `stats` object includes `appearances`, `goals`, `assists`, `cleanSheets`, `playerOfTheMatch`, `yellowCards`, `redCards`, and `ratingSum` (used to compute the displayed average rating). Future match/simulation commands can update these fields through `store.saveCareer(...)`.

**Deployment persistence note:** data survives process restarts as long as `CAREER_DATA_DIR` points at storage that survives recreation. On AppJet Free, the deployed filesystem is temporary container storage and persistent disks are not included. For persistence across AppJet redeploys on a hosted bot, use a plan with a persistent disk (Starter/Pro) or run the bot on your own server with `CAREER_DATA_DIR` on a persistent volume; alternatively connect an external database. Back up the data directory by copying it.

## Customization

- **THSL teams** — edit `src/config/thslTeams.js` (each club has `id`, `name`, `shortName`, `city`, `manager`, `primaryColor`, `secondaryColor`). Keep existing `id` values stable so saved careers keep resolving.
- **Skin tones, hair, boots, gender, positions** — edit `src/career/constants.js`.
- **OVR formula** — `generateOvr` in `src/career/service.js` starts from each position's `baseOvr` plus a random roll, clamped to 55–99. New careers start with manager liking `50`.
- **Draft timeout** — career menus expire after 30 minutes by default (`DraftManager` in `src/career/wizard.js`); expired menus show a "Menu Expired" message.

## Tests and scripts

```bash
npm test        # Node test runner: full /career workflow, profile, isolation, restart persistence, overwrite safety
npm run build   # Syntax checks all source files
```

The tests use the real handlers and payload builders with lightweight Discord interaction doubles, so they assert the actual command/modal/select/button sequence and embed contents without needing a live Discord connection.

## Project layout

```
src/
  index.js                 Standalone entry (health server + optional bot login)
  runtime.js               Standalone discord.js client wrapper
  server.js                Health HTTP server
  career/
    attach.js              Drop-in attach + command registration
    handlers.js            Interaction routing for /career and career:* components
    view.js                Embeds, modal, select menus, buttons
    wizard.js              Draft validation, step progression, draft manager
    service.js             Career creation, OVR, manager liking, stats
    constants.js           Appearance/position catalogs
    store.js               Per-user atomic file persistence
  config/thslTeams.js      THSL club catalog
test/                      Workflow/isolation/persistence tests and mocks
scripts/syntax-check.js    Build-time syntax check
```
