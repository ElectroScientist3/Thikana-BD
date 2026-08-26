const test = require('node:test');
const assert = require('node:assert/strict');

const { isLikelyDuplicate } = require('../utils/duplicateDetection');

test('detects duplicate listings with similar title and address', () => {
  const result = isLikelyDuplicate(
    '2 Bedroom Flat in Dhanmondi',
    'House 14, Dhanmondi, Dhaka',
    '2 Bed Flat in Dhanmondi',
    '14, Dhanmondi, Dhaka'
  );

  assert.equal(result, true);
});

test('ignores unrelated listings', () => {
  const result = isLikelyDuplicate(
    'Luxury Family Home in Gulshan',
    'Road 11, Gulshan, Dhaka',
    'Office Space in Chittagong',
    'Agrabad, Chattogram'
  );

  assert.equal(result, false);
});
