import OpenAI from 'openai';

import { allowedIntents } from './fsm.js';
import {
  DEVICE_TYPES,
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
  'priority',
  'all',
];

export function usingOpenAI() {
  return hasKey;
}

export async function parseInput(state, userText, context = {}) {
  const allowed = allowedIntents(state);
  if (hasKey) {
    try {
      return await parseWithOpenAI(state, userText, allowed, context);
    } catch (error) {
      console.error(`OpenAI parsing failed: ${error.message}`);
    }
  }
  return {
    ...parseGuidedInput(state, userText, context),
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
          priority: nullableEnum(PRIORITIES),
        },
        required: [
          'deviceType',
          'useCase',
          'maximumBudget',
          'os',
          'excludedOS',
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
    safety_identifier: context.safetyIdentifier,
    instructions: [
      'Extract one customer message for a product recommendation flow.',
      'Return only information explicitly stated or clearly implied.',
      'Extract every preference present, even if several appear in one message.',
      'Do not repeat a saved preference unless the customer explicitly changes it.',
      'Map Mac to macos and iPhone or iOS to ios.',
      'Use no_preference only when the customer says they have no OS preference.',
      'For any OS except X, set os to no_preference and add X to excludedOS.',
      'Do not recommend products, answer the customer, or choose a conversation state.',
    ].join('\n'),
    input: [
      `Current state: ${state}`,
      `Allowed intents: ${allowed.join(', ')}`,
      `Saved preferences: ${JSON.stringify(context.preferences ?? {})}`,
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

export function parseGuidedInput(_state, userText) {
  const text = String(userText || '').trim();
  const lower = text.toLowerCase();
  const parsed = emptyParsedInput();

  if (lower === 'talk to an agent') {
    parsed.intent = 'request_agent';
    return parsed;
  }

  const changeField = {
    'change budget': 'maximumBudget',
    'change os': 'os',
    'change preferences': 'all',
    'change all preferences': 'all',
  }[lower];
  if (changeField) {
    parsed.intent = 'change_preferences';
    parsed.changeField = changeField;
    return parsed;
  }

  const preferences = parseGuidedPreference(lower);
  if (preferences) {
    parsed.intent = 'provide_preferences';
    parsed.preferences = { ...parsed.preferences, ...preferences };
  }
  return parsed;
}

function parseGuidedPreference(text) {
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
    'no os preference': { os: 'no_preference' },
    performance: { priority: 'performance' },
    portability: { priority: 'portability' },
    'battery life': { priority: 'battery_life' },
    price: { priority: 'price' },
    camera: { priority: 'camera' },
  };
  if (choices[text]) return choices[text];

  if (/^\$?\d[\d,]*$/.test(text)) {
    return { maximumBudget: Number(text.replaceAll('$', '').replaceAll(',', '')) };
  }
  return null;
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
