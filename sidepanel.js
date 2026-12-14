const dropZone = document.querySelector("#dropZone");
const editorSection = document.querySelector("#editorSection");
const cardsSection = document.querySelector("#cardsSection");
const rawInput = document.querySelector("#rawInput");
const fieldCards = document.querySelector("#fieldCards");
const allCard = document.querySelector("#allCard");
const cardCount = document.querySelector("#cardCount");
const toast = document.querySelector("#toast");

let currentData = { raw: "", fields: [] };

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 1800);
}

function cleanText(value) {
  return String(value ?? "").replace(/\u00a0/g, " ").trim();
}

function parseText(raw) {
  const text = cleanText(raw);
  if (!text) return [];

  try {
    const json = JSON.parse(text);
    if (json && typeof json === "object" && !Array.isArray(json)) {
      return Object.entries(json).map(([key, value]) => ({
        key: cleanText(key),
        value: typeof value === "string" ? cleanText(value) : JSON.stringify(value)
      }));
    }
  } catch (_) {}

  const lines = text.split(/\r?\n/).map(cleanText).filter(Boolean);
  const fields = [];

  for (const line of lines) {
    let match = line.match(/^(.{1,40}?)[：:]\s*(.+)$/);
    if (!match && line.includes("\t")) {
      const [key, ...rest] = line.split("\t");
      match = [line, key, rest.join(" ")];
    }
    if (!match) match = line.match(/^(.{1,40}?)\s{2,}(.+)$/);
    if (match) {
      const key = cleanText(match[1]).replace(/^[-*•\d.、\s]+/, "");
      const value = cleanText(match[2]);
      if (key && value) fields.push({ key, value });
    }
  }

  if (!fields.length) fields.push({ key: "完整内容", value: text });
  return fields;
}

function bindDrag(element, payloadFactory) {
  element.addEventListener("dragstart", (event) => {
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("text/plain", payloadFactory());
  });
}

function render() {
  const hasData = Boolean(currentData.raw);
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

    const handle = document.createElement("span");
    handle.className = "drag-handle";
    handle.textContent = "⠿";

    card.append(key, value, handle);
    bindDrag(card, () => field.value);
    fieldCards.append(card);
  });
}

async function saveRaw(raw) {
  const clean = cleanText(raw);
  if (!clean) return;
  currentData = { raw: clean, fields: parseText(clean) };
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
  if (text) saveRaw(text);
  else showToast("没有读取到文本内容");
});

document.querySelector("#pasteButton").addEventListener("click", async (event) => {
  event.stopPropagation();
  editorSection.classList.remove("hidden");
  rawInput.focus();
});

document.querySelector("#saveButton").addEventListener("click", () => saveRaw(rawInput.value));
document.querySelector("#editButton").addEventListener("click", () => {
  rawInput.value = currentData.raw;
  editorSection.classList.remove("hidden");
  rawInput.focus();
});

document.querySelector("#clearButton").addEventListener("click", async () => {
  currentData = { raw: "", fields: [] };
  rawInput.value = "";
  fieldCards.replaceChildren();
  render();
});

bindDrag(allCard, () => currentData.raw);
render();
