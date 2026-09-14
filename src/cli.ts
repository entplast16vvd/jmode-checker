#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { checkText, fixRawNewlines, formatFailure } from "./jmode.ts";

const USAGE = [
  "usage: jmode <file.jsonl> [options]",
  "",
  "  --fix-newlines   escape raw newlines inside strings and rewrite the file",
  "  --json           print the report as JSON",
  "  --quiet          suppress the success line",
  "  --max-depth N    nesting limit, default 64",
  "",
  "Use - as the file name to read from stdin.",
].join("\n");

export interface CliArgs {
  file: string;
  fixNewlines: boolean;
  json: boolean;
  quiet: boolean;
  maxDepth: number;
}

export function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { file: "", fixNewlines: false, json: false, quiet: false, maxDepth: 64 };
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--fix-newlines") {
      args.fixNewlines = true;
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "--quiet") {
      args.quiet = true;
    } else if (arg === "--max-depth") {
      const value = argv[i + 1];
      if (value === undefined) throw new Error("--max-depth needs a value");
      const depth = Number(value);
      if (!Number.isInteger(depth) || depth < 1) throw new Error("--max-depth must be a positive integer");
      args.maxDepth = depth;
      i += 1;
    } else if (arg.startsWith("-") && arg !== "-") {
      throw new Error(`unknown option ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (positional.length !== 1) throw new Error("expected exactly one input file");
  args.file = positional[0];
  return args;
}

function readInput(file: string): string {
  if (file === "-") return readFileSync(0, "utf8");
  return readFileSync(file, "utf8");
}

function main(argv: string[]): number {
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(USAGE);
    return 0;
  }
  let args: CliArgs;
  try {
    args = parseArgs(argv);
  } catch (error) {
    console.error(`jmode: ${(error as Error).message}`);
    console.error(USAGE);
    return 2;
  }
  if (args.fixNewlines && args.file === "-") {
    console.error("jmode: --fix-newlines needs a file on disk");
    return 2;
  }
  let text: string;
  try {
    text = readInput(args.file);
  } catch (error) {
    console.error(`jmode: cannot read ${args.file}: ${(error as Error).message}`);
    return 2;
  }
  let note = "";
  if (args.fixNewlines) {
    const repaired = fixRawNewlines(text);
    if (repaired.replaced > 0) {
      writeFileSync(args.file, repaired.text);
      note = `repaired ${repaired.replaced} raw newline(s) on ${repaired.linesTouched} line(s)`;
    }
    text = repaired.text;
  }
  const report = checkText(text, { maxDepth: args.maxDepth });
  const ok = report.failures.length === 0;
  if (args.json) {
    console.log(JSON.stringify({ file: args.file, ok, repair: note || null, ...report }, null, 2));
    return ok ? 0 : 1;
  }
  if (note) console.log(`jmode: ${note}`);
  if (ok) {
    if (!args.quiet) console.log(`${args.file}: ok, ${report.records} record(s)`);
    return 0;
  }
  for (const failure of report.failures) {
    console.error(formatFailure(args.file, failure));
  }
  console.error(`${args.file}: ${report.failures.length} invalid line(s) of ${report.lines}`);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
