import { Events } from 'discord.js';
import { FileCareerStore, resolveDataDir } from './store.js';
import { CareerService } from './service.js';
import { DraftManager } from './wizard.js';
import { createCareerHandlers, CAREER_CUSTOM_ID_PREFIX } from './handlers.js';
import { buildCareerCommandData } from './view.js';

/**
 * Build the career subsystem without touching any existing bot commands or
 * interaction routing.
 */
export function createCareerSystem({ dataDir, store, service, drafts, random, ttlMs } = {}) {
  const resolvedStore = store ?? new FileCareerStore(resolveDataDir(dataDir));
  const resolvedService =
    service ??
    new CareerService({
      store: resolvedStore,
      ...(random ? { random } : {}),
    });
  const resolvedDrafts = drafts ?? new DraftManager(typeof ttlMs === 'number' ? { ttlMs } : {});
  const handlers = createCareerHandlers({ service: resolvedService, drafts: resolvedDrafts });
  return {
    store: resolvedStore,
    service: resolvedService,
    drafts: resolvedDrafts,
    handlers,
    commandData: buildCareerCommandData(),
  };
}

export function isCareerInteraction(interaction) {
  if (interaction.isChatInputCommand?.()) return interaction.commandName === 'career';
  if (interaction.isModalSubmit?.() || interaction.isStringSelectMenu?.() || interaction.isButton?.()) {
    return String(interaction.customId ?? '').startsWith(CAREER_CUSTOM_ID_PREFIX);
  }
  return false;
}

/**
 * Attach career interaction handling to an existing discord.js client.
 * Only interactions for `/career` and `career:*` component custom ids are
 * handled; every other command/component is ignored and left to your bot.
 */
export function attachCareerSystem(client, options = {}) {
  if (!client || typeof client.on !== 'function') {
    throw new Error('attachCareerSystem requires a discord.js client.');
  }
  const system = createCareerSystem(options);
  client.on(Events.InteractionCreate, async (interaction) => {
    if (!isCareerInteraction(interaction)) return;
    await system.handlers.handleInteraction(interaction);
  });
  return system;
}

/**
 * Registers only the `/career` command. Using create() (not a bulk overwrite)
 * ensures existing commands in your bot are preserved.
 */
export async function registerCareerCommands(client, { guildId } = {}) {
  const data = buildCareerCommandData();
  if (guildId) {
    const guild = client.guilds?.cache?.get?.(guildId) ?? (await client.guilds.fetch(guildId));
    await guild.commands.create(data);
    return { scope: 'guild', guildId, command: data };
  }
  const application = client.application ?? (await client.application?.fetch?.());
  if (!application?.commands?.create) {
    throw new Error('Discord application is not ready; register commands after the client is logged in.');
  }
  await application.commands.create(data);
  return { scope: 'global', command: data };
}
