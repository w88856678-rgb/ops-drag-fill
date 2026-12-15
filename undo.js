'use strict';
// A manual edit starts a new baseline for the affected field.
function createUndo() {
  const changes = new Map();
  return {
    get size() { return changes.size; },
    forget(field) { changes.delete(field); },
    apply(field, next) {
      const before = field.value;
      const saved = changes.get(field);
      const original = saved && saved.after === before ? saved.original : before;
      field.value = next;
      if (next === original) changes.delete(field);
      else changes.set(field, {original, after:next});
    },
    preview() {
      return [...changes].map(([field, change]) => ({field, ...change}));
    },
    accept() { changes.clear(); },
    restore() {
      let count=0;
      for(const [field, change] of changes) {
        if (field.value !== change.after || field.readOnly || field.disabled) continue;
        field.value = change.original;
        count++;
      }
      changes.clear();
      return count;
    }
  };
}
if (typeof module !== 'undefined') module.exports = {createUndo};
