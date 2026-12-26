import { randomUUID } from 'node:crypto';
import { FIELD_OPTIONS, findFieldOption } from './constants.js';
import { findTeam } from '../config/thslTeams.js';

export const FIELD_STEPS = Object.freeze(['team', 'skinTone', 'hair', 'boots', 'gender', 'position']);
export const WIZARD_STEPS = Object.freeze([...FIELD_STEPS, 'review']);

export const STEP_META = Object.freeze({
  team: {
    title: 'Starting THSL team',
    prompt: 'Choose the club where your career begins.',
  },
  skinTone: {
    title: 'Skin tone',
    prompt: 'Choose your player’s skin tone.',
  },
  hair: {
    title: 'Hair',
    prompt: 'Choose your player’s hairstyle.',
  },
  boots: {
    title: 'Boots',
    prompt: 'Choose the boots your player laces up in.',
  },
  gender: {
    title: 'Gender',
    prompt: 'Choose your player’s gender.',
  },
  position: {
    title: 'Position',
    prompt: 'Choose your player’s position.',
  },
  review: {
    title: 'Review your career',
    prompt: 'Check everything before you start your THSL journey.',
  },
});

export function normalizePlayerName(raw) {
  return String(raw ?? '').trim().replace(/\s+/g, ' ');
}

export function validatePlayerDetails({ name, jerseyNumber } = {}) {
  const normalizedName = normalizePlayerName(name);
  if (normalizedName.length < 2 || normalizedName.length > 24) {
    return { ok: false, field: 'playerName', error: 'Player name must be between 2 and 24 characters long.' };
  }
  if (!/^[\p{L}\p{N} .'-]+$/u.test(normalizedName)) {
    return {
      ok: false,
      field: 'playerName',
      error: 'Player name may only contain letters, numbers, spaces, periods, apostrophes and hyphens.',
    };
  }

  const jerseyText = String(jerseyNumber ?? '').trim();
  if (!/^\d{1,2}$/.test(jerseyText)) {
    return { ok: false, field: 'jerseyNumber', error: 'Jersey number must be a whole number from 1 to 99.' };
  }
  const parsedJersey = Number(jerseyText);
  if (!Number.isInteger(parsedJersey) || parsedJersey < 1 || parsedJersey > 99) {
    return { ok: false, field: 'jerseyNumber', error: 'Jersey number must be a whole number from 1 to 99.' };
  }

  return { ok: true, name: normalizedName, jerseyNumber: parsedJersey };
}

export function validateFieldValue(field, value) {
  if (field === 'team') return Boolean(findTeam(value));
  if (!FIELD_OPTIONS[field]) return false;
  return Boolean(findFieldOption(field, value));
}

export function currentFieldValue(draft, field) {
  if (field === 'team') return draft?.appearance?.teamId ?? null;
  return draft?.appearance?.[field] ?? null;
}

export function createDraft({
  sessionId = randomUUID(),
  userId,
  name,
  jerseyNumber,
  overwriteConfirmed = false,
  now = Date.now(),
}) {
  return {
    sessionId: String(sessionId),
    userId: String(userId),
    step: 'team',
    overwriteConfirmed: Boolean(overwriteConfirmed),
    player: {
      name: normalizePlayerName(name),
      jerseyNumber: Number(jerseyNumber),
    },
    appearance: {
      teamId: null,
      skinTone: null,
      hair: null,
      boots: null,
      gender: null,
      position: null,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function applySelection(draft, field, value, now = Date.now()) {
  if (!draft) return { ok: false, error: 'missing_draft' };
  if (draft.step !== field) return { ok: false, error: 'outdated_step' };
  if (!validateFieldValue(field, value)) return { ok: false, error: 'invalid_option' };

  const key = field === 'team' ? 'teamId' : field;
  const stepIndex = FIELD_STEPS.indexOf(field);
  const nextStep = FIELD_STEPS[stepIndex + 1] ?? 'review';

  return {
    ok: true,
    draft: {
      ...draft,
      appearance: { ...draft.appearance, [key]: value },
      step: nextStep,
      updatedAt: now,
    },
  };
}

export function previousStep(step) {
  if (step === 'review') return 'position';
  const index = FIELD_STEPS.indexOf(step);
  return index > 0 ? FIELD_STEPS[index - 1] : null;
}

export function goBack(draft, now = Date.now()) {
  if (!draft) return null;
  const prev = previousStep(draft.step);
  if (!prev) return null;
  return { ...draft, step: prev, updatedAt: now };
}

export function isDraftComplete(draft) {
  if (!draft) return false;
  const playerResult = validatePlayerDetails(draft.player);
  if (!playerResult.ok) return false;
  const appearance = draft.appearance ?? {};
  if (!validateFieldValue('team', appearance.teamId)) return false;
  for (const field of ['skinTone', 'hair', 'boots', 'gender', 'position']) {
    if (!validateFieldValue(field, appearance[field])) return false;
  }
  return true;
}

export function draftToCareerInput(draft) {
  const playerResult = validatePlayerDetails(draft?.player);
  if (!playerResult.ok) {
    throw new Error(playerResult.error);
  }
  return {
    player: {
      name: playerResult.name,
      jerseyNumber: playerResult.jerseyNumber,
    },
    appearance: {
      teamId: draft.appearance.teamId,
      skinTone: draft.appearance.skinTone,
      hair: draft.appearance.hair,
      boots: draft.appearance.boots,
      gender: draft.appearance.gender,
      position: draft.appearance.position,
    },
  };
}

export class DraftManager {
  constructor({ ttlMs = 30 * 60 * 1000, now = () => Date.now() } = {}) {
    this.ttlMs = ttlMs;
    this.now = now;
    this.drafts = new Map();
  }

  createDraft(userId, details, { sessionId, overwriteConfirmed = false } = {}) {
    this.prune();
    const timestamp = this.now();
    const draft = createDraft({
      sessionId: sessionId ?? randomUUID(),
      userId,
      name: details?.name,
      jerseyNumber: details?.jerseyNumber,
      overwriteConfirmed,
      now: timestamp,
    });
    draft.expiresAt = timestamp + this.ttlMs;
    this.drafts.set(draft.sessionId, draft);
    return draft;
  }

  get(sessionId, userId) {
    this.prune();
    const draft = this.drafts.get(String(sessionId));
    if (!draft) return null;
    if (draft.userId !== String(userId)) return null;
    return draft;
  }

  touch(draft) {
    this.prune();
    const timestamp = this.now();
    draft.updatedAt = timestamp;
    draft.expiresAt = timestamp + this.ttlMs;
    this.drafts.set(draft.sessionId, draft);
    return draft;
  }

  delete(sessionId) {
    this.drafts.delete(String(sessionId));
  }

  prune() {
    const timestamp = this.now();
    for (const [sessionId, draft] of this.drafts.entries()) {
      if (draft.expiresAt <= timestamp) this.drafts.delete(sessionId);
    }
  }

  get size() {
    this.prune();
    return this.drafts.size;
  }
}
