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
test('the change list reports the original value; accepting establishes the next baseline',()=>{
 const stack=createUndo(),field={value:'A'};
 stack.apply(field,'B'); stack.apply(field,'C');
 assert.deepEqual(stack.preview(),[{field,original:'A',after:'C'}]);
 stack.accept();assert.equal(stack.restore(),0);
 stack.apply(field,'D');stack.restore();assert.equal(field.value,'C');
});
