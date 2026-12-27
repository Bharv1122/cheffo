// Checks a message from the web page before it reaches StoreKit.
const { classifyNavigation } = require('./navigation');
const ACTIONS = ['plans', 'buy', 'transactions', 'finish', 'manage'];

function parseStoreMessage(data, pageUrl) {
  if (classifyNavigation(pageUrl) !== 'internal' || typeof data !== 'string' || data.length > 4000) return null;
  let message;
  try { message = JSON.parse(data); } catch { return null; }
  if (!message || message.source !== 'cheffo-store' || typeof message.id !== 'string' || !ACTIONS.includes(message.action)) return null;
  if (message.action === 'buy' && (typeof message.plan !== 'string' || typeof message.account !== 'string')) return null;
  if (message.action === 'finish' && typeof message.transaction !== 'string') return null;
  return message;
}

// JSON is safe inside a script except for these two line separators.
function storeEventScript(detail) {
  const json = JSON.stringify(detail).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `window.dispatchEvent(new CustomEvent('cheffo-store',{detail:${json}}));true;`;
}
module.exports = { parseStoreMessage, storeEventScript };
