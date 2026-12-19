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

test('tabular pastes preserve embedded lines, quoted tabs, double quotes and duplicate rows', () => {
  const text = '标题\t纸船\r\n备注\t"第一行\r\n时间：10:30\r\n地点：花园"\r\n备注\t"甲\t乙，""到场"""\r编号\t00019';
  const cards = makeCards(text);
  assert.deepEqual(cards.fields, [
    {key:'标题',value:'纸船'},
    {key:'备注',value:'第一行\n时间：10:30\n地点：花园'},
    {key:'备注',value:'甲\t乙，"到场"'},
    {key:'编号',value:'00019'}
  ]);
  assert.deepEqual(readCards(Buffer.from(backupCards(cards))), cards);
});

test('do not attach a blank field or an unfinished cell to the previous value', () => {
  for (const text of ['\t内容','名称\t','前\t一\n后\t\n末\t三','前\t一\n\t下一项',
                      '空白\t"  "','备注\t"两行\n文字','备注\t"内容"多余']) {
    assert.throws(() => makeCards(text), /表格/);
  }
});

test('standalone quotes, mixed plain lines and a quoted key keep their meaning', () => {
  const cards = makeCards('说明：开头\r"一段话"\r"列\t名"\t"  正文  "\n日期\t10:30');
  assert.deepEqual(cards.fields, [
    {key:'说明', value:'开头\n"一段话"'},
    {key:'列\t名',value:'  正文  '},
    {key:'日期',value:'10:30'}
  ]);
});

test('a multiline column name may contain escaped quotes before the first tab', () => {
  const raw = '"长\r\n""标题"""\t"一\n二"\r\n编号\t01';
  const cards = makeCards(raw);
  assert.deepEqual(cards.fields, [
    {key:'长\n"标题"',value:'一\n二'}, {key:'编号',value:'01'}
  ]);
  assert.deepEqual(readCards(Buffer.from(backupCards(cards))), cards);
});

test('restore summary matches repeated fields by value first and reveals counts only', () => {
  const {compareCards} = require('../fields.js');
  const before = makeCards('标签：叶子\n标签：石头\n标签：叶子\n场地：花园').fields;
  const after = makeCards('标签：石头\n标签：叶子\n标签：种子\n日期：周六').fields;
  const saved = JSON.stringify([before, after]);
  assert.deepEqual(compareCards(before, after), {added:1, removed:1, changed:1, unchanged:2});
  assert.deepEqual(compareCards(before, before.slice().reverse()),
    {added:0, removed:0, changed:0, unchanged:4});
  assert.equal(JSON.stringify([before, after]), saved);
});

test('restore preview accounts for extra copies and empty panels', () => {
  const {compareCards} = require('../fields.js');
  const rows = makeCards('类型：甲\n类型：甲').fields;
  assert.deepEqual(compareCards([], rows), {added:2, removed:0, changed:0, unchanged:0});
  assert.deepEqual(compareCards(rows, rows.slice(1)), {added:0, removed:1, changed:0, unchanged:1});
  assert.deepEqual(compareCards(rows, []), {added:0, removed:2, changed:0, unchanged:0});
});
