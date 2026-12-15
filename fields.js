"use strict";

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
    data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(buffer));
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
