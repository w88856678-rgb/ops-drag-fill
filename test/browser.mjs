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
  const dropText = text => get('dropZone').evaluate((zone, value) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/plain', value);
    zone.dispatchEvent(new DragEvent('drop', { dataTransfer, cancelable: true }));
  }, text);
  await get('rawInput').fill('场地：草稿');
  await dropText('{"":"空白字段名"}');
  assert.equal(await get('rawInput').inputValue(), '场地：草稿');
  page.once('dialog', d => d.dismiss());
  await dropText('场地：展厅');
  assert.equal(await get('rawInput').inputValue(), '场地：草稿');
  assert.equal(await page.locator('.field-card').count(), 0);
  page.once('dialog', d => d.accept());
  await dropText('场地：展厅');
  assert.equal(await page.locator('.field-value').innerText(), '展厅');
  await get('editButton').click();
  await get('rawInput').fill('字段：编辑中');
  await get('editButton').click();
  assert.equal(await get('rawInput').inputValue(), '字段：编辑中');
  for (const key of ['Escape', 'Enter']) {
    for (const ime of [{isComposing:true}, {keyCode:229}]) {
      await get('rawInput').evaluate((input, opts) => {
        input.dispatchEvent(new KeyboardEvent('keydown', opts));
      }, {key, ctrlKey:key === 'Enter', bubbles:true, ...ime});
      assert.equal(await get('rawInput').inputValue(), '字段：编辑中');
      assert.equal(await page.locator('.field-value').innerText(), '展厅');
    }
  }
  const broken = '{"标题":"草稿"';
  await get('rawInput').fill(broken);
  await get('saveButton').click();
  assert.equal(await get('rawInput').inputValue(), broken);
  assert.equal(await page.locator('.field-value').innerText(), '展厅');
  const longNumber = String(2n ** 53n + 1n);
  await get('rawInput').fill(`{"数值":${longNumber},"数值":1.20}`);
  await get('saveButton').click();
  assert.deepEqual(await page.locator('.field-value').allTextContents(), [longNumber, '1.20']);
  await page.locator('.field-card button').first().click();
  assert.equal(await get('selected-value').inputValue(), longNumber);
  await get('editButton').click();
  await get('rawInput').fill('备注\t"第一行\n时间：10:30"\n序号\t00019');
  await get('saveButton').click();
  assert.deepEqual(await page.locator('.field-value').allTextContents(), ['第一行\n时间：10:30', '00019']);
  await get('editButton').click();
  for (const bad of ['备注\t"缺少结尾', '序号\t', '\t无标题']) {
    await get('rawInput').fill(bad);
    await get('saveButton').click();
    assert.equal(await get('rawInput').inputValue(), bad);
    assert.equal(await page.locator('.field-card').count(), 2);
    assert.equal(await page.locator('.field-value').last().textContent(), '00019');
  }
  await get('rawInput').fill('日期：2027-04-15\n场地：花园');
  await get('rawInput').press('Control+Enter');
  await get('filter').fill('场地');
  assert.equal(await page.locator('.field-card:visible').count(),1);
  await page.locator('.field-card:visible button').press('Enter');
  assert.equal(await get('selected-value').inputValue(),'花园');
  const visibleButton=page.locator('.field-card:visible button');
  assert.equal(await visibleButton.getAttribute('aria-expanded'),'true');
  await get('selected-value').press('Escape');
  assert.equal(await visibleButton.evaluate(button=>button===document.activeElement),true);
  assert.equal(await visibleButton.getAttribute('aria-expanded'),'false');
  await visibleButton.click();
  await get('filter').fill('花园');
  assert.equal(await get('selected-value').inputValue(),'花园');
  await get('filter').fill('日期');
  assert.equal(await get('selected-value').inputValue(),'');
  assert.ok(await get('copy-area').isHidden());
  await visibleButton.click();
  assert.equal(await get('selected-value').inputValue(),'2027-04-15');
  await get('editButton').click();
  assert.ok(await get('copy-area').isHidden());
  assert.equal(await get('selected-value').inputValue(),'');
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
  await get('editButton').click();
  await get('rawInput').fill('场地：教室\n备注：彩排');
  await get('saveButton').click();
  await get('editButton').click();
  const draft = '场地：修改中';
  await get('rawInput').fill(draft);
  const warnings = [];
  const dismiss = dialog => { warnings.push(dialog.message()); return dialog.dismiss(); };
  page.once('dialog', dismiss);
  await get('save-local').click();
  assert.match(warnings[0], /上次生成/);
  page.once('dialog', dismiss);
  await get('load-local').setInputFiles(await download.path());
  await get('transfer-result').getByText(/已取消/).waitFor();
  assert.match(warnings[1], /新增 1 张，移除 1 张，修改 1 张，相同 0 张/);
  assert.match(warnings[1], /编辑将丢失/);
  assert.doesNotMatch(warnings[1], /花园|教室|彩排|修改中|场地|备注/);
  assert.equal(await get('rawInput').inputValue(), draft);
  assert.deepEqual(await page.locator('.field-value').allTextContents(), ['教室','彩排']);
  await restore(true);
  assert.equal(await get('rawInput').inputValue(), '');
  assert.deepEqual(await page.locator('.field-value').allTextContents(), ['2027-04-15','花园']);
  const fullText=await get('allCard').evaluate(card=>{
    const dataTransfer=new DataTransfer();
    card.dispatchEvent(new DragEvent('dragstart',{dataTransfer,cancelable:true}));
    return dataTransfer.getData('text/plain');
  });
  assert.equal(fullText,'日期：2027-04-15\n场地：花园');
  await page.goto(new URL('../demo.html',import.meta.url).href);
  const drop=(id,value)=>get(id).evaluate((input,text)=>{
    const dataTransfer=new DataTransfer();
    dataTransfer.setData('text/plain',text);
    input.dispatchEvent(new DragEvent('drop',{dataTransfer,cancelable:true}));
  },value);
  const originalTitle=await get('title').inputValue();
  await drop('title',fullText);
  assert.equal(await get('title').inputValue(),originalTitle);
  assert.match(await get('report').textContent(),/多行内容/);
  await drop('notes',fullText);
  assert.equal(await get('notes').inputValue(),fullText);
  assert.ok((await get('changes').innerText()).includes(fullText));
  await get('undo').click();
  assert.equal(await get('notes').inputValue(),'');
  await drop('notes',' 第一行\r\n\t第二行 ');
  assert.equal(await get('notes').inputValue(),' 第一行\n\t第二行 ');
  await get('accept').click();
  await drop('notes','  \n ');
  assert.equal(await get('notes').inputValue(),' 第一行\n\t第二行 ');
  await drop('notes',fullText);
  await get('undo').click();
  assert.equal(await get('notes').inputValue(),' 第一行\n\t第二行 ');
  await drop('notes',fullText);
  await get('notes').fill('手写一段\n保留两行');
  await drop('date','bad');await drop('code','test');await drop('place','花园');
  assert.equal(await get('date').inputValue(),'');
  assert.equal(await get('code').inputValue(),'DEMO');
  await get('accept').click();await drop('place','教室');
  await drop('title','活动');await get('title').fill('人工修改');
  await get('undo').click();
  assert.equal(await get('place').inputValue(),'花园');
  assert.equal(await get('title').inputValue(),'人工修改');
  assert.equal(await get('notes').inputValue(),'手写一段\n保留两行');
  assert.deepEqual(errors,[]);
  console.log('Side panel, backup, keyboard and demo form passed');
} finally {
  await context.close();
}
