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

  const lines = text.split(/\r?\n/).map(cleanText).filter(Boolean);
  const fields = [];

  for (const line of lines) {
    let match;
    if (line.includes("\t")) {
      const [key, ...rest] = line.split("\t");
      match = [line, key, rest.join(" ")];
    }
    if (!match) match = line.match(/^(.{1,80}?)[：:]\s*(.+)$/);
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
  const raw = cleanText(text);
  if (!raw || raw.length > 100000) throw Error("请输入 1 到 100000 个字符。");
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

function matches(field, query) {
  const normalize = s => cleanText(s).normalize("NFKC").toLowerCase();
  const text = normalize(field.key) + " " + normalize(field.value);
  return normalize(query).split(/\s+/).every(word => text.includes(word));
}

if (typeof module !== "undefined") module.exports = {matches,parseText,makeCards,backupCards,readCards};
