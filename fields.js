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

if (typeof module !== "undefined") module.exports = {parseText};
