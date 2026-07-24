import { CATALOG } from './catalog.js';

export const DEVICE_TYPES = ['computer', 'phone'];
export const USE_CASES = [
  'school',
  'business',
  'programming',
  'gaming',
  'creative',
  'photography',
  'everyday',
];
export const OPERATING_SYSTEMS = [
  'windows',
  'macos',
  'chromeos',
  'android',
  'ios',
  'no_preference',
];
export const PRIORITIES = [
  'performance',
  'portability',
  'battery_life',
  'price',
  'camera',
];
export const PREFERENCE_FIELDS = [
  'deviceType',
  'useCase',
  'maximumBudget',
  'os',
  'priority',
];

export function emptyPreferences() {
  return {
    deviceType: null,
    useCase: null,
    maximumBudget: null,
    os: null,
    excludedOS: [],
    priority: null,
  };
}

export function nextMissingPreference(preferences) {
  return PREFERENCE_FIELDS.find((field) => preferences[field] == null) ?? null;
}

export function acceptedPreferences(input = {}) {
  const accepted = {};

  if (DEVICE_TYPES.includes(input.deviceType)) accepted.deviceType = input.deviceType;
  if (USE_CASES.includes(input.useCase)) accepted.useCase = input.useCase;
  if (OPERATING_SYSTEMS.includes(input.os)) accepted.os = input.os;
  if (Array.isArray(input.excludedOS)) {
    const excludedOS = [...new Set(
      input.excludedOS.filter((os) => (
        OPERATING_SYSTEMS.includes(os) && os !== 'no_preference'
      )),
    )];
    if (excludedOS.length > 0) accepted.excludedOS = excludedOS;
  }
  if (PRIORITIES.includes(input.priority)) accepted.priority = input.priority;

  const budget = Number(input.maximumBudget);
  if (Number.isFinite(budget) && budget >= 100 && budget <= 10000) {
    accepted.maximumBudget = Math.round(budget);
  }

  return accepted;
}

export function hasCompatibleOS(preferences) {
  if (!preferences.deviceType || !preferences.os || preferences.os === 'no_preference') {
    return true;
  }
  const computerOS = ['windows', 'macos', 'chromeos'];
  const phoneOS = ['android', 'ios'];
  return preferences.deviceType === 'computer'
    ? computerOS.includes(preferences.os)
    : phoneOS.includes(preferences.os);
}

export function recommendProducts(preferences) {
  const matches = CATALOG
    .filter((product) => product.deviceType === preferences.deviceType)
    .filter((product) => (
      preferences.os === 'no_preference' || product.os === preferences.os
    ))
    .filter((product) => !preferences.excludedOS?.includes(product.os))
    .filter((product) => product.price <= preferences.maximumBudget)
    .map((product) => ({
      ...product,
      rankScore: rank(product, preferences),
      reasons: reasons(product, preferences),
    }))
    .sort((a, b) => b.rankScore - a.rankScore || a.price - b.price);

  return matches;
}

export function formatPreferences(preferences) {
  const summary = [];
  if (preferences.deviceType) summary.push(displayLabel(preferences.deviceType));
  if (preferences.useCase) summary.push(displayLabel(preferences.useCase));
  if (preferences.maximumBudget) {
    summary.push(`$${preferences.maximumBudget.toLocaleString()} max`);
  }
  if (preferences.os === 'no_preference' && preferences.excludedOS?.length) {
    summary.push(
      `Any OS except ${preferences.excludedOS.map(displayLabel).join(', ')}`,
    );
  } else if (preferences.os) {
    summary.push(displayLabel(preferences.os));
  }
  if (preferences.priority) summary.push(displayLabel(preferences.priority));
  return summary;
}

export function displayLabel(value) {
  const labels = {
    computer: 'Computer',
    phone: 'Phone',
    school: 'School',
    business: 'Business',
    programming: 'Programming',
    gaming: 'Gaming',
    creative: 'Creative work',
    photography: 'Photography',
    everyday: 'Everyday use',
    windows: 'Windows',
    macos: 'macOS',
    chromeos: 'ChromeOS',
    android: 'Android',
    ios: 'iPhone',
    no_preference: 'No OS preference',
    performance: 'Performance',
    portability: 'Portability',
    battery_life: 'Battery life',
    price: 'Price',
    camera: 'Camera',
  };
  return labels[value] ?? value;
}

function rank(product, preferences) {
  const priorityScore = product.scores[preferences.priority] ?? 0;
  const useCaseScore = product.useCases.includes(preferences.useCase) ? 35 : 0;
  const valueScore = product.scores.price * 2;
  return priorityScore * 6 + useCaseScore + valueScore;
}

function reasons(product, preferences) {
  const result = [];
  if (product.useCases.includes(preferences.useCase)) {
    result.push(`Designed for ${displayLabel(preferences.useCase).toLowerCase()}`);
  }
  result.push(`Strong ${displayLabel(preferences.priority).toLowerCase()}`);
  result.push(`$${product.price.toLocaleString()} fits your budget`);
  return result;
}
