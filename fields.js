"use strict";

function cleanText(value) {
  return String(value ?? "").replace(/\u00a0/g, " ").trim();
}

// Only call after native JSON validation. Use slices of the source for numbers
// and nested values, since parsing to a JS object rounds numbers and drops keys.
function objectMembers(text) {
  const result = [];
  let depth = 0, start = 0, key;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      for (i++; i < text.length && text[i] !== '"'; i++) {
        if (text[i] === "\\") i++;
      }
    } else if (char === "{" || char === "[") {
      depth++;
      if (depth === 1) start = i + 1;
    } else if (depth === 1 && char === ":") {
      key = JSON.parse(text.slice(start, i));
      start = i + 1;
    } else if (depth === 1 && (char === "," || char === "}")) {
      if (key !== undefined) result.push([key, text.slice(start, i).trim()]);
      if (char === "}") break;
      start = i + 1;
    } else if (char === "}" || char === "]") {
      depth--;
    }
  }
  return result;
}

// A multiline name can span several physical lines before the first separator.
function startsQuotedName(lines, start) {
  if (!lines[start].startsWith('"')) return false;
  for (let row = start; row < lines.length; row++) {
    const line = lines[row];
    for (let i = row === start ? 1 : 0; i < line.length; i++) {
      if (line[i] !== '"') continue;
      if (line[i + 1] === '"') i++;
      else return line[i + 1] === "\t";
    }
  }
  return false;
}

// Tab-separated rows from a spreadsheet may contain quoted newlines or tabs.
// Leave standalone prose alone, including ordinary quotation marks.
function* textRows(input) {
  let cells = [], cell = "", quoted = false, closed = false;
  function finishCell() {
    cells.push(closed ? cell : cleanText(cell));
    cell = "";
    closed = false;
  }
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  for (let row = 0; row < lines.length; row++) {
    const line = lines[row];
    if (!quoted && !line.includes("\t") && !startsQuotedName(lines, row)) {
      if (line.trim()) yield [cleanText(line)];
      continue;
    }
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (quoted) {
        if (char !== '"') cell += char;
        else if (line[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (char === "\t") {
        finishCell();
      } else if (closed) {
        if (char.trim()) throw Error("表格引号后有多余内容，请检查分列。");
      } else if (!cell && char === '"') {
        quoted = true;
      } else cell += char;
    }
    if (quoted) {
      cell += "\n";
      continue;
    }
    finishCell();
    yield cells;
    cells = [];
  }
  if (quoted) throw Error("表格引号未闭合，请检查多行单元格。");
}

function parseText(raw) {
  const text = cleanText(raw);
  if (!text) return [];

  if (text.startsWith("{")) {
    try {
      JSON.parse(text);
      return objectMembers(text).map(([key, value]) => ({
        key: cleanText(key),
        value: value.startsWith('"') ? cleanText(JSON.parse(value)) : value
      }));
    } catch {
      if (/^\{\s*"/.test(text)) throw Error("JSON 对象不完整或格式错误，请核对括号和引号。");
    }
  }

  const fields = [];
  for (const [line, ...values] of textRows(String(raw))) {
    if (values.length) {
      const key = cleanText(line);
      const value = values.join(" ");
      if (!key || !value.trim()) throw Error("表格中有空白字段名或内容，请检查后重试。");
      fields.push({key, value});
      continue;
    }
    let match = line.match(/^(.{1,80}?)[：:]\s*(.+)$/);
    if (!match) match = line.match(/^(.{1,40}?)\s{2,}(.+)$/);
    if (match) {
      const key = cleanText(match[1]).replace(/^(?:[-*•]\s*|\d+[.、]\s+)/, "");
      const value = cleanText(match[2]);
      if (key && value) {
        fields.push({ key, value });
        continue;
      }
    }
    if (fields.length) fields[fields.length - 1].value += "\n" + line;
    else fields.push({key:"完整内容", value:line});
  }
  return fields;
}


function makeCards(text) {
  // Trimming a leading or trailing tab would turn a missing cell into prose.
  const source = String(text ?? "").replace(/^\uFEFF/, "");
  const raw = source.includes("\t") ? source : cleanText(source);
  if (!raw.trim() || raw.length > 100000) throw Error("请输入 1 到 100000 个字符。");
  const fields = parseText(raw);
  if (!fields.length || fields.length > 500) throw Error("每组支持 1 到 500 张卡片。");
  if(fields.some(field=>!field.key || !field.value)) throw Error("请检查是否有空白的字段名或内容。");
  return {raw,fields};
}

function backupCards(current) {
  return JSON.stringify({format:"ops-drag-fill-v1", text:current.raw},null,2);
}

function readCards(buffer) {
  if (buffer.byteLength > 1024*1024) throw Error("文件超过 1 MB。");
  let data;
  try {
    const source = new TextDecoder("utf-8",{fatal:true}).decode(buffer);
    data = JSON.parse(source);
    if (data && typeof data === "object" && !Array.isArray(data)) {
      const keys = objectMembers(source).map(([key]) => key);
      if (new Set(keys).size !== keys.length) throw Error();
    }
  } catch {
    throw Error("无法读取，请选择 UTF-8 JSON 备份。");
  }
  if (data?.format!=="ops-drag-fill-v1" || typeof data.text!=="string") throw Error("不是受支持的卡片备份。");
  return makeCards(data.text);
}

// Match exact pairs before changed values so reordered duplicate names stay unchanged.
function compareCards(current, incoming) {
  const remaining = current.slice();
  const unmatched = [];
  for (const field of incoming) {
    const i = remaining.findIndex(old => old.key === field.key && old.value === field.value);
    if (i < 0) unmatched.push(field);
    else remaining.splice(i, 1);
  }
  let changed = 0;
  for (const field of unmatched) {
    const i = remaining.findIndex(old => old.key === field.key);
    if (i < 0) continue;
    remaining.splice(i, 1);
    changed++;
  }
  return {
    added: unmatched.length - changed,
    removed: remaining.length,
    changed,
    unchanged: incoming.length - unmatched.length
  };
}

function matches(field, query) {
  const normalize = s => cleanText(s).normalize("NFKC").toLowerCase();
  const text = normalize(field.key) + " " + normalize(field.value);
  return normalize(query).split(/\s+/).every(word => text.includes(word));
}

if (typeof module !== "undefined") module.exports = {compareCards,matches,parseText,makeCards,backupCards,readCards};
