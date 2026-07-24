import assert from 'node:assert/strict';
import test from 'node:test';

import { CATALOG } from '../src/catalog.js';
import { recommendProducts } from '../src/recommender.js';

test('contains five products in each requested family', () => {
  const counts = CATALOG.reduce((result, product) => {
    result[product.family] ??= [];
    result[product.family].push(product);
    return result;
  }, {});

  assert.equal(CATALOG.length, 25);
  assert.equal(counts.Windows.length, 5);
  assert.equal(counts.macOS.length, 5);
  assert.equal(counts.ChromeOS.length, 5);
  assert.equal(counts.Android.length, 5);
  assert.equal(counts.iPhone.length, 5);
});

test('uses unique IDs and valid prices', () => {
  const ids = new Set(CATALOG.map((product) => product.id));

  assert.equal(ids.size, CATALOG.length);
  assert.ok(CATALOG.every((product) => product.price > 0));
});

test('filters recommendations by product type, OS, and budget', () => {
  const products = recommendProducts({
    deviceType: 'computer',
    useCase: 'programming',
    maximumBudget: 1000,
    os: 'windows',
    priority: 'performance',
  });

  assert.ok(products.length > 0);
  assert.equal(products.length, 3);
  assert.ok(products.every((product) => product.deviceType === 'computer'));
  assert.ok(products.every((product) => product.os === 'windows'));
  assert.ok(products.every((product) => product.price <= 1000));
});

test('returns no products when hard filters cannot be met', () => {
  const products = recommendProducts({
    deviceType: 'phone',
    useCase: 'photography',
    maximumBudget: 300,
    os: 'ios',
    priority: 'camera',
  });

  assert.deepEqual(products, []);
});

test('returns every product that passes the hard filters', () => {
  const products = recommendProducts({
    deviceType: 'phone',
    useCase: 'everyday',
    maximumBudget: 2000,
    os: 'android',
    priority: 'battery_life',
  });

  assert.equal(products.length, 5);
  assert.ok(products.every((product) => product.os === 'android'));
});

test('removes explicitly excluded operating systems', () => {
  const products = recommendProducts({
    deviceType: 'computer',
    useCase: 'programming',
    maximumBudget: 3000,
    os: 'no_preference',
    excludedOS: ['chromeos'],
    priority: 'performance',
  });

  assert.equal(products.length, 10);
  assert.ok(products.every((product) => product.os !== 'chromeos'));
});
