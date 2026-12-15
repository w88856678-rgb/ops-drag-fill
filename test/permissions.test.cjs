const {test}=require('node:test');
const assert=require('node:assert/strict');
const manifest=require('../manifest.json');
test('the side panel requires no page access or automatic clipboard permissions',()=>{
 assert.deepEqual(manifest.permissions,['sidePanel']);
 for (const key of ['host_permissions','optional_host_permissions','content_scripts'])
   assert.equal(manifest[key],undefined);
});
