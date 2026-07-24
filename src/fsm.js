import {
  acceptedPreferences,
  displayLabel,
  emptyPreferences,
  formatPreferences,
  hasCompatibleOS,
  nextMissingPreference,
  recommendProducts,
} from './recommender.js';

export const STATES = {
  COLLECTING: 'COLLECTING',
  END: 'END',
};

export const ALLOWED_INTENTS = {
  [STATES.COLLECTING]: [
    'provide_preferences',
    'change_preferences',
    'request_agent',
    'off_topic',
    'unknown',
  ],
};

const MAX_FAILURES = 3;

export const GREETING = [
  "Hi, I'm the eGain Product Guide. I can help you choose a computer or phone.",
  'Tell me what you need, your budget, preferred OS, and what matters most.',
];

export function allowedIntents(state) {
  return ALLOWED_INTENTS[state] ?? ['unknown'];
}

export function createSession() {
  return {
    state: STATES.COLLECTING,
    stateFailures: 0,
    preferences: emptyPreferences(),
  };
}

export function initialQuickReplies() {
  return questionFor('deviceType').replies;
}

export function isDone(state) {
  return state === STATES.END;
}

export function advance(session, parsedInput = {}) {
  if (isDone(session.state)) {
    return response(session, ['This conversation has ended.']);
  }

  const allowed = allowedIntents(session.state);
  const intent = allowed.includes(parsedInput.intent)
    ? parsedInput.intent
    : 'unknown';

  if (intent === 'request_agent') {
    return handoff(session, 'I will connect you with a product specialist.');
  }

  switch (session.state) {
    case STATES.COLLECTING:
      return collectPreferences(session, intent, parsedInput);
    default:
      return response(session, ['This conversation has ended.']);
  }
}

function collectPreferences(session, intent, parsedInput) {
  if (intent === 'change_preferences') {
    return changePreferences(session, parsedInput);
  }

  if (intent !== 'provide_preferences') {
    const missing = nextMissingPreference(session.preferences);
    if (!missing) {
      return fail(session, [
        'That is the wrong kind of input after no results.',
        'Please choose a preference to change or ask for an agent.',
      ], noMatchReplies());
    }
    return invalidPreference(session, missing);
  }

  const expectedField = nextMissingPreference(session.preferences);
  const accepted = acceptedPreferences(parsedInput.preferences);
  normalizeOSUpdate(accepted);
  if (Object.keys(accepted).length === 0) {
    if (!expectedField) {
      return fail(session, [
        'That is the wrong kind of input after no results.',
        'Please choose a preference to change or ask for an agent.',
      ], noMatchReplies());
    }
    return invalidPreference(session, expectedField);
  }

  session.preferences = { ...session.preferences, ...accepted };

  if (!hasCompatibleOS(session.preferences)) {
    session.preferences.os = null;
    session.preferences.excludedOS = [];
    return invalidOS(session);
  }

  if (expectedField && session.preferences[expectedField] == null) {
    return invalidPreference(session, expectedField);
  }

  session.stateFailures = 0;
  const missing = nextMissingPreference(session.preferences);
  if (missing) {
    const question = questionFor(missing, session.preferences.deviceType);
    return response(session, [question.message], {
      quickReplies: question.replies,
    });
  }

  return showRecommendations(session);
}

function changePreferences(session, parsedInput) {
  const accepted = acceptedPreferences(parsedInput.preferences);
  normalizeOSUpdate(accepted);
  if (!parsedInput.changeField && Object.keys(accepted).length === 0) {
    return fail(session, [
      'That is not a valid preference change.',
      'Please choose which preference to enter again.',
    ], preferenceChangeReplies());
  }

  if (parsedInput.changeField === 'all') {
    session.preferences = emptyPreferences();
  } else if (parsedInput.changeField) {
    session.preferences[parsedInput.changeField] = null;
    if (parsedInput.changeField === 'deviceType') {
      session.preferences.os = null;
      session.preferences.excludedOS = [];
    }
    if (parsedInput.changeField === 'os') {
      session.preferences.excludedOS = [];
    }
  }

  session.preferences = { ...session.preferences, ...accepted };
  setState(session, STATES.COLLECTING);

  if (!hasCompatibleOS(session.preferences)) {
    session.preferences.os = null;
    session.preferences.excludedOS = [];
    return invalidOS(session);
  }

  const missing = nextMissingPreference(session.preferences);
  if (missing) {
    const question = questionFor(missing, session.preferences.deviceType);
    return response(session, [question.message], {
      quickReplies: question.replies,
    });
  }

  return showRecommendations(session);
}

function showRecommendations(session) {
  const recommendations = recommendProducts(session.preferences);
  if (recommendations.length === 0) {
    setState(session, STATES.COLLECTING);
    return response(session, [
      'No products match your current preferences.',
    ], {
      quickReplies: noMatchReplies(),
    });
  }

  setState(session, STATES.END);
  return response(session, [
    `I found ${recommendations.length} matching ${recommendations.length === 1 ? 'product' : 'products'}.`,
    'Here are all products that match your preferences.',
  ], {
    products: recommendations,
  });
}

function fail(session, messages, quickReplies = []) {
  session.stateFailures += 1;
  if (session.stateFailures >= MAX_FAILURES) {
    return handoff(
      session,
      `${messages[0]} This was the third invalid attempt in this step.`,
    );
  }
  return response(session, messages, { quickReplies });
}

function invalidPreference(session, field) {
  const question = questionFor(field, session.preferences.deviceType);
  return fail(session, [
    `That is the wrong kind of input. Please enter a valid ${fieldLabel(field)} again.`,
    question.message,
  ], question.replies);
}

function invalidOS(session) {
  const deviceType = displayLabel(session.preferences.deviceType).toLowerCase();
  const question = questionFor('os', session.preferences.deviceType);
  return fail(session, [
    `That OS is not valid for a ${deviceType}. Please enter a compatible OS again.`,
    question.message,
  ], question.replies);
}

function handoff(session, reason) {
  setState(session, STATES.END);
  return response(session, [
    reason,
    'A live product specialist can continue from here.',
  ]);
}

function setState(session, state) {
  if (session.state !== state) {
    session.state = state;
    session.stateFailures = 0;
  }
}

function response(session, messages, extra = {}) {
  return {
    messages,
    quickReplies: [],
    products: [],
    preferenceSummary: formatPreferences(session.preferences),
    ...extra,
    done: isDone(session.state),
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
  return replies(['Change budget', 'Change OS', 'Change all preferences', 'Talk to an agent']);
}

function preferenceChangeReplies() {
  return replies(['Change budget', 'Change OS', 'Change all preferences']);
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
