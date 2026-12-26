import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { FIELD_OPTIONS, STEP_META, currentFieldValue, WIZARD_STEPS, FIELD_STEPS } from './wizard.js';
import { BOOTS_OPTIONS, FIELD_LABELS, fieldOptionLabel, positionDisplay } from './constants.js';
import { THSL_TEAMS, findTeam } from '../config/thslTeams.js';
import { averageRating, managerLikingLabel } from './service.js';

const ACCENT_COLOR = 0x2563eb;

function likingBar(value) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const filled = Math.round(clamped / 10);
  return `${'█'.repeat(filled)}${'░'.repeat(10 - filled)}`;
}

export function buildCareerCommandData() {
  const builder = new SlashCommandBuilder()
    .setName('career')
    .setDescription('Create and view your single-player THSL player career.')
    .addSubcommand((subcommand) =>
      subcommand.setName('create').setDescription('Create your player with interactive menus.'),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName('profile').setDescription('View your player profile, team and career stats.'),
    );
  return builder.toJSON();
}

export function buildDetailsModal(sessionId, overwriteConfirmed = false) {
  const nameInput = new TextInputBuilder()
    .setCustomId('playerName')
    .setLabel('Player name')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('e.g. Alex Morgan')
    .setMinLength(2)
    .setMaxLength(24)
    .setRequired(true);

  const jerseyInput = new TextInputBuilder()
    .setCustomId('jerseyNumber')
    .setLabel('Jersey number (1-99)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('e.g. 9')
    .setMinLength(1)
    .setMaxLength(2)
    .setRequired(true);

  return new ModalBuilder()
    .setCustomId(`career:modal:${sessionId}:${overwriteConfirmed ? '1' : '0'}`)
    .setTitle(overwriteConfirmed ? 'Replace Career — Player Details' : 'Create Career — Player Details')
    .addComponents(
      new ActionRowBuilder().addComponents(nameInput),
      new ActionRowBuilder().addComponents(jerseyInput),
    );
}

function formatSelectedTeam(teamId) {
  const team = findTeam(teamId);
  return team ? `${team.name} (${team.shortName})` : '—';
}

function formatAppearancePreview(appearance) {
  return [
    `**Skin tone:** ${appearance.skinTone ? fieldOptionLabel('skinTone', appearance.skinTone) : '—'}`,
    `**Hair:** ${appearance.hair ? fieldOptionLabel('hair', appearance.hair) : '—'}`,
    `**Boots:** ${appearance.boots ? fieldOptionLabel('boots', appearance.boots) : '—'}`,
    `**Gender:** ${appearance.gender ? fieldOptionLabel('gender', appearance.gender) : '—'}`,
  ].join('\n');
}

function previewFields(draft) {
  const team = findTeam(draft.appearance.teamId);
  return [
    { name: 'Player', value: `${draft.player.name} • #${draft.player.jerseyNumber}`, inline: true },
    { name: 'Starting Team', value: team ? formatSelectedTeam(team.id) : '—', inline: true },
    {
      name: 'Appearance',
      value: formatAppearancePreview(draft.appearance),
      inline: false,
    },
    {
      name: 'Position',
      value: draft.appearance.position ? positionDisplay(draft.appearance.position) : '—',
      inline: true,
    },
  ];
}

function buildSelectOptions(field, selectedValue) {
  if (field === 'team') {
    return THSL_TEAMS.map((team) =>
      new StringSelectMenuOptionBuilder()
        .setLabel(team.name)
        .setValue(team.id)
        .setDescription(`${team.city} • Manager: ${team.manager}`)
        .setDefault(selectedValue === team.id),
    );
  }
  return FIELD_OPTIONS[field].map((option) =>
    new StringSelectMenuOptionBuilder()
      .setLabel(option.label)
      .setValue(option.value)
      .setDescription(option.description)
      .setDefault(selectedValue === option.value),
  );
}

export function buildStepView(draft) {
  const field = draft.step;
  const meta = STEP_META[field];
  const stepNumber = FIELD_STEPS.indexOf(field) + 1;
  const stepCount = FIELD_STEPS.length;
  const selectedValue = currentFieldValue(draft, field);

  const select = new StringSelectMenuBuilder()
    .setCustomId(`career:select:${draft.sessionId}:${field}`)
    .setPlaceholder(`Choose ${meta.title.toLowerCase()}…`)
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(buildSelectOptions(field, selectedValue));

  const backButton = new ButtonBuilder()
    .setCustomId(`career:nav:back:${draft.sessionId}`)
    .setLabel('Back')
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(stepNumber === 1);

  const cancelButton = new ButtonBuilder()
    .setCustomId(`career:nav:cancel:${draft.sessionId}`)
    .setLabel('Cancel')
    .setStyle(ButtonStyle.Danger);

  const selectedTeam = findTeam(draft.appearance.teamId);
  const embed = new EmbedBuilder()
    .setColor(selectedTeam?.primaryColor ?? ACCENT_COLOR)
    .setTitle(`Create Your Career • Step ${stepNumber}/${stepCount} — ${meta.title}`)
    .setDescription(`${meta.prompt}\n\n**Player:** ${draft.player.name} • #${draft.player.jerseyNumber}`)
    .addFields(previewFields(draft))
    .setFooter({ text: 'Your career is private to your Discord account.' });

  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder().addComponents(select),
      new ActionRowBuilder().addComponents(backButton, cancelButton),
    ],
  };
}

export function buildReviewView(draft) {
  const team = findTeam(draft.appearance.teamId);
  const embed = new EmbedBuilder()
    .setColor(team?.primaryColor ?? ACCENT_COLOR)
    .setTitle('Review Your THSL Career')
    .setDescription('Check everything below, then choose **Create Career** to start your save.')
    .addFields(
      {
        name: 'Player',
        value: `**${draft.player.name}** • #${draft.player.jerseyNumber}`,
        inline: true,
      },
      {
        name: 'Starting Team',
        value: team ? `**${team.name}** (${team.shortName})\nManager: ${team.manager}` : '—',
        inline: true,
      },
      {
        name: 'Position',
        value: draft.appearance.position ? positionDisplay(draft.appearance.position) : '—',
        inline: true,
      },
      {
        name: 'Appearance',
        value: [
          `**Skin tone:** ${fieldOptionLabel('skinTone', draft.appearance.skinTone)}`,
          `**Hair:** ${fieldOptionLabel('hair', draft.appearance.hair)}`,
          `**Boots:** ${fieldOptionLabel('boots', draft.appearance.boots)}`,
          `**Gender:** ${fieldOptionLabel('gender', draft.appearance.gender)}`,
        ].join('\n'),
        inline: false,
      },
    )
    .setFooter({ text: 'Nothing is saved until you press Create Career.' });

  const createButton = new ButtonBuilder()
    .setCustomId(`career:save:${draft.sessionId}`)
    .setLabel('Create Career')
    .setStyle(ButtonStyle.Success);

  const backButton = new ButtonBuilder()
    .setCustomId(`career:nav:back:${draft.sessionId}`)
    .setLabel('Back')
    .setStyle(ButtonStyle.Secondary);

  const cancelButton = new ButtonBuilder()
    .setCustomId(`career:nav:cancel:${draft.sessionId}`)
    .setLabel('Cancel')
    .setStyle(ButtonStyle.Danger);

  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(createButton, backButton, cancelButton)],
  };
}

export function buildExistingCareerWarningView(career) {
  const team = findTeam(career?.player?.teamId);
  const embed = new EmbedBuilder()
    .setColor(0xf59e0b)
    .setTitle('Career Already Exists')
    .setDescription(
      [
        `You already have **${career.player.name}** (#${career.player.jerseyNumber}) at **${team?.name ?? 'your club'}**.`,
        '',
        'Creating a new career replaces your existing single-player universe and resets all career statistics.',
        '',
        'Choose **Replace Career** to continue, or **Cancel** to keep your current save.',
      ].join('\n'),
    );

  const replaceButton = new ButtonBuilder()
    .setCustomId('career:replace')
    .setLabel('Replace Career')
    .setStyle(ButtonStyle.Danger);

  const cancelButton = new ButtonBuilder()
    .setCustomId('career:cancel-prompt')
    .setLabel('Cancel')
    .setStyle(ButtonStyle.Secondary);

  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(replaceButton, cancelButton)],
  };
}

export function buildOverwriteConfirmView(draft, existingCareer) {
  const oldTeam = findTeam(existingCareer?.player?.teamId);
  const newTeam = findTeam(draft.appearance.teamId);
  const embed = new EmbedBuilder()
    .setColor(0xf59e0b)
    .setTitle('Replace Existing Career?')
    .setDescription(
      [
        `Your saved career is **${existingCareer.player.name}** (#${existingCareer.player.jerseyNumber}, ${oldTeam?.name ?? 'unknown club'}).`,
        `The new career is **${draft.player.name}** (#${draft.player.jerseyNumber}, ${newTeam?.name ?? 'unknown club'}).`,
        '',
        'Replacing it permanently resets your old player and career statistics.',
      ].join('\n'),
    );

  const confirmButton = new ButtonBuilder()
    .setCustomId(`career:force-save:${draft.sessionId}`)
    .setLabel('Replace Career')
    .setStyle(ButtonStyle.Danger);

  const cancelButton = new ButtonBuilder()
    .setCustomId(`career:nav:cancel:${draft.sessionId}`)
    .setLabel('Cancel')
    .setStyle(ButtonStyle.Secondary);

  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(confirmButton, cancelButton)],
  };
}

export function buildProfileEmbed(career) {
  const player = career.player;
  const team = findTeam(player.teamId);
  const appearance = player.appearance ?? {};
  const stats = career.stats ?? {};
  const rating = averageRating(stats);
  const liking = Number(player.managerLiking);

  const teamValue = team
    ? `**${team.name}** (${team.shortName})\n${team.city} • Manager: ${team.manager}`
    : 'Unknown club';

  const statsValue = [
    `**Appearances:** ${stats.appearances ?? 0}`,
    `**Goals:** ${stats.goals ?? 0}`,
    `**Assists:** ${stats.assists ?? 0}`,
    `**Clean Sheets:** ${stats.cleanSheets ?? 0}`,
    `**Player of the Match:** ${stats.playerOfTheMatch ?? 0}`,
    `**Yellow Cards:** ${stats.yellowCards ?? 0}`,
    `**Red Cards:** ${stats.redCards ?? 0}`,
    `**Average Rating:** ${rating === null ? '—' : rating.toFixed(2)}`,
  ].join('\n');

  const embed = new EmbedBuilder()
    .setColor(team?.primaryColor ?? ACCENT_COLOR)
    .setTitle(`${player.name} • #${player.jerseyNumber}`)
    .setDescription(`${team?.name ?? 'Unknown team'} • ${positionDisplay(player.position)}`)
    .addFields(
      { name: 'Team', value: teamValue, inline: true },
      { name: 'Position', value: `**${positionDisplay(player.position)}**`, inline: true },
      { name: 'OVR', value: `**${player.ovr}**`, inline: true },
      {
        name: 'Manager Liking',
        value: `**${liking}/100** • ${managerLikingLabel(liking)}\n${likingBar(liking)}`,
        inline: false,
      },
      {
        name: 'Appearance',
        value: [
          `**Skin tone:** ${fieldOptionLabel('skinTone', appearance.skinTone)}`,
          `**Hair:** ${fieldOptionLabel('hair', appearance.hair)}`,
          `**Boots:** ${fieldOptionLabel('boots', appearance.boots)}`,
          `**Gender:** ${fieldOptionLabel('gender', appearance.gender)}`,
        ].join('\n'),
        inline: false,
      },
      { name: 'Career Statistics', value: statsValue, inline: false },
    )
    .setFooter({ text: `Season ${stats.season ?? 1} • THSL single-player career universe` });

  if (career.updatedAt) {
    const timestamp = new Date(career.updatedAt);
    if (!Number.isNaN(timestamp.getTime())) embed.setTimestamp(timestamp);
  }
  return embed;
}

export function buildCreatedPayload(career, replaced = false) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('career:view-profile')
      .setLabel('View Profile')
      .setStyle(ButtonStyle.Secondary),
  );
  return {
    content: replaced
      ? 'Your career has been replaced and saved. Your universe has been reset.'
      : 'Your career has been created and saved.',
    embeds: [buildProfileEmbed(career)],
    components: [row],
  };
}

export function buildNoCareerEmbed() {
  return new EmbedBuilder()
    .setColor(0x64748b)
    .setTitle('No Career Found')
    .setDescription('You do not have a saved player yet. Run `/career create` to build your THSL player.');
}

export function buildExpiredEmbed() {
  return new EmbedBuilder()
    .setColor(0x64748b)
    .setTitle('Menu Expired')
    .setDescription('This career menu is no longer active. Run `/career create` to start again.');
}

export function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(0xdc2626).setTitle('Career Error').setDescription(message);
}

export { FIELD_LABELS, BOOTS_OPTIONS, WIZARD_STEPS };
