const HOME = 'https://cheffodoggo.com';
function classifyNavigation(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.origin === HOME) return 'internal';
    if (url.protocol === 'https:' || url.protocol === 'mailto:' || url.protocol === 'tel:') return 'external';
  } catch { /* Reject malformed and executable URLs. */ }
  return 'blocked';
}
module.exports = { HOME, classifyNavigation };
