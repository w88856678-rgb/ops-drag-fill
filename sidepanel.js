const dropZone = document.querySelector("#dropZone");
const editorSection = document.querySelector("#editorSection");
const cardsSection = document.querySelector("#cardsSection");
const rawInput = document.querySelector("#rawInput");
const fieldCards = document.querySelector("#fieldCards");
const allCard = document.querySelector("#allCard");
const cardCount = document.querySelector("#cardCount");
const toast = document.querySelector("#toast");

let revision = 0;
let currentData = { raw: "", fields: [] };

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 1800);
}

function bindDrag(element, payloadFactory) {
  element.addEventListener("dragstart", (event) => {
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("text/plain", payloadFactory());
  });
}

const copyArea = document.querySelector("#copy-area");
const selectedValue = document.querySelector("#selected-value");
let selectedButton = null;

function clearSelection(restoreFocus = false) {
  const trigger = selectedButton;
  selectedButton = null;
  selectedValue.value = "";
  copyArea.hidden = true;
  if (trigger) trigger.setAttribute("aria-expanded", "false");
  if (restoreFocus && trigger?.isConnected && !trigger.closest("[hidden]")) trigger.focus();
}

function filterCards() {
  const query = document.querySelector("#filter").value;
  let count = 0;
  Array.from(fieldCards.children).forEach((card, i) => {
    card.hidden = !matches(currentData.fields[i], query);
    if (!card.hidden) count++;
  });
  if (selectedButton?.closest("[hidden]")) clearSelection();
  document.querySelector("#found").textContent = !query ? "" : count ? "匹配 " + count + " 个字段" : "没有匹配的字段";
}
document.querySelector("#filter").oninput = filterCards;

function render() {
  document.querySelector("#filter").value = "";
  document.querySelector("#found").textContent = "";
  clearSelection();
  const hasData = Boolean(currentData.raw);
  document.querySelector("#save-local").disabled = !hasData;
  dropZone.classList.toggle("hidden", hasData);
  cardsSection.classList.toggle("hidden", !hasData);
  editorSection.classList.add("hidden");
  if (!hasData) return;

  cardCount.textContent = `${currentData.fields.length} 个字段`;
  fieldCards.replaceChildren();

  currentData.fields.forEach((field) => {
    const card = document.createElement("article");
    card.className = "field-card";
    card.draggable = true;

    const key = document.createElement("span");
    key.className = "field-key";
    key.textContent = field.key;
    key.title = field.key;

    const value = document.createElement("span");
    value.className = "field-value";
    value.textContent = field.value;
    value.title = field.value;

    const choose = document.createElement("button");
    choose.type = "button";
    choose.className = "choose-value";
    choose.textContent = "选取";
    choose.setAttribute("aria-label", "选取字段 " + field.key);
    choose.setAttribute("aria-controls", "copy-area");
    choose.setAttribute("aria-expanded", "false");
    choose.onclick = () => {
      clearSelection();
      selectedButton = choose;
      choose.setAttribute("aria-expanded", "true");
      copyArea.hidden = false;
      selectedValue.value = field.value;
      selectedValue.focus();
      selectedValue.select();
    };
    card.append(key, value, choose);
    bindDrag(card, () => field.value);
    fieldCards.append(card);
  });
}

function saveRaw(raw, { fromDrop = false } = {}) {
  if (!cleanText(raw)) { showToast("请输入字段或取消编辑。"); return; }
  let candidate;
  try { candidate = makeCards(raw); }
  catch (error) { showToast(error.message); return; }
  if (fromDrop && !editorSection.classList.contains("hidden") &&
      cleanText(rawInput.value) && rawInput.value !== raw &&
      !confirm("拖入的资料将替换尚未保存的草稿。继续吗？")) {
    rawInput.focus();
    return;
  }
  currentData = candidate;
  revision++;
  rawInput.value = "";
  render();
  showToast(`已生成 ${currentData.fields.length} 张卡片`);
}

for (const eventName of ["dragenter", "dragover"]) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    dropZone.classList.add("drag-over");
  });
}

for (const eventName of ["dragleave", "drop"]) {
  dropZone.addEventListener(eventName, () => dropZone.classList.remove("drag-over"));
}

dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  const text = event.dataTransfer.getData("text/plain");
  if (text) saveRaw(text, { fromDrop: true });
  else showToast("没有读取到文本内容");
});

document.querySelector("#pasteButton").addEventListener("click", async (event) => {
  event.stopPropagation();
  editorSection.classList.remove("hidden");
  rawInput.focus();
});

document.querySelector("#saveButton").addEventListener("click", () => saveRaw(rawInput.value));
document.querySelector("#editButton").addEventListener("click", () => {
  clearSelection();
  if (editorSection.classList.contains("hidden")) rawInput.value = currentData.raw;
  editorSection.classList.remove("hidden");
  rawInput.focus();
});

document.querySelector("#clearButton").addEventListener("click", async () => {
  revision++;
  document.querySelector("#transfer-result").textContent = "";
  document.querySelector("#load-local").value = "";
  currentData = { raw: "", fields: [] };
  rawInput.value = "";
  cardCount.textContent = "0 个字段";
  toast.textContent = "";
  fieldCards.replaceChildren();
  render();
});

bindDrag(allCard, () => currentData.raw);
render();

const transfer = document.querySelector("#transfer-result");
function hasDraftChanges() {
  return !editorSection.classList.contains("hidden") &&
    rawInput.value !== currentData.raw.replace(/\r\n?/g, "\n");
}

document.querySelector("#save-local").onclick = () => {
  if (!currentData.raw) return;
  if (hasDraftChanges() && !confirm("当前编辑尚未生成卡片。备份只包含上次生成的资料，仍要下载吗？")) {
    rawInput.focus();
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([backupCards(currentData)], {type:"application/json"}));
  link.download = "field-cards.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
};
rawInput.addEventListener("input", () => {
  revision++;
  clearSelection();
});
document.querySelector("#load-local").onchange = async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  event.target.value = "";
  const current = ++revision;
  let candidate;
  try {
    if (file.size > 1024 * 1024) throw Error();
    candidate = readCards(await file.arrayBuffer());
  } catch {
    if (revision === current) transfer.textContent = "请检查备份格式、内容和大小。当前资料未改动。";
    return;
  }
  if (revision !== current) return;
  const diff = compareCards(currentData.fields, candidate.fields);
  const summary = [
    "用备份中的 " + candidate.fields.length + " 张卡片替换当前资料？",
    "新增 " + diff.added + " 张，移除 " + diff.removed + " 张，修改 " + diff.changed + " 张，相同 " + diff.unchanged + " 张。",
    "恢复后采用备份里的原文和顺序。"
  ];
  if (hasDraftChanges()) summary.push("尚未生成卡片的编辑将丢失。");
  if (!confirm(summary.join("\n"))) {
    transfer.textContent = "已取消恢复。";
    return;
  }
  currentData = candidate;
  rawInput.value = "";
  render();
  transfer.textContent = "已恢复 " + candidate.fields.length + " 张卡片。";
};

selectedValue.onkeydown = event => {
  if (event.key !== "Escape" || event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  clearSelection(true);
};

function cancelEdit() {
  revision++;
  rawInput.value = "";
  editorSection.classList.add("hidden");
  document.querySelector(currentData.raw ? "#editButton" : "#pasteButton").focus();
}
document.querySelector("#cancelEdit").onclick = cancelEdit;
rawInput.onkeydown = event => {
  // Some IMEs send the last candidate key after compositionend.
  if (event.isComposing || event.keyCode === 229) return;
  if (event.key === "Escape") cancelEdit();
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    saveRaw(rawInput.value);
  }
};
window.addEventListener("pagehide", () => document.querySelector("#clearButton").click());
