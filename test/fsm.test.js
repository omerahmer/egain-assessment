import assert from 'node:assert/strict';
import test from 'node:test';

import {
  advance,
  createSession,
  initialQuickReplies,
  STATES,
} from '../src/fsm.js';

const completePreferences = {
  deviceType: 'computer',
  useCase: 'programming',
  maximumBudget: 1200,
  os: 'windows',
  priority: 'portability',
};

test('starts with guided product-type choices', () => {
  assert.deepEqual(initialQuickReplies(), [
    { label: 'Computer', value: 'Computer' },
    { label: 'Phone', value: 'Phone' },
  ]);
});

test('returns recommendations when all preferences are present', () => {
  const session = createSession();
  const result = advance(session, {
    intent: 'provide_preferences',
    preferences: completePreferences,
  });

  assert.equal(session.state, STATES.END);
  assert.equal(result.done, true);
  assert.equal(result.products.length, 3);
  assert.ok(result.products.every((product) => product.os === 'windows'));
  assert.ok(result.products.every((product) => product.price <= 1200));
});

test('asks only for the next missing preference', () => {
  const session = createSession();
  const result = advance(session, {
    intent: 'provide_preferences',
    preferences: { deviceType: 'computer' },
  });

  assert.equal(session.state, STATES.COLLECTING);
  assert.match(result.messages.join(' '), /mainly use/i);
  assert.deepEqual(result.preferenceSummary, ['Computer']);
});

test('repeats the current question after invalid input', () => {
  const session = createSession();
  advance(session, {
    intent: 'provide_preferences',
    preferences: { deviceType: 'computer' },
  });

  const result = advance(session, { intent: 'unknown' });

  assert.match(
    result.messages.join(' '),
    /wrong kind of input.*valid use case again/i,
  );
  assert.ok(result.quickReplies.some((reply) => reply.value === 'Programming'));
  assert.ok(result.quickReplies.every((reply) => reply.value !== 'Phone'));
});

test('rejects an answer for the wrong preference field', () => {
  const session = createSession();
  advance(session, {
    intent: 'provide_preferences',
    preferences: { deviceType: 'computer' },
  });

  const result = advance(session, {
    intent: 'provide_preferences',
    preferences: { maximumBudget: 1000 },
  });

  assert.equal(session.preferences.maximumBudget, 1000);
  assert.match(result.messages.join(' '), /valid use case again/i);
});

test('accepts any OS except ChromeOS and asks for the next missing field', () => {
  const session = createSession();
  const firstResult = advance(session, {
    intent: 'provide_preferences',
    preferences: {
      deviceType: 'computer',
      useCase: 'programming',
      maximumBudget: 3000,
      os: 'no_preference',
      excludedOS: ['chromeos'],
    },
  });

  assert.equal(session.preferences.os, 'no_preference');
  assert.deepEqual(session.preferences.excludedOS, ['chromeos']);
  assert.match(firstResult.messages.join(' '), /matters most/i);

  const result = advance(session, {
    intent: 'provide_preferences',
    preferences: { priority: 'performance' },
  });

  assert.equal(session.state, STATES.END);
  assert.equal(result.products.length, 10);
  assert.ok(result.products.every((product) => product.os !== 'chromeos'));
});

test('finds no match when the budget is too low', () => {
  const session = createSession();
  const result = advance(session, {
    intent: 'provide_preferences',
    preferences: {
      deviceType: 'phone',
      useCase: 'photography',
      maximumBudget: 300,
      os: 'ios',
      priority: 'camera',
    },
  });

  assert.equal(session.state, STATES.COLLECTING);
  assert.deepEqual(result.messages, ['No products match your current preferences.']);
});

test('can change a preference after finding no matches', () => {
  const session = createSession();
  advance(session, {
    intent: 'provide_preferences',
    preferences: {
      deviceType: 'phone',
      useCase: 'photography',
      maximumBudget: 300,
      os: 'ios',
      priority: 'camera',
    },
  });

  const result = advance(session, {
    intent: 'change_preferences',
    changeField: 'maximumBudget',
    preferences: { maximumBudget: 1000 },
  });

  assert.equal(session.state, STATES.END);
  assert.ok(result.products.length > 0);
});

test('does not accept more input after showing results', () => {
  const session = createSession();
  advance(session, {
    intent: 'provide_preferences',
    preferences: completePreferences,
  });

  const result = advance(session, { intent: 'unknown' });

  assert.equal(session.state, STATES.END);
  assert.deepEqual(result.messages, ['This conversation has ended.']);
});

test('hands off after three failures in the same state', () => {
  const session = createSession();
  advance(session, { intent: 'off_topic' });
  advance(session, { intent: 'off_topic' });
  assert.equal(session.state, STATES.COLLECTING);

  advance(session, { intent: 'off_topic' });
  assert.equal(session.state, STATES.END);
});

test('counts repeated incompatible OS choices as failures', () => {
  const session = createSession();
  advance(session, {
    intent: 'provide_preferences',
    preferences: { deviceType: 'computer' },
  });

  for (let attempt = 0; attempt < 3; attempt += 1) {
    advance(session, {
      intent: 'provide_preferences',
      preferences: { os: 'android' },
    });
  }

  assert.equal(session.state, STATES.END);
});

test('explicitly rejects an incompatible OS and asks for it again', () => {
  const session = createSession();
  advance(session, {
    intent: 'provide_preferences',
    preferences: { deviceType: 'computer' },
  });

  const result = advance(session, {
    intent: 'provide_preferences',
    preferences: { os: 'android' },
  });

  assert.match(
    result.messages.join(' '),
    /not valid for a computer.*compatible OS again/i,
  );
  assert.ok(result.quickReplies.some((reply) => reply.value === 'Windows'));
  assert.ok(result.quickReplies.every((reply) => reply.value !== 'Android'));
});
