'use strict';
const undo = document.getElementById('undo');
const report = document.getElementById('report');
const originals = createUndo();
const display = value => value || '空白';
document.querySelectorAll('input, select').forEach(control => {
  control.addEventListener('input', () => {
    originals.forget(control);
    undo.disabled = !originals.size;
  });
  control.addEventListener('dragover', event => event.preventDefault());
  control.addEventListener('drop', event => {
    event.preventDefault();
    const next = event.dataTransfer.getData('text/plain').trim();
    if (control.readOnly || control.disabled || !next) {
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
    originals.apply(control,next);
    report.textContent = [display(before), display(next)].join(' → ');
    undo.disabled = !originals.size;
  });
});
undo.onclick = () => {
  const restored = originals.restore();
  undo.disabled = true;
  report.textContent = '已恢复 ' + restored + ' 个字段，保留手动修改。';
};
