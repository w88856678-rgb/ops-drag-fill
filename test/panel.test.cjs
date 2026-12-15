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
