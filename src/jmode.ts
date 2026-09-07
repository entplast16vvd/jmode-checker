import { JsonSyntaxError, validateJson, type ValidateOptions } from "./json-validate.ts";

export interface Failure {
  line: number;
  column: number;
  byte: number;
  reason: string;
}

export interface CheckReport {
  lines: number;
  records: number;
  failures: Failure[];
}

export interface FixReport {
  text: string;
  replaced: number;
  linesTouched: number;
}

export interface SourceLine {
  text: string;
  index: number;
  startByte: number;
}

export function splitLines(text: string): SourceLine[] {
  const lines: SourceLine[] = [];
  let start = 0;
  let byte = 0;
  let index = 1;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] !== "\n") continue;
    const raw = text.slice(start, i);
    lines.push({ text: raw.endsWith("\r") ? raw.slice(0, -1) : raw, index, startByte: byte });
    byte += Buffer.byteLength(raw, "utf8") + 1;
    start = i + 1;
    index += 1;
  }
  if (start < text.length) {
    const raw = text.slice(start);
    lines.push({ text: raw.endsWith("\r") ? raw.slice(0, -1) : raw, index, startByte: byte });
  }
  return lines;
}

export function checkText(text: string, options: ValidateOptions = {}): CheckReport {
  const lines = splitLines(text);
  const failures: Failure[] = [];
  let records = 0;
  for (const line of lines) {
    if (line.text.trim() === "") continue;
    try {
      validateJson(line.text, options);
      records += 1;
    } catch (error) {
      if (!(error instanceof JsonSyntaxError)) throw error;
      failures.push({
        line: line.index,
        column: error.offset + 1,
        byte: line.startByte + Buffer.byteLength(line.text.slice(0, error.offset), "utf8"),
        reason: error.reason,
      });
    }
  }
  return { lines: lines.length, records, failures };
}

export function fixRawNewlines(text: string): FixReport {
  let out = "";
  let inString = false;
  let escaped = false;
  let replaced = 0;
  let linesTouched = 0;
  let touched = false;
  for (const ch of text) {
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
      } else if (ch === "\\") {
        out += ch;
        escaped = true;
      } else if (ch === '"') {
        out += ch;
        inString = false;
      } else if (ch === "\n" || ch === "\r") {
        out += ch === "\n" ? "\\n" : "\\r";
        replaced += 1;
        if (!touched) {
          touched = true;
          linesTouched += 1;
        }
      } else {
        out += ch;
      }
      continue;
    }
    if (ch === '"') inString = true;
    if (ch === "\n") touched = false;
    out += ch;
  }
  return { text: out, replaced, linesTouched };
}

export function formatFailure(file: string, failure: Failure): string {
  return `${file}:${failure.line}:${failure.column} byte ${failure.byte}: ${failure.reason}`;
}
