import {
  acceptedPreferences,
  displayLabel,
  emptyPreferences,
  filterProducts,
  formatPreferences,
  hasCompatibleOS,
  nextMissingPreference,
  PREFERENCE_FIELDS,
  recommendProducts,
} from './recommender.js';

export const STATES = {
  COLLECTING: 'COLLECTING',
  END: 'END',
};

const ALLOWED_INTENTS = {
  [STATES.COLLECTING]: [
    'provide_preferences',
    'change_preferences',
    'request_agent',
    'end_chat',
    'unknown',
  ],
};

const MAX_FAILURES = 3;
const FAILURE_FIELDS = [...PREFERENCE_FIELDS, 'preferenceChange'];

export const GREETING = [
  "Hi, I'm the eGain Product Guide. I can help you choose a computer or phone.",
  'Tell me what you need, your budget, preferred OS, and what matters most.',
];

export function allowedIntents(state) {
  return ALLOWED_INTENTS[state] ?? ['unknown'];
}

export function createChatState(saved) {
  // Validate browser-carried state so it cannot skip the FSM.
  const source = saved && typeof saved === 'object' && !Array.isArray(saved)
    ? saved
    : {};
  const preferences = {
    ...emptyPreferences(),
    ...acceptedPreferences(source.preferences),
  };

  if (!hasCompatibleOS(preferences)) {
    preferences.os = null;
    preferences.excludedOS = [];
  }

  const failureField = FAILURE_FIELDS.includes(source.failureField)
    ? source.failureField
    : null;

  return {
    state: source.state === STATES.END ? STATES.END : STATES.COLLECTING,
    failures: failureField
      && Number.isInteger(source.failures)
      && source.failures >= 0
      && source.failures < MAX_FAILURES
      ? source.failures
      : 0,
    failureField,
    preferences,
  };
}

export function initialQuickReplies() {
  return questionFor('deviceType').replies;
}

export function isDone(state) {
  return state === STATES.END;
}

export function advance(chat, parsedInput = {}) {
  if (isDone(chat.state)) {
    return response(chat, ['This conversation has ended.']);
  }

  const allowed = allowedIntents(chat.state);
  const intent = allowed.includes(parsedInput.intent)
    ? parsedInput.intent
    : 'unknown';

  if (intent === 'request_agent') {
    return handoff(chat, 'I will connect you with a product specialist.');
  }

  if (intent === 'end_chat') {
    setState(chat, STATES.END);
    return response(chat, ['Thanks for using the product guide.']);
  }

  return collectPreferences(chat, intent, parsedInput);
}

function collectPreferences(chat, intent, parsedInput) {
  if (intent === 'change_preferences') {
    return changePreferences(chat, parsedInput);
  }

  if (intent !== 'provide_preferences') {
    const missing = nextMissingPreference(chat.preferences);
    if (!missing) {
      return invalidPreferenceChange(chat);
    }
    return invalidPreference(chat, missing);
  }

  const expectedField = nextMissingPreference(chat.preferences);
  const accepted = acceptedPreferences(parsedInput.preferences);
  normalizeOSUpdate(accepted);
  if (Object.keys(accepted).length === 0) {
    if (!expectedField) {
      return invalidPreferenceChange(chat);
    }
    return invalidPreference(chat, expectedField);
  }

  chat.preferences = { ...chat.preferences, ...accepted };

  if (!hasCompatibleOS(chat.preferences)) {
    chat.preferences.os = null;
    chat.preferences.excludedOS = [];
    return invalidOS(chat);
  }

  if (expectedField && chat.preferences[expectedField] == null) {
    return invalidPreference(chat, expectedField);
  }

  resetFailures(chat);

  if (filterProducts(chat.preferences).length === 0) {
    return noMatchingProducts(chat);
  }

  const missing = nextMissingPreference(chat.preferences);
  if (missing) {
    const question = questionFor(missing, chat.preferences.deviceType);
    return response(chat, [question.message], {
      quickReplies: question.replies,
    });
  }

  return showRecommendations(chat);
}

function changePreferences(chat, parsedInput) {
  const accepted = acceptedPreferences(parsedInput.preferences);
  normalizeOSUpdate(accepted);
  if (!parsedInput.changeField && Object.keys(accepted).length === 0) {
    const missing = nextMissingPreference(chat.preferences);
    if (missing) return invalidPreference(chat, missing);
    return invalidPreferenceChange(chat);
  }

  if (parsedInput.changeField === 'all') {
    chat.preferences = emptyPreferences();
  } else if (parsedInput.changeField) {
    if (
      chat.preferences[parsedInput.changeField] == null
      && accepted[parsedInput.changeField] == null
    ) {
      const missing = nextMissingPreference(chat.preferences);
      return invalidPreference(chat, missing ?? parsedInput.changeField);
    }
    chat.preferences[parsedInput.changeField] = null;
    if (parsedInput.changeField === 'deviceType') {
      chat.preferences.os = null;
      chat.preferences.excludedOS = [];
    }
    if (parsedInput.changeField === 'os') {
      chat.preferences.excludedOS = [];
    }
  }

  chat.preferences = { ...chat.preferences, ...accepted };
  setState(chat, STATES.COLLECTING);
  resetFailures(chat);

  if (!hasCompatibleOS(chat.preferences)) {
    chat.preferences.os = null;
    chat.preferences.excludedOS = [];
    return invalidOS(chat);
  }

  if (filterProducts(chat.preferences).length === 0) {
    return noMatchingProducts(chat);
  }

  const missing = nextMissingPreference(chat.preferences);
  if (missing) {
    const question = questionFor(missing, chat.preferences.deviceType);
    return response(chat, [question.message], {
      quickReplies: question.replies,
    });
  }

  return showRecommendations(chat);
}

function showRecommendations(chat) {
  const recommendations = recommendProducts(chat.preferences);
  if (recommendations.length === 0) {
    return noMatchingProducts(chat);
  }

  return response(chat, [
    `I found ${recommendations.length} matching ${recommendations.length === 1 ? 'product' : 'products'}.`,
    'Here are all products that match your preferences.',
  ], {
    products: recommendations,
    quickReplies: preferenceChangeReplies(),
  });
}

function noMatchingProducts(chat) {
  // Error 3: Return early instead of collecting preferences for zero matches.
  setState(chat, STATES.COLLECTING);
  resetFailures(chat);
  return response(chat, [
    'No products match your current preferences.',
  ], {
    quickReplies: noMatchReplies(),
  });
}

function fail(chat, field, messages, quickReplies = []) {
  if (chat.failureField === field) {
    chat.failures += 1;
  } else {
    chat.failureField = field;
    chat.failures = 1;
  }

  if (chat.failures >= MAX_FAILURES) {
    // Offer agent help after three failures for the same preference.
    return handoff(
      chat,
      `${messages[0]} This was the third invalid attempt for this preference.`,
    );
  }
  return response(chat, messages, { quickReplies });
}

function invalidPreference(chat, field) {
  // Error 1: Repeat the current question after invalid or unrelated input.
  const question = questionFor(field, chat.preferences.deviceType);
  return fail(chat, field, [
    `That is the wrong kind of input. Please enter a valid ${fieldLabel(field)} again.`,
    question.message,
  ], question.replies);
}

function invalidOS(chat) {
  // Error 2: Explain the mismatch and show only compatible OS choices.
  const deviceType = displayLabel(chat.preferences.deviceType).toLowerCase();
  const question = questionFor('os', chat.preferences.deviceType);
  return fail(chat, 'os', [
    `That OS is not valid for a ${deviceType}. Please enter a compatible OS again.`,
    question.message,
  ], question.replies);
}

function invalidPreferenceChange(chat) {
  // Keep the customer in the preference flow so they can try again.
  return fail(chat, 'preferenceChange', [
    'That is not a valid preference change.',
    'Please choose a preference to change, end the chat, or ask for an agent.',
  ], preferenceChangeReplies());
}

function handoff(chat, reason) {
  setState(chat, STATES.END);
  return response(chat, [
    reason,
    'A live product specialist can continue from here.',
  ]);
}

function setState(chat, state) {
  if (chat.state !== state) {
    chat.state = state;
    resetFailures(chat);
  }
}

function resetFailures(chat) {
  chat.failures = 0;
  chat.failureField = null;
}

function response(chat, messages, extra = {}) {
  return {
    messages,
    quickReplies: [],
    products: [],
    preferenceSummary: formatPreferences(chat.preferences),
    ...extra,
    done: isDone(chat.state),
  };
}

function questionFor(field, deviceType) {
  const questions = {
    deviceType: {
      message: 'Are you shopping for a computer or a phone?',
      replies: replies(['Computer', 'Phone']),
    },
    useCase: {
      message: 'What will you mainly use it for?',
      replies: replies(['School', 'Business', 'Programming', 'Gaming', 'Creative work', 'Photography', 'Everyday use']),
    },
    maximumBudget: {
      message: 'What is the most you want to spend?',
      replies: replies(['$500', '$1,000', '$1,500', '$2,500']),
    },
    os: {
      message: 'Which operating system do you prefer?',
      replies: osReplies(deviceType),
    },
    minimumScreenSize: {
      message: 'What is the minimum screen size you want in inches?',
      replies: screenSizeReplies(deviceType),
    },
    minimumBatteryLife: {
      message: 'What is the minimum battery life you want in hours?',
      replies: replies(['No preference', '8', '12', '16', '24']),
    },
    priority: {
      message: 'What matters most to you?',
      replies: replies(['Performance', 'Portability', 'Battery life', 'Price', 'Camera']),
    },
  };
  return questions[field] ?? questions.deviceType;
}

function osReplies(deviceType) {
  if (deviceType === 'phone') {
    return replies(['Android', 'iPhone', 'No OS preference']);
  }
  if (deviceType === 'computer') {
    return replies(['Windows', 'macOS', 'ChromeOS', 'No OS preference']);
  }
  return replies(['Windows', 'macOS', 'ChromeOS', 'Android', 'iPhone', 'No OS preference']);
}

function noMatchReplies() {
  return preferenceChangeReplies();
}

function preferenceChangeReplies() {
  return replies([
    'Change budget',
    'Change OS',
    'Change screen size',
    'Change battery life',
    'Change all preferences',
    'Talk to an agent',
    'End chat',
  ]);
}

function screenSizeReplies(deviceType) {
  if (deviceType === 'phone') {
    return replies(['No preference', '5.5', '6', '6.5', '7']);
  }
  if (deviceType === 'computer') {
    return replies(['No preference', '13', '14', '15', '16']);
  }
  return replies(['No preference', '6', '13', '14', '16']);
}

function replies(labels) {
  return labels.map((label) => ({ label, value: label }));
}

function fieldLabel(field) {
  const labels = {
    deviceType: 'product type',
    useCase: 'use case',
    maximumBudget: 'budget',
    os: 'OS choice',
    minimumScreenSize: 'minimum screen size',
    minimumBatteryLife: 'minimum battery life',
    priority: 'priority',
  };
  return labels[field] ?? displayLabel(field);
}

function normalizeOSUpdate(preferences) {
  if (preferences.excludedOS?.length && !preferences.os) {
    preferences.os = 'no_preference';
  }
  if (preferences.os && preferences.os !== 'no_preference') {
    preferences.excludedOS = [];
  }
}
