const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createUndo}=require('../undo.js');
test('repeat drops, manual corrections and the next round have separate boundaries',()=>{
 const stack=createUndo(),a={value:'old'},b={value:''};
 stack.apply(a,'first'); stack.apply(a,'second'); stack.apply(b,'third');
 b.value='typed';
 assert.equal(stack.restore(),1);
 assert.equal(a.value,'old'); assert.equal(b.value,'typed');
 stack.apply(b,'again'); stack.apply(a,'new'); a.readOnly=true;
 assert.equal(stack.restore(),1); assert.equal(a.value,'new'); assert.equal(b.value,'typed');
 stack.apply(b,'before'); stack.apply(b,'typed'); assert.equal(stack.size,0);
});
