import { resolveDataDir } from './career/store.js';
import { createCareerBot } from './runtime.js';
import { startHealthServer } from './server.js';

const token = process.env.DISCORD_BOT_TOKEN || process.env.DISCORD_TOKEN || '';
const guildId = process.env.DISCORD_GUILD_ID || undefined;
const port = Number(process.env.PORT) || 3000;
const dataDir = resolveDataDir();

const bot = createCareerBot({ token, guildId, dataDir, log: console });
const store = bot.system.store;

const healthServer = startHealthServer({
  port,
  host: '0.0.0.0',
  getStatus: () => ({
    bot: bot.getStatus(),
    careers: {
      saved: store.countCareers(),
    },
  }),
  log: console,
});

if (token) {
  bot.start().catch((error) => {
    console.error('[app] Unexpected startup error:', error);
  });
} else {
  console.warn(
    '[app] DISCORD_BOT_TOKEN is not set. The health server is running, but the Discord bot is offline until the token is configured.',
  );
}

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[app] ${signal} received; shutting down.`);
  healthServer.close();
  await bot.stop();
  setTimeout(() => process.exit(0), 500).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (error) => {
  console.error('[app] Unhandled rejection:', error);
});
