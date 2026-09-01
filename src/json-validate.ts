export class JsonSyntaxError extends Error {
  readonly reason: string;
  readonly offset: number;

  constructor(reason: string, offset: number) {
    super(reason + " at offset " + offset);
    this.name = "JsonSyntaxError";
    this.reason = reason;
    this.offset = offset;
  }
}

export interface ValidateOptions {
  maxDepth?: number;
}

const DEFAULT_MAX_DEPTH = 64;

export function validateJson(text: string, options: ValidateOptions = {}): void {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH;
  const n = text.length;
  let i = 0;

  const fail = (reason: string, at: number = i): never => {
    throw new JsonSyntaxError(reason, at);
  };

  const skipWhitespace = (): void => {
    while (i < n) {
      const code = text.charCodeAt(i);
      if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) i += 1;
      else break;
    }
  };

  const parseString = (): void => {
    i += 1;
    while (i < n) {
      const ch = text[i];
      if (ch === '"') {
        i += 1;
        return;
      }
      if (ch === "\\") {
        i += 1;
        if (i >= n) fail("unterminated escape sequence");
        const esc = text[i];
        if (esc === "u") {
          const hex = text.slice(i + 1, i + 5);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail("invalid unicode escape", i - 1);
          i += 5;
          continue;
        }
        if ('"\\/bfnrt'.includes(esc)) {
          i += 1;
          continue;
        }
        fail("invalid escape sequence", i - 1);
      }
      if (text.charCodeAt(i) < 0x20) fail("unescaped control character in string");
      i += 1;
    }
    fail("unterminated string");
  };

  const parseNumber = (): void => {
    const start = i;
    if (text[i] === "-") i += 1;
    if (text[i] === "0") {
      i += 1;
    } else if (text[i] >= "0" && text[i] <= "9") {
      while (i < n && text[i] >= "0" && text[i] <= "9") i += 1;
    } else {
      fail("invalid number", start);
    }
    if (text[i] === ".") {
      i += 1;
      if (!(text[i] >= "0" && text[i] <= "9")) fail("invalid fraction");
      while (i < n && text[i] >= "0" && text[i] <= "9") i += 1;
    }
    if (text[i] === "e" || text[i] === "E") {
      i += 1;
      if (text[i] === "+" || text[i] === "-") i += 1;
      if (!(text[i] >= "0" && text[i] <= "9")) fail("invalid exponent");
      while (i < n && text[i] >= "0" && text[i] <= "9") i += 1;
    }
  };

  const parseValue = (depth: number): void => {
    if (depth > maxDepth) fail("nesting too deep");
    skipWhitespace();
    if (i >= n) fail("unexpected end of input");
    const ch = text[i];
    if (ch === '"') {
      parseString();
      return;
    }
    if (ch === "{") {
      parseObject(depth);
      return;
    }
    if (ch === "[") {
      parseArray(depth);
      return;
    }
    if (ch === "-" || (ch >= "0" && ch <= "9")) {
      parseNumber();
      return;
    }
    if (text.startsWith("true", i)) {
      i += 4;
      return;
    }
    if (text.startsWith("false", i)) {
      i += 5;
      return;
    }
    if (text.startsWith("null", i)) {
      i += 4;
      return;
    }
    fail("unexpected character " + JSON.stringify(ch));
  };

  const parseObject = (depth: number): void => {
    i += 1;
    skipWhitespace();
    if (text[i] === "}") {
      i += 1;
      return;
    }
    while (true) {
      skipWhitespace();
      if (text[i] !== '"') fail("expected property name");
      parseString();
      skipWhitespace();
      if (text[i] !== ":") fail("expected ':'");
      i += 1;
      parseValue(depth + 1);
      skipWhitespace();
      if (text[i] === ",") {
        i += 1;
        continue;
      }
      if (text[i] === "}") {
        i += 1;
        return;
      }
      fail("expected ',' or '}'");
    }
  };

  const parseArray = (depth: number): void => {
    i += 1;
    skipWhitespace();
    if (text[i] === "]") {
      i += 1;
      return;
    }
    while (true) {
      parseValue(depth + 1);
      skipWhitespace();
      if (text[i] === ",") {
        i += 1;
        continue;
      }
      if (text[i] === "]") {
        i += 1;
        return;
      }
      fail("expected ',' or ']'");
    }
  };

  skipWhitespace();
  if (i >= n) fail("empty input");
  parseValue(0);
  skipWhitespace();
  if (i < n) fail("trailing content after value");
}
