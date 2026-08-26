const test = require('node:test');
const assert = require('node:assert/strict');

const { calculateAverageRating, buildRatingBreakdown } = require('../utils/reviewStats');

test('calculateAverageRating returns the average rating rounded to 1 decimal', () => {
  const avg = calculateAverageRating([
    { rating: 5 },
    { rating: 4 },
    { rating: 3 },
    { rating: 2 }
  ]);

  assert.equal(avg, 3.5);
});

test('buildRatingBreakdown includes all rating levels from 1 to 5', () => {
  const breakdown = buildRatingBreakdown([
    { rating: 5 },
    { rating: 5 },
    { rating: 3 },
    { rating: 2 }
  ]);

  assert.deepEqual(breakdown, { 1: 0, 2: 1, 3: 1, 4: 0, 5: 2 });
});
