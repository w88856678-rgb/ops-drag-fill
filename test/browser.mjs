// Optional integration check. No connection to a real web form is required.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const ext = fileURLToPath(new URL('../',import.meta.url)).replace(/[\\/]$/, '');
const context = await chromium.launchPersistentContext('',{
  headless:true, channel:'chromium', executablePath:process.env.TEST_CHROMIUM || undefined,
  args:['--disable-extensions-except='+ext,'--load-extension='+ext]
});
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker',{timeout:9000});
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('chrome-extension://'+new URL(worker.url()).host+'/sidepanel.html');
  const get=id=>page.locator('#'+id);
  await get('pasteButton').click();
  await get('rawInput').fill('日期：2027-04-15\n场地：花园');
  await get('rawInput').press('Control+Enter');
  await get('filter').fill('场地');
  assert.equal(await page.locator('.field-card:visible').count(),1);
  await page.locator('.field-card:visible button').press('Enter');
  assert.equal(await get('selected-value').inputValue(),'花园');
  await get('selected-value').press('Escape');
  await get('editButton').click();
  await get('rawInput').fill('修改');
  await get('rawInput').press('Escape');
  await page.locator('.transfer summary').click();
  const [download]=await Promise.all([page.waitForEvent('download'),get('save-local').click()]);
  await get('clearButton').click();
  assert.equal(await page.locator('.field-card').count(),0);
  assert.equal(await get('selected-value').inputValue(),'');
  const restore=async yes=>{
    page.once('dialog',d=>yes?d.accept():d.dismiss());
    await get('load-local').setInputFiles(await download.path());
    await get('transfer-result').getByText(yes?/已恢复/:/已取消/).waitFor();
  };
  await restore(false);
  assert.equal(await page.locator('.field-card').count(),0);
  await restore(true);
  assert.equal(await page.locator('.field-card').count(),2);
  await page.goto(new URL('../demo.html',import.meta.url).href);
  const drop=(id,value)=>get(id).evaluate((input,text)=>{
    const dataTransfer=new DataTransfer();
    dataTransfer.setData('text/plain',text);
    input.dispatchEvent(new DragEvent('drop',{dataTransfer,cancelable:true}));
  },value);
  await drop('date','bad');await drop('code','test');await drop('place','花园');
  assert.equal(await get('date').inputValue(),'');
  assert.equal(await get('code').inputValue(),'DEMO');
  await get('accept').click();await drop('place','教室');
  await drop('title','活动');await get('title').fill('人工修改');
  await get('undo').click();
  assert.equal(await get('place').inputValue(),'花园');
  assert.equal(await get('title').inputValue(),'人工修改');
  assert.deepEqual(errors,[]);
  console.log('Side panel, backup, keyboard and demo form passed');
} finally {
  await context.close();
}
