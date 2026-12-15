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
