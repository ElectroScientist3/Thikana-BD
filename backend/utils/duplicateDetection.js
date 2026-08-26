const stringSimilarity = require('string-similarity');

function normalizeText(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyDuplicate(existingTitle, existingAddress, newTitle, newAddress) {
  const titleScore = stringSimilarity.compareTwoStrings(
    normalizeText(existingTitle),
    normalizeText(newTitle)
  );

  const addressScore = stringSimilarity.compareTwoStrings(
    normalizeText(existingAddress),
    normalizeText(newAddress)
  );

  const overallScore = (titleScore * 0.6) + (addressScore * 0.4);
  return overallScore > 0.8;
}

module.exports = { isLikelyDuplicate };
