import { randomInt } from 'node:crypto';
import { FIELD_OPTIONS, POSITIONS, findFieldOption } from './constants.js';
import { findTeam } from '../config/thslTeams.js';
import { validatePlayerDetails } from './wizard.js';

export const CAREER_SCHEMA_VERSION = 1;

export class CareerValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CareerValidationError';
  }
}

export function managerLikingLabel(value) {
  const liking = Number(value);
  if (!Number.isFinite(liking)) return 'Unknown';
  if (liking >= 80) return 'Delighted';
  if (liking >= 65) return 'Pleased';
  if (liking >= 50) return 'Neutral';
  if (liking >= 35) return 'Unsettled';
  return 'Furious';
}

export function generateOvr(position, random = randomInt) {
  const meta = POSITIONS[position];
  if (!meta) throw new CareerValidationError('Unknown position.');
  const roll = random(-3, 4);
  return Math.max(55, Math.min(99, meta.baseOvr + roll));
}

export function createEmptyStats() {
  return {
    season: 1,
    appearances: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    playerOfTheMatch: 0,
    yellowCards: 0,
    redCards: 0,
    ratingSum: 0,
  };
}

export function averageRating(stats) {
  if (!stats || !stats.appearances) return null;
  return Math.round((stats.ratingSum / stats.appearances) * 100) / 100;
}

function normalizeCareerInput(input) {
  const player = input?.player ?? {};
  const appearance = input?.appearance ?? {};
  const playerResult = validatePlayerDetails(player);
  if (!playerResult.ok) throw new CareerValidationError(playerResult.error);

  const team = findTeam(appearance.teamId);
  if (!team) throw new CareerValidationError('Choose a valid THSL team.');

  for (const field of ['skinTone', 'hair', 'boots', 'gender', 'position']) {
    if (!findFieldOption(field, appearance[field])) {
      throw new CareerValidationError(`Choose a valid ${field}.`);
    }
  }

  return {
    name: playerResult.name,
    jerseyNumber: playerResult.jerseyNumber,
    team,
    skinTone: appearance.skinTone,
    hair: appearance.hair,
    boots: appearance.boots,
    gender: appearance.gender,
    position: appearance.position,
  };
}

export class CareerService {
  constructor({ store, random = randomInt, now = () => new Date() }) {
    if (!store) throw new Error('CareerService requires a store.');
    this.store = store;
    this.random = random;
    this.now = now;
  }

  getCareer(userId) {
    return this.store.getCareer(userId);
  }

  hasCareer(userId) {
    return Boolean(this.getCareer(userId));
  }

  createCareer(userId, input) {
    const normalized = normalizeCareerInput(input);
    const ovr = generateOvr(normalized.position, this.random);
    const timestamp = this.now().toISOString();

    const career = {
      schemaVersion: CAREER_SCHEMA_VERSION,
      userId: String(userId),
      player: {
        name: normalized.name,
        jerseyNumber: normalized.jerseyNumber,
        teamId: normalized.team.id,
        position: normalized.position,
        ovr,
        managerLiking: 50,
        appearance: {
          skinTone: normalized.skinTone,
          hair: normalized.hair,
          boots: normalized.boots,
          gender: normalized.gender,
        },
      },
      stats: createEmptyStats(),
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    this.store.saveCareer(userId, career);
    return career;
  }

  deleteCareer(userId) {
    this.store.deleteCareer(userId);
  }
}

export { FIELD_OPTIONS };
