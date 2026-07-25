import OpenAI from 'openai';

import { allowedIntents } from './fsm.js';
import {
  DEVICE_TYPES,
  nextMissingPreference,
  OPERATING_SYSTEMS,
  PRIORITIES,
  USE_CASES,
} from './recommender.js';

const hasKey = Boolean(process.env.OPENAI_API_KEY);
const client = hasKey ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;
const model = process.env.OPENAI_MODEL || 'gpt-5.6-luna';
const CHANGE_FIELDS = [
  'deviceType',
  'useCase',
  'maximumBudget',
  'os',
  'minimumScreenSize',
  'minimumBatteryLife',
  'priority',
  'all',
];

export function usingOpenAI() {
  return hasKey;
}

export async function parseInput(state, userText, context = {}) {
  const allowed = allowedIntents(state);
  const expectedField = nextMissingPreference(context.preferences ?? {});
  const guidedInput = parseGuidedInput(userText, expectedField);

  if (guidedInput.intent !== 'unknown') {
    return {
      ...guidedInput,
      source: hasKey ? 'openai' : 'guided',
    };
  }

  if (hasKey) {
    try {
      return await parseWithOpenAI(state, userText, allowed, {
        ...context,
        expectedField,
      });
    } catch {
      // If OpenAI fails, use guided mode so the chatbot still works.
    }
  }
  return {
    ...guidedInput,
    source: 'guided',
  };
}

async function parseWithOpenAI(state, userText, allowed, context) {
  const schema = {
    type: 'object',
    properties: {
      intent: { type: 'string', enum: allowed },
      preferences: {
        type: 'object',
        properties: {
          deviceType: nullableEnum(DEVICE_TYPES),
          useCase: nullableEnum(USE_CASES),
          maximumBudget: { type: ['number', 'null'] },
          os: nullableEnum(OPERATING_SYSTEMS),
          excludedOS: {
            type: 'array',
            items: {
              type: 'string',
              enum: OPERATING_SYSTEMS.filter((os) => os !== 'no_preference'),
            },
          },
          minimumScreenSize: { type: ['number', 'null'] },
          minimumBatteryLife: { type: ['number', 'null'] },
          priority: nullableEnum(PRIORITIES),
        },
        required: [
          'deviceType',
          'useCase',
          'maximumBudget',
          'os',
          'excludedOS',
          'minimumScreenSize',
          'minimumBatteryLife',
          'priority',
        ],
        additionalProperties: false,
      },
      changeField: nullableEnum(CHANGE_FIELDS),
    },
    required: [
      'intent',
      'preferences',
      'changeField',
    ],
    additionalProperties: false,
  };

  const result = await client.responses.create({
    model,
    store: false,
    reasoning: { effort: 'none' },
    instructions: [
      'Extract one customer message for a product recommendation flow.',
      'Return only information explicitly stated or clearly implied.',
      'Extract every preference present, even if several appear in one message.',
      'Do not repeat a saved preference unless the customer explicitly changes it.',
      'Map Mac to macos and iPhone or iOS to ios.',
      'Use no_preference only when the customer says they have no OS preference.',
      'For any OS except X, set os to no_preference and add X to excludedOS.',
      'Extract screen size as minimumScreenSize in inches.',
      'Extract battery life as minimumBatteryLife in hours.',
      'If the message is a number, apply it to the next missing numeric preference.',
      'For no screen-size or battery-life preference, set that minimum to 0.',
      'If no preference does not name a field, apply it to the next missing preference.',
      'Do not recommend products, answer the customer, or choose a conversation state.',
    ].join('\n'),
    input: [
      `Current state: ${state}`,
      `Allowed intents: ${allowed.join(', ')}`,
      `Saved preferences: ${JSON.stringify(context.preferences ?? {})}`,
      `Next missing preference: ${context.expectedField ?? 'none'}`,
      `Customer message: ${userText}`,
    ].join('\n'),
    text: {
      format: {
        type: 'json_schema',
        name: `product_input_${state.toLowerCase()}`,
        strict: true,
        schema,
      },
    },
  });

  const parsed = JSON.parse(result.output_text);
  return {
    ...parsed,
    intent: allowed.includes(parsed.intent) ? parsed.intent : 'unknown',
    source: 'openai',
  };
}

export function parseGuidedInput(userText, expectedField = 'maximumBudget') {
  const lower = String(userText || '').trim().toLowerCase();
  const parsed = emptyParsedInput();

  if (lower === 'end chat') {
    parsed.intent = 'end_chat';
    return parsed;
  }

  if (lower === 'talk to an agent') {
    parsed.intent = 'request_agent';
    return parsed;
  }

  const changeField = {
    'change budget': 'maximumBudget',
    'change os': 'os',
    'change screen size': 'minimumScreenSize',
    'change battery life': 'minimumBatteryLife',
    'change preferences': 'all',
    'change all preferences': 'all',
  }[lower];
  if (changeField) {
    parsed.intent = 'change_preferences';
    parsed.changeField = changeField;
    return parsed;
  }

  const preferences = parseGuidedPreference(lower, expectedField);
  if (preferences) {
    parsed.intent = 'provide_preferences';
    parsed.preferences = { ...parsed.preferences, ...preferences };
  }
  return parsed;
}

function parseGuidedPreference(text, expectedField) {
  const noPreferencePhrases = [
    'no preference',
    "i don't care",
    'i dont care',
    'does not matter',
    "doesn't matter",
    'no minimum',
    'whatever',
  ];
  if (noPreferencePhrases.includes(text)) {
    if (expectedField === 'os') return { os: 'no_preference' };
    if (expectedField === 'minimumScreenSize') return { minimumScreenSize: 0 };
    if (expectedField === 'minimumBatteryLife') return { minimumBatteryLife: 0 };
  }

  const choices = {
    computer: { deviceType: 'computer' },
    phone: { deviceType: 'phone' },
    school: { useCase: 'school' },
    business: { useCase: 'business' },
    programming: { useCase: 'programming' },
    gaming: { useCase: 'gaming' },
    'creative work': { useCase: 'creative' },
    photography: { useCase: 'photography' },
    'everyday use': { useCase: 'everyday' },
    windows: { os: 'windows' },
    macos: { os: 'macos' },
    chromeos: { os: 'chromeos' },
    android: { os: 'android' },
    iphone: { os: 'ios' },
    'no preference for os': { os: 'no_preference' },
    'no os preference': { os: 'no_preference' },
    performance: { priority: 'performance' },
    portability: { priority: 'portability' },
    'battery life': { priority: 'battery_life' },
    price: { priority: 'price' },
    camera: { priority: 'camera' },
  };
  if (choices[text]) return choices[text];

  const numericFields = [
    'maximumBudget',
    'minimumScreenSize',
    'minimumBatteryLife',
  ];
  const numericField = numericFields.includes(expectedField)
    ? expectedField
    : 'maximumBudget';
  const numericValue = parseGuidedNumber(text, numericField);
  if (numericValue != null) return { [numericField]: numericValue };
  return null;
}

function parseGuidedNumber(text, expectedField) {
  const patterns = {
    maximumBudget: /^\$?(\d[\d,]*(?:\.\d+)?)$/,
    minimumScreenSize: /^(\d+(?:\.\d+)?)\s*(?:-?\s*(?:in|inch|inches)|["”])?$/,
    minimumBatteryLife: /^(\d+(?:\.\d+)?)\s*(?:-?\s*(?:h|hr|hrs|hour|hours))?(?:\s+of\s+battery\s+life)?$/,
  };
  const pattern = patterns[expectedField] ?? patterns.maximumBudget;
  const match = text.match(pattern);
  return match ? Number(match[1].replaceAll(',', '')) : null;
}

function emptyParsedInput() {
  return {
    intent: 'unknown',
    preferences: {
      deviceType: null,
      useCase: null,
      maximumBudget: null,
      os: null,
      excludedOS: [],
      minimumScreenSize: null,
      minimumBatteryLife: null,
      priority: null,
    },
    changeField: null,
  };
}

function nullableEnum(values) {
  return {
    type: ['string', 'null'],
    enum: [null, ...values],
  };
}
