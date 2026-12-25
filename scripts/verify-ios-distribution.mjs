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
console.log('Seven distribution checks passed');
