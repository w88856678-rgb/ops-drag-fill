const {test} = require('node:test');
const assert = require('node:assert/strict');
const {parseText} = require('../fields.js');

test('timestamps inside pasted rows are values and numbered labels keep their digits', () => {
  assert.deepEqual(parseText('日期\t10:30\r\n2026目标：按时完成\n1. 地点：花园'), [
    {key:'日期',value:'10:30'}, {key:'2026目标',value:'按时完成'}, {key:'地点',value:'花园'},
  ]);
  assert.deepEqual(parseText('  数字\t0  '),[{key:'数字',value:'0'}]);
});

test('no silent loss when a value spans lines or a label occurs twice', () => {
  assert.deepEqual(parseText('标题：初稿\n第二段\n标题：终稿'),[
    {key:'标题',value:'初稿\n第二段'}, {key:'标题',value:'终稿'},
  ]);
  assert.deepEqual(parseText('未分组的文字'),[{key:'完整内容',value:'未分组的文字'}]);
  assert.deepEqual(parseText(' \r\n'),[]);
});

const {makeCards,backupCards,readCards}=require('../fields.js');
test('backup roundtrip retains repeated labels without exporting other state',()=>{
  const input = makeCards('名字：春\n名字：夏\n行二');
  const bytes = Buffer.from(backupCards({...input,other:'ignored'}));
  assert.deepEqual(readCards(bytes),input);
  assert.ok(!bytes.includes('ignored'));
});
test('reject invalid backups and oversized pastes',()=>{
  for(const v of ['{}','{','{"format":"ops-drag-fill-v2","text":"a"}'])
    assert.throws(()=>readCards(Buffer.from(v)));
  assert.throws(()=>makeCards('a'.repeat(100001)));
  assert.throws(()=>makeCards('名字：字\n'.repeat(501)));
  assert.throws(()=>makeCards('{" ":"a"}'));
});

test('search normalizes width, case and multiple keywords without changing cards',()=>{
 const {matches}=require('../fields.js');
 const field=Object.freeze({key:'活动编号',value:'AB３'});
 assert.equal(matches(field,'编号 ab3'),true);
 assert.equal(matches(field,'编号 AB4'),false);
 assert.equal(matches(field,'   '),true);
});

test('JSON retains source order, repeated labels and unrounded numeric values', () => {
  const longNumber = String(2n ** 53n + 1n);
  const text = `{"7":${longNumber}, "3":-0, "7":1.2300, "指数":1e400}`;
  const cards = makeCards(text);
  assert.deepEqual(cards.fields, [
    {key:'7',value:longNumber}, {key:'3',value:'-0'},
    {key:'7',value:'1.2300'}, {key:'指数',value:'1e400'}
  ]);
  assert.deepEqual(readCards(Buffer.from(backupCards(cards))), cards);
});

test('quoted punctuation and nested structures do not cut a value into separate fields', () => {
  const key = '叶子 "一", [二]';
  const nested = '[{"label":"a,b:}", "size":1.00}, false, null]';
  const value = 'a"b,c:d\\tail\n下一行';
  const text = `{\n ${JSON.stringify(key)} : ${JSON.stringify(value)}, "详情": ${nested}, "空":null}`;
  assert.deepEqual(makeCards(text).fields, [
    {key,value}, {key:'详情',value:nested}, {key:'空',value:'null'}
  ]);
  assert.deepEqual(makeCards(String.raw`{"a":true,"\u0061":false}`).fields, [
    {key:'a',value:'true'}, {key:'a',value:'false'}
  ]);
});

test('malformed JSON and ambiguous backups are rejected before replacing cards', () => {
  assert.throws(() => makeCards('{"未完成":"草稿"'), /JSON/);
  assert.throws(() => makeCards('{"标题":"示例",}'), /JSON/);
  assert.throws(() => makeCards('{}'));
  assert.throws(() => makeCards('{' + Array(501).fill('"x":1').join(',') + '}'));
  const bad = String.raw`{"format":"ops-drag-fill-v1","text":"A","\u0074ext":"B"}`;
  assert.throws(() => readCards(Buffer.from(bad)));
});
