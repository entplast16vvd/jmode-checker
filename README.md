# jmode-checker

Checks that every line of a JSONL file is strict JSON and reports the first offending byte when it is not. Built for batches of model replies, where one stray newline inside a string can break an entire downstream job.

```console
$ jmode fixtures/replies.jsonl
fixtures/replies.jsonl:3:17 byte 142: unescaped control character in string
fixtures/replies.jsonl: 1 invalid line(s) of 4
```

## Quick start

```sh
git clone https://github.com/entplast16vvd/jmode-checker
cd jmode-checker
node --experimental-strip-types src/cli.ts fixtures/replies.jsonl
```

Exit codes: `0` every non-empty line parsed, `1` at least one line failed, `2` the input or the flags were unusable. Pass `-` as the file name to read from stdin.

## How it works

- `src/json-validate.ts` is a hand-written validator over one line at a time. It knows strings, escapes, number grammar, literals, arrays, objects and a depth limit, and it throws with the character offset of the first bad token.
- `src/jmode.ts` splits the file on `\n`, keeps the byte position of every line, and turns the character offset into `line:column byte N`.
- `src/cli.ts` is argument parsing, file IO and the two output formats. Nothing is buffered beyond the file text.

## Options

| flag | default | meaning |
| --- | --- | --- |
| `--fix-newlines` | off | escape raw breaks inside string literals and rewrite the file |
| `--json` | off | emit the report as JSON |
| `--quiet` | off | drop the success line |
| `--max-depth N` | 64 | refuse documents nested deeper than N |

## Repairing raw newlines

Replies sometimes carry literal line breaks inside a string field. The repair pass walks the file once, tracks string and escape state, and rewrites only breaks that sit between quotes:

```console
$ jmode fixtures/replies.jsonl --fix-newlines
jmode: repaired 2 raw newline(s) on 1 line(s)
fixtures/replies.jsonl: ok, 4 record(s)
```

Repair runs before validation, so a file that failed only because of raw newlines exits 0 after the rewrite.

## Pre-commit hook

`.git/hooks/pre-commit` is enough to guard a fixture directory:

```sh
#!/bin/sh
for file in fixtures/*.jsonl; do
  node --experimental-strip-types src/cli.ts "$file" || exit 1
done
```

## Development

```sh
node --experimental-strip-types --test tests/
```

The suite covers escapes, number grammar, nesting limits, multibyte byte offsets and the repair path. Stdlib Node 22 only: no build step, no dependencies.

## Limits

One JSON value per line; pretty-printed JSON has to be compacted first. Repair escapes breaks but never invents missing commas or quotes. Duplicate keys are accepted, same as `JSON.parse`. MIT licensed, see LICENSE.
