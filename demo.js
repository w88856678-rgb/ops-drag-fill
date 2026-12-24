'use strict';
const undo = document.getElementById('undo');
const report = document.getElementById('report');
const originals = createUndo();
const display = value => value || '空白';
const accept = document.getElementById('accept');
function showChanges() {
  const messages=originals.preview().map(({field,original,after})=>{
    const row=document.createElement('li');
    row.textContent=field.labels[0].firstChild.textContent+'　'+display(original)+' → '+display(after);
    return row;
  });
  document.getElementById('changes').replaceChildren(...messages);
  undo.disabled = accept.disabled = !messages.length;
}
accept.onclick=()=>{
  originals.accept();
  showChanges();
  report.textContent='已保留当前字段。下一轮从这些值开始。';
};
document.querySelectorAll('input, select, textarea').forEach(control => {
  control.addEventListener('input', () => {
    originals.forget(control);
    showChanges();
  });
  control.addEventListener('dragover', event => event.preventDefault());
  control.addEventListener('drop', event => {
    event.preventDefault();
    const raw = event.dataTransfer.getData('text/plain');
    if (control.readOnly || control.disabled || !raw.trim()) {
      report.textContent = '只读或空白，不改动。';
      return;
    }
    const multiline = control.tagName === 'TEXTAREA';
    if (!multiline && /[\r\n]/.test(raw.trim())) {
      report.textContent = '多行内容请拖到「完整资料」，当前字段未修改。';
      return;
    }
    const next = multiline ? raw.replace(/\r\n?/g, '\n') : raw.trim();
    const test = control.cloneNode(true);
    test.value = next;
    if (test.value !== next || (test.maxLength > 0 && next.length > test.maxLength)) {
      report.textContent = '当前字段不接受此值。';
      return;
    }
    const before = control.value;
    if (before === next) return;
    originals.apply(control,next);
    report.textContent = [display(before), display(next)].join(' → ');
    showChanges();
  });
});
undo.onclick = () => {
  const restored = originals.restore();
  showChanges();
  report.textContent = '已恢复 ' + restored + ' 个字段，保留手动修改。';
};
