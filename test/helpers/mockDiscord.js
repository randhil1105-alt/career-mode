/**
 * Minimal Discord interaction doubles that cover only the surface our career
 * handlers use. Builders are serialized through JSON so assertions run against
 * the exact payload shape Discord receives.
 */
export function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function createBase(userId) {
  return {
    user: { id: userId, username: `user-${userId}` },
    replies: [],
    updates: [],
    followUps: [],
    modals: [],
    replied: false,
    updated: false,
    async reply(payload) {
      this.replies.push(plain(payload));
      this.replied = true;
      return this;
    },
    async update(payload) {
      this.updates.push(plain(payload));
      this.updated = true;
      return this;
    },
    async followUp(payload) {
      this.followUps.push(plain(payload));
      return this;
    },
    async showModal(modal) {
      this.modals.push(plain(modal));
      return this;
    },
  };
}

export function commandInteraction(userId, subcommand, commandName = 'career') {
  const base = createBase(userId);
  return {
    ...base,
    commandName,
    customId: undefined,
    options: { getSubcommand: () => subcommand },
    isChatInputCommand: () => true,
    isModalSubmit: () => false,
    isStringSelectMenu: () => false,
    isButton: () => false,
  };
}

export function modalInteraction(userId, customId, fieldValues) {
  const base = createBase(userId);
  return {
    ...base,
    commandName: undefined,
    customId,
    fields: {
      getTextInputValue: (id) => fieldValues[id],
    },
    isChatInputCommand: () => false,
    isModalSubmit: () => true,
    isStringSelectMenu: () => false,
    isButton: () => false,
  };
}

export function selectInteraction(userId, customId, value) {
  const base = createBase(userId);
  return {
    ...base,
    commandName: undefined,
    customId,
    values: [value],
    isChatInputCommand: () => false,
    isModalSubmit: () => false,
    isStringSelectMenu: () => true,
    isButton: () => false,
  };
}

export function buttonInteraction(userId, customId) {
  const base = createBase(userId);
  return {
    ...base,
    commandName: undefined,
    customId,
    isChatInputCommand: () => false,
    isModalSubmit: () => false,
    isStringSelectMenu: () => false,
    isButton: () => true,
  };
}

export function allComponents(payload) {
  const flat = [];
  for (const row of payload?.components ?? []) {
    for (const component of row.components ?? []) flat.push(component);
  }
  return flat;
}

export function findComponent(payload, customId) {
  return allComponents(payload).find((component) => component.custom_id === customId) ?? null;
}

export function firstEmbed(payload) {
  return payload?.embeds?.[0] ?? null;
}

export function embedField(payload, name) {
  return firstEmbed(payload)?.fields?.find((field) => field.name === name)?.value ?? null;
}

export function modalInputIds(modal) {
  const ids = [];
  for (const row of modal?.components ?? []) {
    if (row.custom_id) ids.push(row.custom_id);
    for (const component of row.components ?? []) {
      if (component.custom_id) ids.push(component.custom_id);
    }
  }
  return ids;
}
