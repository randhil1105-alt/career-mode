export const SKIN_TONES = Object.freeze([
  { value: 'fair', label: 'Fair', description: 'Lightest complexion' },
  { value: 'light', label: 'Light', description: 'Light complexion' },
  { value: 'medium', label: 'Medium', description: 'Medium complexion' },
  { value: 'olive', label: 'Olive', description: 'Warm olive complexion' },
  { value: 'tan', label: 'Tan', description: 'Sun-kissed tan complexion' },
  { value: 'brown', label: 'Brown', description: 'Warm brown complexion' },
  { value: 'dark', label: 'Dark', description: 'Deep dark complexion' },
  { value: 'deep', label: 'Deep', description: 'Deepest complexion' },
]);

export const HAIR_OPTIONS = Object.freeze([
  { value: 'bald', label: 'Bald', description: 'Clean-shaven look' },
  { value: 'buzz_cut', label: 'Buzz Cut (Brown)', description: 'Short, low-maintenance cut' },
  { value: 'short_crop', label: 'Short Crop (Dark Brown)', description: 'Neat everyday crop' },
  { value: 'fade', label: 'Fade (Black)', description: 'Sharp faded sides' },
  { value: 'side_part', label: 'Side Part (Brown)', description: 'Classic side part' },
  { value: 'curly', label: 'Curly (Auburn)', description: 'Bouncy auburn curls' },
  { value: 'long_flow', label: 'Long Flow (Blonde)', description: 'Long blonde flow' },
  { value: 'dreads', label: 'Dreads (Black)', description: 'Tied back dreadlocks' },
  { value: 'ponytail', label: 'Ponytail (Blonde)', description: 'Blonde ponytail' },
  { value: 'mohawk', label: 'Mohawk (Red)', description: 'Bold red mohawk' },
  { value: 'mullet', label: 'Mullet (Brown)', description: 'Business in front, party in back' },
  { value: 'bun', label: 'Top Bun (Dark Brown)', description: 'Tidy top bun' },
]);

export const BOOTS_OPTIONS = Object.freeze([
  { value: 'neon_speed', label: 'Neon Speed Boots', description: 'Bright neon speed silos' },
  { value: 'blackout_control', label: 'Blackout Control Boots', description: 'Stealth black control silos' },
  { value: 'classic_leather', label: 'Classic Leather Boots', description: 'Timeless leather look' },
  { value: 'white_elite', label: 'White Elite Boots', description: 'Crisp white elite silos' },
  { value: 'crimson_power', label: 'Crimson Power Boots', description: 'Aggressive crimson strike boots' },
  { value: 'azure_turf', label: 'Azure Turf Boots', description: 'Light blue turf boots' },
  { value: 'gold_icon', label: 'Gold Icon Boots', description: 'Limited gold icon boots' },
  { value: 'grey_street', label: 'Grey Street Boots', description: 'Casual grey street boots' },
]);

export const GENDER_OPTIONS = Object.freeze([
  { value: 'male', label: 'Male', description: 'Male player' },
  { value: 'female', label: 'Female', description: 'Female player' },
  { value: 'non_binary', label: 'Non-binary', description: 'Non-binary player' },
]);

export const POSITIONS = Object.freeze({
  LW: Object.freeze({
    value: 'LW',
    short: 'LW',
    name: 'Left Wing',
    label: 'LW — Left Wing',
    description: 'Width, dribbling and finishing on the left',
    baseOvr: 64,
  }),
  RW: Object.freeze({
    value: 'RW',
    short: 'RW',
    name: 'Right Wing',
    label: 'RW — Right Wing',
    description: 'Width, dribbling and finishing on the right',
    baseOvr: 64,
  }),
  CM: Object.freeze({
    value: 'CM',
    short: 'CM',
    name: 'Central Midfield',
    label: 'CM — Central Midfield',
    description: 'Box-to-box engine in the middle',
    baseOvr: 65,
  }),
  CDM: Object.freeze({
    value: 'CDM',
    short: 'CDM',
    name: 'Defensive Midfield',
    label: 'CDM — Defensive Midfield',
    description: 'Shield the back line and break up play',
    baseOvr: 64,
  }),
  CB: Object.freeze({
    value: 'CB',
    short: 'CB',
    name: 'Centre Back',
    label: 'CB — Centre Back',
    description: 'Command the defence and dominate duels',
    baseOvr: 63,
  }),
  GK: Object.freeze({
    value: 'GK',
    short: 'GK',
    name: 'Goalkeeper',
    label: 'GK — Goalkeeper',
    description: 'Guard the net and launch attacks',
    baseOvr: 65,
  }),
});

export const POSITION_OPTIONS = Object.freeze(
  Object.values(POSITIONS).map((position) => ({
    value: position.value,
    label: position.label,
    description: position.description,
  })),
);

export const FIELD_OPTIONS = Object.freeze({
  skinTone: SKIN_TONES,
  hair: HAIR_OPTIONS,
  boots: BOOTS_OPTIONS,
  gender: GENDER_OPTIONS,
  position: POSITION_OPTIONS,
});

export const FIELD_LABELS = Object.freeze({
  skinTone: 'Skin tone',
  hair: 'Hair',
  boots: 'Boots',
  gender: 'Gender',
  position: 'Position',
});

const labelMaps = new Map();
for (const [field, options] of Object.entries(FIELD_OPTIONS)) {
  labelMaps.set(field, new Map(options.map((option) => [option.value, option.label])));
}

export function findFieldOption(field, value) {
  const options = FIELD_OPTIONS[field];
  if (!options || typeof value !== 'string') return null;
  return options.find((option) => option.value === value) ?? null;
}

export function fieldOptionLabel(field, value) {
  if (field === 'team') return String(value ?? '');
  const map = labelMaps.get(field);
  return map?.get(value) ?? String(value ?? 'Unknown');
}

export function positionDisplay(value) {
  const position = POSITIONS[value];
  return position ? `${position.short} — ${position.name}` : String(value ?? 'Unknown');
}
