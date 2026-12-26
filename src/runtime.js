import { Client, Events, GatewayIntentBits } from 'discord.js';
import { attachCareerSystem, registerCareerCommands } from './career/attach.js';

export function createCareerBot({ token = '', guildId, dataDir, store, log = console } = {}) {
  const status = {
    configured: Boolean(token),
    online: false,
    tag: null,
    commandsRegistered: false,
    commandScope: null,
    lastError: null,
  };

  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  const system = attachCareerSystem(client, { dataDir, store });

  client.once(Events.ClientReady, (readyClient) => {
    status.online = true;
    status.tag = readyClient.user?.tag ?? null;
    log.log?.(`[bot] Logged in as ${status.tag}.`);
  });

  client.on(Events.Error, (error) => {
    status.lastError = error?.message ?? String(error);
    log.error?.('[bot] Client error:', error);
  });

  client.on(Events.Warn, (message) => {
    log.warn?.('[bot] Warning:', message);
  });

  async function start() {
    if (!token) {
      status.lastError = 'DISCORD_BOT_TOKEN is not configured.';
      return false;
    }
    status.lastError = null;
    try {
      await client.login(token);
      status.online = Boolean(client.isReady?.());
      status.tag = client.user?.tag ?? status.tag;
      try {
        const registration = await registerCareerCommands(client, { guildId });
        status.commandsRegistered = true;
        status.commandScope = registration.scope;
        log.log?.(`[bot] Registered /career commands (${registration.scope}).`);
      } catch (error) {
        status.lastError = `Command registration failed: ${error?.message ?? error}`;
        log.error?.('[bot] Failed to register /career commands:', error);
      }
      return true;
    } catch (error) {
      status.online = false;
      status.lastError = error?.message ?? String(error);
      log.error?.('[bot] Discord login failed:', error);
      return false;
    }
  }

  async function stop() {
    try {
      client.destroy();
    } catch {
      // Ignore shutdown errors.
    }
  }

  function getStatus() {
    return {
      ...status,
      online: Boolean(client.isReady?.()),
      tag: client.user?.tag ?? status.tag,
    };
  }

  return { client, system, getStatus, start, stop };
}
