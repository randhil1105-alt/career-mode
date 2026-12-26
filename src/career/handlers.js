import { randomUUID } from 'node:crypto';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } from 'discord.js';
import {
  applySelection,
  draftToCareerInput,
  goBack,
  isDraftComplete,
  validatePlayerDetails,
} from './wizard.js';
import {
  buildCreatedPayload,
  buildDetailsModal,
  buildErrorEmbed,
  buildExistingCareerWarningView,
  buildExpiredEmbed,
  buildNoCareerEmbed,
  buildOverwriteConfirmView,
  buildProfileEmbed,
  buildReviewView,
  buildStepView,
} from './view.js';

export const CAREER_CUSTOM_ID_PREFIX = 'career:';
const EPHEMERAL = MessageFlags.Ephemeral;

function viewForDraft(draft) {
  return draft.step === 'review' ? buildReviewView(draft) : buildStepView(draft);
}

export function createCareerHandlers({ service, drafts } = {}) {
  if (!service || !drafts) {
    throw new Error('createCareerHandlers requires a career service and draft manager.');
  }

  async function replyEphemeral(interaction, payload) {
    return interaction.reply({ ...payload, flags: EPHEMERAL });
  }

  async function respondStale(interaction) {
    const payload = { embeds: [buildExpiredEmbed()], components: [] };
    if (interaction.isModalSubmit?.() || interaction.isChatInputCommand?.()) {
      try {
        await replyEphemeral(interaction, payload);
      } catch {
        // Interaction token may already be expired.
      }
      return;
    }
    try {
      await interaction.update(payload);
    } catch {
      try {
        await replyEphemeral(interaction, payload);
      } catch {
        // Interaction token may already be expired.
      }
    }
  }

  async function replyUnexpectedError(interaction) {
    try {
      await replyEphemeral(interaction, {
        embeds: [buildErrorEmbed('Something went wrong while handling your career. Please try again.')],
      });
    } catch {
      // The interaction may already have been acknowledged or expired.
    }
  }

  async function handleCreateCommand(interaction) {
    const userId = interaction.user.id;
    const existing = service.getCareer(userId);
    if (existing) {
      await replyEphemeral(interaction, buildExistingCareerWarningView(existing));
      return;
    }
    await interaction.showModal(buildDetailsModal(randomUUID(), false));
  }

  async function handleProfileCommand(interaction) {
    const career = service.getCareer(interaction.user.id);
    if (!career) {
      await replyEphemeral(interaction, { embeds: [buildNoCareerEmbed()] });
      return;
    }
    await replyEphemeral(interaction, { embeds: [buildProfileEmbed(career)] });
  }

  async function handleModalSubmit(interaction) {
    const parts = String(interaction.customId ?? '').split(':');
    if (parts.length !== 4 || parts[0] !== 'career' || parts[1] !== 'modal') {
      await respondStale(interaction);
      return;
    }
    const sessionId = parts[2];
    const overwriteFlag = parts[3] === '1';

    const rawName = interaction.fields.getTextInputValue('playerName');
    const rawJersey = interaction.fields.getTextInputValue('jerseyNumber');
    const validation = validatePlayerDetails({ name: rawName, jerseyNumber: rawJersey });

    if (!validation.ok) {
      const retryButton = new ButtonBuilder()
        .setCustomId(`career:open-modal:${overwriteFlag ? '1' : '0'}`)
        .setLabel('Reopen Form')
        .setStyle(ButtonStyle.Primary);
      await replyEphemeral(interaction, {
        embeds: [buildErrorEmbed(`${validation.error} Use the button below to fix your details.`)],
        components: [new ActionRowBuilder().addComponents(retryButton)],
      });
      return;
    }

    const draft = drafts.createDraft(
      interaction.user.id,
      { name: validation.name, jerseyNumber: validation.jerseyNumber },
      { sessionId, overwriteConfirmed: overwriteFlag },
    );
    await replyEphemeral(interaction, buildStepView(draft));
  }

  async function handleSelectMenu(interaction) {
    const parts = String(interaction.customId ?? '').split(':');
    if (parts.length !== 4 || parts[0] !== 'career' || parts[1] !== 'select') {
      await respondStale(interaction);
      return;
    }
    const sessionId = parts[2];
    const field = parts[3];
    const draft = drafts.get(sessionId, interaction.user.id);
    if (!draft) {
      await respondStale(interaction);
      return;
    }
    if (draft.step !== field) {
      await interaction.update(viewForDraft(draft));
      return;
    }

    const value = interaction.values?.[0];
    const result = applySelection(draft, field, value);
    if (!result.ok) {
      await interaction.update(viewForDraft(draft));
      return;
    }
    const updated = drafts.touch(result.draft);
    await interaction.update(viewForDraft(updated));
  }

  async function completeCareer(interaction, sessionId, force) {
    const draft = sessionId ? drafts.get(sessionId, interaction.user.id) : null;
    if (!draft) {
      await respondStale(interaction);
      return;
    }
    if (!isDraftComplete(draft)) {
      await interaction.update({
        embeds: [buildErrorEmbed('Your career setup is incomplete. Run `/career create` again.')],
        components: [],
      });
      return;
    }

    const existing = service.getCareer(interaction.user.id);
    if (existing && !force && !draft.overwriteConfirmed) {
      await interaction.update(buildOverwriteConfirmView(draft, existing));
      return;
    }

    const career = service.createCareer(interaction.user.id, draftToCareerInput(draft));
    drafts.delete(sessionId);
    await interaction.update(buildCreatedPayload(career, Boolean(existing)));
  }

  async function handleButton(interaction) {
    const parts = String(interaction.customId ?? '').split(':');
    if (parts[0] !== 'career') {
      await respondStale(interaction);
      return;
    }
    const action = parts[1];

    if (action === 'replace') {
      await interaction.showModal(buildDetailsModal(randomUUID(), true));
      return;
    }
    if (action === 'cancel-prompt') {
      await interaction.update({ content: 'Career creation cancelled.', embeds: [], components: [] });
      return;
    }
    if (action === 'open-modal') {
      await interaction.showModal(buildDetailsModal(randomUUID(), parts[2] === '1'));
      return;
    }
    if (action === 'view-profile') {
      const career = service.getCareer(interaction.user.id);
      if (!career) {
        await interaction.update({ embeds: [buildNoCareerEmbed()], components: [] });
        return;
      }
      await interaction.update({ embeds: [buildProfileEmbed(career)], components: [] });
      return;
    }
    if (action === 'nav') {
      const navAction = parts[2];
      const sessionId = parts[3];
      if (navAction === 'cancel') {
        drafts.delete(sessionId);
        await interaction.update({ content: 'Career creation cancelled.', embeds: [], components: [] });
        return;
      }
      if (navAction === 'back') {
        const draft = drafts.get(sessionId, interaction.user.id);
        if (!draft) {
          await respondStale(interaction);
          return;
        }
        const previous = goBack(draft);
        if (!previous) {
          await interaction.update(viewForDraft(draft));
          return;
        }
        const updated = drafts.touch(previous);
        await interaction.update(viewForDraft(updated));
        return;
      }
      await respondStale(interaction);
      return;
    }
    if (action === 'save') {
      await completeCareer(interaction, parts[2], false);
      return;
    }
    if (action === 'force-save') {
      await completeCareer(interaction, parts[2], true);
      return;
    }
    await respondStale(interaction);
  }

  async function handleInteraction(interaction) {
    try {
      if (interaction.isChatInputCommand?.()) {
        if (interaction.commandName !== 'career') return false;
        const subcommand = interaction.options?.getSubcommand?.();
        if (subcommand === 'create') await handleCreateCommand(interaction);
        else if (subcommand === 'profile') await handleProfileCommand(interaction);
        else {
          await replyEphemeral(interaction, {
            embeds: [buildErrorEmbed('Unknown `/career` subcommand. Use `/career create` or `/career profile`.')],
          });
        }
        return true;
      }

      const customId = String(interaction.customId ?? '');
      if (!customId.startsWith(CAREER_CUSTOM_ID_PREFIX)) return false;

      if (interaction.isModalSubmit?.()) {
        await handleModalSubmit(interaction);
        return true;
      }
      if (interaction.isStringSelectMenu?.()) {
        await handleSelectMenu(interaction);
        return true;
      }
      if (interaction.isButton?.()) {
        await handleButton(interaction);
        return true;
      }
      return false;
    } catch (error) {
      console.error('[career] Failed to handle interaction:', error);
      await replyUnexpectedError(interaction);
      return true;
    }
  }

  return { handleInteraction };
}
