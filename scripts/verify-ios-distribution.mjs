import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const js = ts.transpile(readFileSync('src/utils/distribution.ts','utf8'), {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});
for (const [userAgent,search,store] of [
  ['Mobile Safari','',false], ['iPhone Mobile Safari','',false],
  ['Mobile CheffoDoggoIOS/2','',true], ['Mobile CheffoDoggoIOS/3','?a=1',true],
  ['Mobile CheffoDoggoIOS/12','',true],
  ['Android','?distribution=google-play',true], ['Android','',false]
]) {
  const exports = {};
  runInNewContext(js,{exports,navigator:{userAgent},window:{location:{search,href:'https://cheffodoggo.com/'+search},history:{replaceState(){}}},sessionStorage:{getItem(){},setItem(){}},URLSearchParams,URL});
  assert.equal(exports.isStoreApp(),store);
  assert.equal(exports.isIosApp(),userAgent.includes('CheffoDoggoIOS'));
  assert.equal(exports.sellsThroughApple(),/CheffoDoggoIOS\/([3-9]|\d\d)/.test(userAgent));
  if (store) assert.throws(exports.requireWebBilling,/not available/);
  else assert.doesNotThrow(exports.requireWebBilling);
}

// The page must show Apple's plans before it falls back to the no-purchases
// screen, and the check must sit in the page itself, not in a click handler.
const page = ts.createSourceFile('Pricing.tsx', readFileSync('src/pages/Pricing/index.tsx','utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const component = page.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'PricingPage');
const guards = component.body.statements.filter(ts.isIfStatement).map(node => node.getText());
assert.match(guards[0], /^if \(sellsThroughApple\(\)\) return .*<ApplePlans \/>/);
assert.match(guards[1], /^if \(isStoreApp\(\)\) return .*<AndroidAccess \/>/);
console.log('Seven distribution checks and the iPhone plans screen check passed');
