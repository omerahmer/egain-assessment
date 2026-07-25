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
  'minimumScreenSize',
  'minimumBatteryLife',
  'priority',
];

export function emptyPreferences() {
  return {
    deviceType: null,
    useCase: null,
    maximumBudget: null,
    os: null,
    excludedOS: [],
    minimumScreenSize: null,
    minimumBatteryLife: null,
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

  if (input.minimumScreenSize != null && input.minimumScreenSize !== '') {
    const screenSize = Number(input.minimumScreenSize);
    if (Number.isFinite(screenSize) && screenSize >= 0 && screenSize <= 50) {
      accepted.minimumScreenSize = Math.round(screenSize * 10) / 10;
    }
  }

  if (input.minimumBatteryLife != null && input.minimumBatteryLife !== '') {
    const batteryLife = Number(input.minimumBatteryLife);
    if (Number.isFinite(batteryLife) && batteryLife >= 0 && batteryLife <= 100) {
      accepted.minimumBatteryLife = Math.round(batteryLife * 10) / 10;
    }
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
  return filterProducts(preferences)
    .map((product) => ({
      ...product,
      rankScore: rank(product, preferences),
      reasons: reasons(product, preferences),
    }))
    .sort((a, b) => b.rankScore - a.rankScore || a.price - b.price);
}

export function filterProducts(preferences) {
  return CATALOG
    .filter((product) => (
      preferences.deviceType == null
      || product.deviceType === preferences.deviceType
    ))
    .filter((product) => (
      preferences.os == null
      || preferences.os === 'no_preference'
      || product.os === preferences.os
    ))
    .filter((product) => !preferences.excludedOS?.includes(product.os))
    .filter((product) => (
      preferences.maximumBudget == null
      || product.price <= preferences.maximumBudget
    ))
    .filter((product) => (
      preferences.minimumScreenSize == null
      || product.screenSize >= preferences.minimumScreenSize
    ))
    .filter((product) => (
      preferences.minimumBatteryLife == null
      || product.batteryLife >= preferences.minimumBatteryLife
    ));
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
  if (preferences.minimumScreenSize != null) {
    summary.push(
      preferences.minimumScreenSize === 0
        ? 'Any screen size'
        : `${preferences.minimumScreenSize} in min`,
    );
  }
  if (preferences.minimumBatteryLife != null) {
    summary.push(
      preferences.minimumBatteryLife === 0
        ? 'Any battery life'
        : `${preferences.minimumBatteryLife} hr min`,
    );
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
