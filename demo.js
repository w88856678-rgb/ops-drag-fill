'use strict';
const undo = document.getElementById('undo');
const report = document.getElementById('report');
const originals = new Map();
const display = value => value || '空白';
document.querySelectorAll('input, select').forEach(control => {
  control.addEventListener('dragover', event => event.preventDefault());
  control.addEventListener('drop', event => {
    event.preventDefault();
    const next = event.dataTransfer.getData('text/plain').trim();
    if (control.readOnly || !next) {
      report.textContent = '只读或空白，不改动。';
      return;
    }
    const test = control.cloneNode(true);
    test.value = next;
    if (test.value !== next || (test.maxLength > 0 && next.length > test.maxLength)) {
      report.textContent = '当前字段不接受此值。';
      return;
    }
    const before = control.value;
    if (before === next) return;
    if (!originals.has(control)) originals.set(control, before);
    control.value = next;
    report.textContent = [display(before), display(next)].join(' → ');
    undo.disabled = false;
  });
});
undo.onclick = () => {
  for (const [field, value] of originals) field.value = value;
  originals.clear();
  undo.disabled = true;
  report.textContent = '已撤销本轮拖入的字段。';
};
