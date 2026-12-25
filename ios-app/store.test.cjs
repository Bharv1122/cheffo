const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseStoreMessage, storeEventScript } = require('./store');
const home = 'https://cheffodoggo.com/pricing';
const send = (message, url = home) => parseStoreMessage(JSON.stringify({ source: 'cheffo-store', id: '1', ...message }), url);
test('accepts known actions from the app\'s own pages', () => {
  assert.equal(send({ action: 'plans' }).action, 'plans');
  assert.equal(send({ action: 'buy', plan: 'p', account: 'a' }).plan, 'p');
});
test('rejects other sites, unknown actions and malformed messages', () => {
  assert.equal(send({ action: 'plans' }, 'https://cheffodoggo.com.attacker.example/'), null);
  assert.equal(send({ action: 'erase' }), null);
  assert.equal(send({ action: 'buy', plan: 'p' }), null);
  assert.equal(send({ action: 'finish' }), null);
  assert.equal(parseStoreMessage('not json', home), null);
  assert.equal(parseStoreMessage(JSON.stringify({ id: '1', action: 'plans' }), home), null);
});
test('replies cannot break out of the script', () => {
  let got;
  const window = { dispatchEvent: event => { got = event.detail; } };
  class CustomEvent { constructor(_name, init) { this.detail = init.detail; } }
  const value = 'a\u2028"</script>\'b';
  new Function('window', 'CustomEvent', storeEventScript({ value }))(window, CustomEvent);
  assert.equal(got.value, value);
});
