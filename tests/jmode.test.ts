import test from "node:test";
import assert from "node:assert/strict";

import { JsonSyntaxError, validateJson } from "../src/json-validate.ts";
import { checkText, fixRawNewlines, splitLines } from "../src/jmode.ts";

function reasonFor(text: string): string {
  try {
    validateJson(text);
  } catch (error) {
    assert.ok(error instanceof JsonSyntaxError);
    return error.reason;
  }
  return "ok";
}

test("accepts a nested record", () => {
  validateJson('{"id":1,"tags":["a","b"],"score":-1.5e3,"ok":true,"note":null}');
});

test("rejects a trailing comma", () => {
  assert.equal(reasonFor('{"a":1,}'), "expected property name");
});

test("rejects a raw newline in a string", () => {
  assert.equal(reasonFor('{"text":"one\ntwo"}'), "unescaped control character in string");
});

test("rejects leading zero numbers", () => {
  assert.equal(reasonFor("[01]"), "expected ',' or ']'");
});

test("stops at the max depth", () => {
  assert.throws(() => validateJson("[[[1]]]", { maxDepth: 2 }), JsonSyntaxError);
});

test("reports byte offsets after multibyte text", () => {
  const text = '{"label":"café"}\n{"label":"naïve",}\n';
  const report = checkText(text);
  assert.equal(report.records, 1);
  assert.equal(report.failures.length, 1);
  const failure = report.failures[0];
  assert.equal(failure.line, 2);
  assert.equal(failure.column, 18);
  const expected = Buffer.byteLength('{"label":"café"}\n', "utf8") + Buffer.byteLength('{"label":"naïve",', "utf8");
  assert.equal(failure.byte, expected);
});

test("counts bytes at the start of each line", () => {
  const lines = splitLines('{"a":1}\n{"b":"é"}\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[1].startByte, 8);
});

test("repairs raw newlines inside strings", () => {
  const broken = '{"text":"first\nsecond"}\n{"text":"third"}\n';
  const repaired = fixRawNewlines(broken);
  assert.equal(repaired.replaced, 1);
  const report = checkText(repaired.text);
  assert.equal(report.failures.length, 0);
  assert.equal(report.records, 2);
});

test("skips blank lines without shifting byte offsets", () => {
  const text = '{"a":1}\n\n{"b":2}\n';
  const report = checkText(text);
  assert.equal(report.lines, 3);
  assert.equal(report.records, 2);
  assert.equal(report.failures.length, 0);
});

test("tolerates CRLF endings", () => {
  const report = checkText('{"a":1}\r\n{"b":2}\r\n');
  assert.equal(report.records, 2);
  assert.equal(report.failures.length, 0);
});

test("honours max depth through checkText", () => {
  const report = checkText('[[1]]\n', { maxDepth: 1 });
  assert.equal(report.failures.length, 1);
  assert.equal(report.failures[0].reason, "nesting too deep");
});
