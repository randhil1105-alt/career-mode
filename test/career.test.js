import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createCareerSystem } from '../src/career/attach.js';
import { FileCareerStore } from '../src/career/store.js';
import { CareerService } from '../src/career/service.js';
import { buildCareerCommandData } from '../src/career/view.js';
import { THSL_TEAMS } from '../src/config/thslTeams.js';
import {
  allComponents,
  buttonInteraction,
  commandInteraction,
  embedField,
  firstEmbed,
  modalInputIds,
  modalInteraction,
  selectInteraction,
} from './helpers/mockDiscord.js';

function makeDataDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'career-mode-test-'));
}

function deterministicSystem(dataDir, roll = 2) {
  return createCareerSystem({ dataDir, random: () => roll });
}

function selectOptionValues(select) {
  return (select?.options ?? []).map((option) => option.value);
}

async function openCreateModal(handler, userId) {
  const command = commandInteraction(userId, 'create');
  await handler.handleInteraction(command);
  return command;
}

async function submitPlayerDetails(handler, userId, modal, { name, jerseyNumber }) {
  const submit = modalInteraction(userId, modal.custom_id, {
    playerName: name,
    jerseyNumber: String(jerseyNumber),
  });
  await handler.handleInteraction(submit);
  return submit;
}

async function completeWizard(handler, userId, submitInteraction, choices) {
  const sessionId = submitInteraction.customId.split(':')[2];
  let payload = submitInteraction.replies[0];
  const ordered = [
    ['team', choices.team],
    ['skinTone', choices.skinTone],
    ['hair', choices.hair],
    ['boots', choices.boots],
    ['gender', choices.gender],
    ['position', choices.position],
  ];

  for (const [field, value] of ordered) {
    const select = allComponents(payload).find(
      (component) => component.custom_id === `career:select:${sessionId}:${field}`,
    );
    assert.ok(select, `Expected select menu for ${field}`);
    assert.ok(
      selectOptionValues(select).includes(value),
      `Select for ${field} should offer ${value}`,
    );

    const interaction = selectInteraction(userId, select.custom_id, value);
    await handler.handleInteraction(interaction);
    assert.equal(interaction.updates.length, 1, `Select for ${field} should update the message`);
    payload = interaction.updates[0];
  }

  return { sessionId, reviewPayload: payload };
}

async function createCareerThroughDiscord(handler, userId, details) {
  const command = await openCreateModal(handler, userId);
  let modal = command.modals[0];

  if (!modal) {
    const warning = command.replies[0];
    const replaceButton = allComponents(warning).find(
      (component) => component.custom_id === 'career:replace',
    );
    assert.ok(replaceButton, 'Existing career should offer Replace Career');
    const replaceClick = buttonInteraction(userId, replaceButton.custom_id);
    await handler.handleInteraction(replaceClick);
    modal = replaceClick.modals[0];
  }
  assert.ok(modal, 'Expected player details modal');

  const submit = await submitPlayerDetails(handler, userId, modal, details);
  const { sessionId, reviewPayload } = await completeWizard(handler, userId, submit, details);
  assert.equal(firstEmbed(reviewPayload).title, 'Review Your THSL Career');

  const saveButton = allComponents(reviewPayload).find(
    (component) => component.custom_id === `career:save:${sessionId}`,
  );
  assert.ok(saveButton, 'Review step should offer Create Career');

  const saveClick = buttonInteraction(userId, saveButton.custom_id);
  await handler.handleInteraction(saveClick);
  return {
    savePayload: saveClick.updates[0],
    reviewPayload,
    submit,
    sessionId,
  };
}

async function fetchProfile(handler, userId) {
  const command = commandInteraction(userId, 'profile');
  await handler.handleInteraction(command);
  return command.replies[0];
}

test('career command data exposes create and profile subcommands', () => {
  const data = buildCareerCommandData();
  assert.equal(data.name, 'career');
  assert.deepEqual(
    data.options.map((option) => option.name),
    ['create', 'profile'],
  );
});

test('/career create walks every interactive menu and /career profile shows the complete career', async () => {
  const dataDir = makeDataDir();
  const system = deterministicSystem(dataDir, 2);
  const handler = system.handlers;

  const command = await openCreateModal(handler, 'alice');
  assert.equal(command.modals.length, 1);
  const modal = command.modals[0];
  assert.equal(modal.title, 'Create Career — Player Details');
  assert.deepEqual(modalInputIds(modal).sort(), ['jerseyNumber', 'playerName']);

  const submit = await submitPlayerDetails(handler, 'alice', modal, {
    name: 'Alex Morgan',
    jerseyNumber: 9,
  });
  assert.equal(submit.replies.length, 1);
  assert.equal(submit.replies[0].flags, 64, 'Career menus should be ephemeral');
  assert.equal(
    firstEmbed(submit.replies[0]).title,
    'Create Your Career • Step 1/6 — Starting THSL team',
  );

  const sessionId = submit.customId.split(':')[2];
  const teamSelect = allComponents(submit.replies[0]).find(
    (component) => component.custom_id === `career:select:${sessionId}:team`,
  );
  assert.ok(teamSelect);
  assert.equal(teamSelect.options.length, THSL_TEAMS.length);
  assert.ok(teamSelect.options.some((option) => option.value === 'northbridge_united'));

  const backButton = allComponents(submit.replies[0]).find(
    (component) => component.custom_id === `career:nav:back:${sessionId}`,
  );
  assert.equal(backButton.disabled, true, 'Back should be disabled on the first step');

  const { reviewPayload } = await completeWizard(handler, 'alice', submit, {
    team: 'northbridge_united',
    skinTone: 'medium',
    hair: 'fade',
    boots: 'neon_speed',
    gender: 'female',
    position: 'CM',
  });

  const review = firstEmbed(reviewPayload);
  assert.equal(review.title, 'Review Your THSL Career');
  const reviewText = JSON.stringify(review);
  assert.match(reviewText, /Alex Morgan/);
  assert.match(reviewText, /#9/);
  assert.match(reviewText, /Northbridge United/);
  assert.match(reviewText, /CM — Central Midfield/);
  assert.match(reviewText, /Medium/);
  assert.match(reviewText, /Fade \(Black\)/);
  assert.match(reviewText, /Neon Speed Boots/);
  assert.match(reviewText, /Female/);

  const saveButton = allComponents(reviewPayload).find(
    (component) => component.custom_id === `career:save:${sessionId}`,
  );
  assert.ok(saveButton);
  const saveClick = buttonInteraction('alice', saveButton.custom_id);
  await handler.handleInteraction(saveClick);
  const created = saveClick.updates[0];
  assert.equal(created.content, 'Your career has been created and saved.');

  const profile = firstEmbed(created);
  assert.equal(profile.title, 'Alex Morgan • #9');
  assert.match(embedField(created, 'Team'), /Northbridge United \(NBU\)/);
  assert.match(embedField(created, 'Team'), /Elena Vasquez/);
  assert.equal(embedField(created, 'Position'), '**CM — Central Midfield**');
  assert.equal(embedField(created, 'OVR'), '**67**', 'CM base OVR 65 + deterministic roll 2');
  assert.match(embedField(created, 'Manager Liking'), /50\/100/);
  assert.match(embedField(created, 'Manager Liking'), /Neutral/);

  const appearance = embedField(created, 'Appearance');
  assert.match(appearance, /Skin tone:\*\* Medium/);
  assert.match(appearance, /Hair:\*\* Fade \(Black\)/);
  assert.match(appearance, /Boots:\*\* Neon Speed Boots/);
  assert.match(appearance, /Gender:\*\* Female/);

  const stats = embedField(created, 'Career Statistics');
  assert.match(stats, /Appearances:\*\* 0/);
  assert.match(stats, /Goals:\*\* 0/);
  assert.match(stats, /Assists:\*\* 0/);
  assert.match(stats, /Clean Sheets:\*\* 0/);
  assert.match(stats, /Player of the Match:\*\* 0/);
  assert.match(stats, /Yellow Cards:\*\* 0/);
  assert.match(stats, /Red Cards:\*\* 0/);
  assert.match(stats, /Average Rating:\*\* —/);

  const viewProfileButton = allComponents(created).find(
    (component) => component.custom_id === 'career:view-profile',
  );
  assert.ok(viewProfileButton);
  const viewProfile = buttonInteraction('alice', viewProfileButton.custom_id);
  await handler.handleInteraction(viewProfile);
  assert.equal(firstEmbed(viewProfile.updates[0]).title, 'Alex Morgan • #9');

  const profileReply = await fetchProfile(handler, 'alice');
  assert.equal(profileReply.flags, 64);
  assert.equal(firstEmbed(profileReply).title, 'Alex Morgan • #9');
  assert.equal(embedField(profileReply, 'OVR'), '**67**');
  assert.match(embedField(profileReply, 'Team'), /Northbridge United/);

  const saved = system.service.getCareer('alice');
  assert.equal(saved.player.name, 'Alex Morgan');
  assert.equal(saved.player.jerseyNumber, 9);
  assert.equal(saved.player.teamId, 'northbridge_united');
  assert.equal(saved.player.position, 'CM');
  assert.equal(saved.player.ovr, 67);
  assert.equal(saved.player.managerLiking, 50);
  assert.deepEqual(saved.player.appearance, {
    skinTone: 'medium',
    hair: 'fade',
    boots: 'neon_speed',
    gender: 'female',
  });
  assert.equal(saved.stats.appearances, 0);
  assert.equal(saved.stats.goals, 0);
});

test('users have isolated universes, may share a team, cannot steer each other’s draft, and data survives restart', async () => {
  const dataDir = makeDataDir();
  const system = deterministicSystem(dataDir, 0);
  const handler = system.handlers;

  // Alice starts a draft, but Bob cannot advance Alice's select menu.
  const aliceModalCommand = await openCreateModal(handler, 'alice');
  const aliceSubmit = await submitPlayerDetails(handler, 'alice', aliceModalCommand.modals[0], {
    name: 'Alice Stone',
    jerseyNumber: 7,
  });
  const aliceSessionId = aliceSubmit.customId.split(':')[2];
  const aliceTeamSelect = allComponents(aliceSubmit.replies[0]).find(
    (component) => component.custom_id === `career:select:${aliceSessionId}:team`,
  );

  const bobHijack = selectInteraction('bob', aliceTeamSelect.custom_id, 'northbridge_united');
  await handler.handleInteraction(bobHijack);
  assert.equal(firstEmbed(bobHijack.updates[0]).title, 'Menu Expired');
  assert.equal(system.drafts.get(aliceSessionId, 'alice').step, 'team');
  assert.equal(system.service.getCareer('bob'), null);

  const cancelClick = buttonInteraction('alice', `career:nav:cancel:${aliceSessionId}`);
  await handler.handleInteraction(cancelClick);
  assert.equal(cancelClick.updates[0].content, 'Career creation cancelled.');
  assert.equal(system.drafts.get(aliceSessionId, 'alice'), null);

  // Both users choose the exact same THSL team, with different players/positions.
  const aliceCreated = await createCareerThroughDiscord(handler, 'alice', {
    name: 'Alice Stone',
    jerseyNumber: 7,
    team: 'northbridge_united',
    skinTone: 'fair',
    hair: 'ponytail',
    boots: 'white_elite',
    gender: 'female',
    position: 'LW',
  });
  assert.match(firstEmbed(aliceCreated.savePayload).title, /Alice Stone/);

  const bobCreated = await createCareerThroughDiscord(handler, 'bob', {
    name: 'Bob Rivera',
    jerseyNumber: 1,
    team: 'northbridge_united',
    skinTone: 'brown',
    hair: 'buzz_cut',
    boots: 'blackout_control',
    gender: 'male',
    position: 'GK',
  });
  assert.match(firstEmbed(bobCreated.savePayload).title, /Bob Rivera/);

  assert.equal(system.store.countCareers(), 2);

  const alice = system.service.getCareer('alice');
  const bob = system.service.getCareer('bob');
  assert.equal(alice.player.teamId, bob.player.teamId);
  assert.equal(alice.player.name, 'Alice Stone');
  assert.equal(bob.player.name, 'Bob Rivera');
  assert.equal(alice.player.position, 'LW');
  assert.equal(bob.player.position, 'GK');
  assert.equal(alice.userId, 'alice');
  assert.equal(bob.userId, 'bob');

  // Raw universe files are separate and contain only their owner's player.
  const files = fs.readdirSync(path.join(dataDir, 'universes')).filter((file) => file.endsWith('.json'));
  assert.equal(files.length, 2);
  const rawFiles = files.map((file) => fs.readFileSync(path.join(dataDir, 'universes', file), 'utf8'));
  const aliceRaw = rawFiles.find((raw) => raw.includes('"userId": "alice"'));
  const bobRaw = rawFiles.find((raw) => raw.includes('"userId": "bob"'));
  assert.ok(aliceRaw && bobRaw);
  assert.match(aliceRaw, /Alice Stone/);
  assert.doesNotMatch(aliceRaw, /Bob Rivera/);
  assert.match(bobRaw, /Bob Rivera/);
  assert.doesNotMatch(bobRaw, /Alice Stone/);

  // Simulate progress for Alice only, then reboot the service from disk.
  const updatedAlice = structuredClone(alice);
  updatedAlice.player.managerLiking = 88;
  updatedAlice.player.ovr = 74;
  updatedAlice.stats = {
    ...updatedAlice.stats,
    season: 2,
    appearances: 12,
    goals: 7,
    assists: 4,
    cleanSheets: 0,
    playerOfTheMatch: 3,
    yellowCards: 1,
    redCards: 0,
    ratingSum: 102.3,
  };
  system.store.saveCareer('alice', updatedAlice);

  const restartedStore = new FileCareerStore(dataDir);
  const restartedService = new CareerService({ store: restartedStore, random: () => 0 });
  const restartedSystem = createCareerSystem({ dataDir, service: restartedService });
  const restartedHandler = restartedSystem.handlers;

  const aliceProfile = await fetchProfile(restartedHandler, 'alice');
  assert.equal(firstEmbed(aliceProfile).title, 'Alice Stone • #7');
  assert.equal(embedField(aliceProfile, 'OVR'), '**74**');
  assert.match(embedField(aliceProfile, 'Manager Liking'), /88\/100/);
  assert.match(embedField(aliceProfile, 'Manager Liking'), /Delighted/);
  assert.match(embedField(aliceProfile, 'Career Statistics'), /Season 2|Appearances:\*\* 12/);
  assert.match(embedField(aliceProfile, 'Career Statistics'), /Goals:\*\* 7/);
  assert.match(embedField(aliceProfile, 'Career Statistics'), /Assists:\*\* 4/);
  assert.match(embedField(aliceProfile, 'Career Statistics'), /Player of the Match:\*\* 3/);
  assert.match(embedField(aliceProfile, 'Career Statistics'), /Average Rating:\*\* 8\.53/);

  const bobProfile = await fetchProfile(restartedHandler, 'bob');
  assert.equal(firstEmbed(bobProfile).title, 'Bob Rivera • #1');
  assert.equal(embedField(bobProfile, 'OVR'), '**65**');
  assert.match(embedField(bobProfile, 'Manager Liking'), /50\/100/);
  assert.match(embedField(bobProfile, 'Career Statistics'), /Appearances:\*\* 0/);
  assert.match(embedField(bobProfile, 'Career Statistics'), /Goals:\*\* 0/);

  // A brand-new process-level system (fresh drafts) still sees both saves.
  const freshSystem = createCareerSystem({ dataDir });
  assert.equal(freshSystem.store.countCareers(), 2);
  assert.equal(freshSystem.service.getCareer('alice').stats.goals, 7);
  assert.equal(freshSystem.service.getCareer('bob').stats.goals, 0);
});

test('invalid details are rejected and replacing an existing career requires explicit confirmation', async () => {
  const dataDir = makeDataDir();
  const system = deterministicSystem(dataDir, 1);
  const handler = system.handlers;

  const command = await openCreateModal(handler, 'carol');
  const modal = command.modals[0];

  const badJersey = await submitPlayerDetails(handler, 'carol', modal, {
    name: 'Carol Diaz',
    jerseyNumber: 0,
  });
  assert.equal(badJersey.replies.length, 1);
  assert.match(firstEmbed(badJersey.replies[0]).description, /Jersey number must be a whole number from 1 to 99/);
  const reopen = allComponents(badJersey.replies[0]).find(
    (component) => component.custom_id === 'career:open-modal:0',
  );
  assert.ok(reopen);
  assert.equal(system.drafts.size, 0);
  assert.equal(system.service.getCareer('carol'), null);

  const badName = await submitPlayerDetails(handler, 'carol', modal, {
    name: 'X',
    jerseyNumber: 9,
  });
  assert.match(firstEmbed(badName.replies[0]).description, /between 2 and 24 characters/);
  assert.equal(system.service.getCareer('carol'), null);

  const created = await createCareerThroughDiscord(handler, 'carol', {
    name: 'Carol Diaz',
    jerseyNumber: 9,
    team: 'eastgate_city',
    skinTone: 'olive',
    hair: 'bun',
    boots: 'crimson_power',
    gender: 'female',
    position: 'CB',
  });
  assert.equal(firstEmbed(created.savePayload).title, 'Carol Diaz • #9');
  const original = system.service.getCareer('carol');
  assert.equal(original.player.ovr, 64);
  assert.equal(original.player.teamId, 'eastgate_city');

  // Starting create again warns first; cancelling keeps the original save.
  const warningCommand = await openCreateModal(handler, 'carol');
  assert.equal(warningCommand.modals.length, 0);
  assert.equal(firstEmbed(warningCommand.replies[0]).title, 'Career Already Exists');
  assert.match(embedField(warningCommand.replies[0] ?? { embeds: [firstEmbed(warningCommand.replies[0])] }, '__never__') ?? '', /^$/);

  const cancelButton = allComponents(warningCommand.replies[0]).find(
    (component) => component.custom_id === 'career:cancel-prompt',
  );
  assert.ok(cancelButton);
  const cancelClick = buttonInteraction('carol', cancelButton.custom_id);
  await handler.handleInteraction(cancelClick);
  assert.equal(cancelClick.updates[0].content, 'Career creation cancelled.');
  assert.deepEqual(system.service.getCareer('carol'), original);

  // Replacing requires choosing Replace Career and resets stats.
  const replaceClick = buttonInteraction('carol', 'career:replace');
  await handler.handleInteraction(replaceClick);
  assert.equal(replaceClick.modals[0].title, 'Replace Career — Player Details');

  const submit = await submitPlayerDetails(handler, 'carol', replaceClick.modals[0], {
    name: 'Carol New',
    jerseyNumber: 11,
  });
  assert.ok(system.drafts.get(submit.customId.split(':')[2], 'carol').overwriteConfirmed);
  const { sessionId, reviewPayload } = await completeWizard(handler, 'carol', submit, {
    team: 'lakeshore_sc',
    skinTone: 'dark',
    hair: 'long_flow',
    boots: 'azure_turf',
    gender: 'non_binary',
    position: 'RW',
  });
  const saveClick = buttonInteraction('carol', `career:save:${sessionId}`);
  await handler.handleInteraction(saveClick);
  assert.equal(
    saveClick.updates[0].content,
    'Your career has been replaced and saved. Your universe has been reset.',
  );

  const replaced = firstEmbed(saveClick.updates[0]);
  assert.equal(replaced.title, 'Carol New • #11');
  assert.match(embedField(saveClick.updates[0], 'Team'), /Lakeshore SC/);
  assert.equal(embedField(saveClick.updates[0], 'OVR'), '**65**');
  assert.match(embedField(saveClick.updates[0], 'Career Statistics'), /Appearances:\*\* 0/);

  const saved = system.service.getCareer('carol');
  assert.equal(saved.player.name, 'Carol New');
  assert.equal(saved.player.jerseyNumber, 11);
  assert.equal(saved.player.teamId, 'lakeshore_sc');
  assert.equal(saved.player.position, 'RW');
  assert.equal(saved.stats.appearances, 0);
  assert.equal(system.store.countCareers(), 1);
});
