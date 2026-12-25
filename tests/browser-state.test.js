'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
test('browser retry reuses submission UUID and saved refresh sends no request', async () => {
  const storage = new Map([['mbti_answers',JSON.stringify(Array(20).fill(0))]]);
  const calls = [];
  let succeeds = false;
  const context = {
    crypto, ANSWERS_KEY:'mbti_answers', showToast() {},
    sessionStorage:{ getItem:key=>storage.get(key) || null, setItem:(key,value)=>storage.set(key,value) },
    fetch:async (url,options)=>{
      calls.push(JSON.parse(options.body));
      return { ok:succeeds, json:async()=>({ok:true,id:42}) };
    },
  };
  const source = fs.readFileSync('public/js/result.js','utf8');
  const start=source.indexOf('async function saveResultAsync(');
  const end=source.indexOf('\nfunction redirectHome()',start);
  vm.runInNewContext(source.slice(start,end)+'\nthis.saveResultAsync=saveResultAsync;',context);
  await context.saveResultAsync();
  assert.equal(storage.has('mbti_saved_submission'),false);
  succeeds=true;
  await context.saveResultAsync();
  assert.equal(calls[0].submission_id,calls[1].submission_id);
  assert.match(calls[0].submission_id,/^[0-9a-f-]{36}$/);
  assert.deepEqual(Object.keys(calls[0]).sort(),['answers','submission_id']);
  assert.equal(storage.get('mbti_saved_id'),'42');
  await context.saveResultAsync();
  assert.equal(calls.length,2);
});
test('stats renders unknown historical codes and preserves total explanation', () => {
  const body = { innerHTML:'' };
  const context = { document:{getElementById:()=>body} };
  const source = fs.readFileSync('public/js/stats.js','utf8').replace(/loadStats\(\);\s*$/,'');
  vm.runInNewContext(source+'\nthis.renderStats=renderStats;this.renderEmpty=renderEmpty;',context);
  context.renderStats({total:1502,by_code:{TURBO:1501,'<unknown>':1},percentages:{TURBO:1501/1502,'<unknown>':1/1502}});
  assert.ok(body.innerHTML.includes('历史其他角色：&lt;unknown&gt;'));
  assert.ok(body.innerHTML.includes('总测试次数'));
  assert.ok(body.innerHTML.includes('不代表独立人数'));
  assert.ok(body.innerHTML.includes('1501 次'));
  context.renderEmpty();
  assert.ok(body.innerHTML.includes('还没有测试数据'));
});
