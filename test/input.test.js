import assert from 'node:assert/strict';
import test from 'node:test';

import { STATES } from '../src/fsm.js';
import { parseGuidedInput } from '../src/input.js';

test('accepts a guided product-type choice', () => {
  const result = parseGuidedInput(STATES.COLLECTING, 'Computer');

  assert.equal(result.intent, 'provide_preferences');
  assert.equal(result.preferences.deviceType, 'computer');
});

test('accepts a guided use-case choice', () => {
  const result = parseGuidedInput(STATES.COLLECTING, 'Programming');

  assert.equal(result.intent, 'provide_preferences');
  assert.equal(result.preferences.useCase, 'programming');
});

test('accepts a numeric budget', () => {
  const result = parseGuidedInput(STATES.COLLECTING, '$1,500');

  assert.equal(result.intent, 'provide_preferences');
  assert.equal(result.preferences.maximumBudget, 1500);
});

test('accepts a guided OS choice', () => {
  const result = parseGuidedInput(STATES.COLLECTING, 'No OS preference');

  assert.equal(result.intent, 'provide_preferences');
  assert.equal(result.preferences.os, 'no_preference');
});

test('accepts a guided priority choice', () => {
  const result = parseGuidedInput(STATES.COLLECTING, 'Battery life');

  assert.equal(result.intent, 'provide_preferences');
  assert.equal(result.preferences.priority, 'battery_life');
});

test('recognizes a guided preference change', () => {
  const result = parseGuidedInput(STATES.COLLECTING, 'Change budget');

  assert.equal(result.intent, 'change_preferences');
  assert.equal(result.changeField, 'maximumBudget');
});

test('recognizes the agent button', () => {
  const result = parseGuidedInput(STATES.COLLECTING, 'Talk to an agent');

  assert.equal(result.intent, 'request_agent');
});

test('does not imitate natural-language understanding', () => {
  const result = parseGuidedInput(
    STATES.COLLECTING,
    'I need a lightweight Windows laptop under $1,200',
  );

  assert.equal(result.intent, 'unknown');
});
