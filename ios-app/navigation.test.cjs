const { test } = require('node:test');
const assert = require('node:assert/strict');
const { classifyNavigation } = require('./navigation');
test('keeps authenticated app pages in the first-party webview', () => {
  assert.equal(classifyNavigation('https://cheffodoggo.com/recipes?x=1'), 'internal');
});
test('external shopping and support leave the webview', () => {
  for (const url of ['https://www.instacart.com/', 'mailto:support@cheffodoggo.com']) assert.equal(classifyNavigation(url), 'external');
});
test('rejects insecure, executable and malformed navigation', () => {
  for (const url of ['http://cheffodoggo.com', 'javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'bad-url']) assert.equal(classifyNavigation(url), 'blocked');
  assert.equal(classifyNavigation('https://cheffodoggo.com.attacker.example/'), 'external');
});
