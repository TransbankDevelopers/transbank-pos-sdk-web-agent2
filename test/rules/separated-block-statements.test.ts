import { describe, expect, it } from "vitest";
import { Linter, RuleTester } from "eslint";
import typescriptParser from "@typescript-eslint/parser";
import separatedBlockStatements from "../../eslint-rules/separated-block-statements.cjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const ruleTester = new RuleTester({ languageOptions: { ecmaVersion: 2022 } });

function expectBlankLineAfter(code: string, output: string) {
  return {
    code,
    output,
    errors: [{ messageId: "missingBlankLine" }]
  };
}

function lint(source: string, { typescript = false } = {}) {
  const filename = typescript ? 'fixture.tsx' : 'fixture.js';
  const linter = new Linter();
  const config = {
    files: ['**/*.{js,jsx,ts,tsx,mjs,cjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      ...(typescript ? { parser: typescriptParser } : {})
    },
    plugins: { local: { rules: { 'separated-block-statements': separatedBlockStatements } } },
    rules: { 'local/separated-block-statements': 'error' }
  };

  return linter.verifyAndFix(source, config, { filename });
}

function verify(source: string, { typescript = false } = {}) {
  const filename = typescript ? 'fixture.tsx' : 'fixture.js';
  const linter = new Linter();
  const config = {
    files: ['**/*.{js,jsx,ts,tsx,mjs,cjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      ...(typescript ? { parser: typescriptParser } : {})
    },
    plugins: { local: { rules: { 'separated-block-statements': separatedBlockStatements } } },
    rules: { 'local/separated-block-statements': 'error' }
  };

  return linter.verify(source, config, { filename });
}

function assertFixed(source: string, expected: string, options?: { typescript?: boolean }) {
  const result = lint(source, options);

  expect(result.output).toBe(expected);
  expect(result.messages).toEqual([]);

  const secondPass = lint(result.output, options);
  expect(secondPass.output).toBe(result.output);
  expect(secondPass.fixed).toBe(false);
}

function assertValid(source: string, options?: { typescript?: boolean }) {
  const result = lint(source, options);

  expect(result.output).toBe(source);
  expect(result.fixed).toBe(false);
  expect(result.messages).toEqual([]);
}

ruleTester.run('separated-block-statements', separatedBlockStatements, {
  valid: [
    'if (ready) run();\nfinish();',
    'work();\nfinish();',
    'if (ready) {\n  start();\n}\n\nfinish();',
    'function run() {\n  work();\n\n  return result;\n}',
    'if (first) {\n  run();\n}\n\nif (second) {\n  run();\n}'
  ],
  invalid: [
    expectBlankLineAfter(
      'if (ready) {\n  start();\n}\nfinish();',
      'if (ready) {\n  start();\n}\n\nfinish();'
    ),
    expectBlankLineAfter(
      'for (;;) {\n  work();\n}\nfinish();',
      'for (;;) {\n  work();\n}\n\nfinish();'
    ),
    expectBlankLineAfter(
      'for (const key in values) {\n  use(key);\n}\nfinish();',
      'for (const key in values) {\n  use(key);\n}\n\nfinish();'
    ),
    expectBlankLineAfter(
      'for (const value of values) {\n  use(value);\n}\nfinish();',
      'for (const value of values) {\n  use(value);\n}\n\nfinish();'
    ),
    expectBlankLineAfter(
      'while (ready) {\n  work();\n}\nfinish();',
      'while (ready) {\n  work();\n}\n\nfinish();'
    ),
    expectBlankLineAfter(
      'do {\n  work();\n} while (ready);\nfinish();',
      'do {\n  work();\n} while (ready);\n\nfinish();'
    ),
    expectBlankLineAfter(
      'switch (value) {\n  case 1:\n    work();\n}\nfinish();',
      'switch (value) {\n  case 1:\n    work();\n}\n\nfinish();'
    ),
    expectBlankLineAfter(
      'try {\n  work();\n} catch (error) {\n  recover(error);\n}\nfinish();',
      'try {\n  work();\n} catch (error) {\n  recover(error);\n}\n\nfinish();'
    ),
    {
      code: 'start();\nif (ready) {\n  work();\n}',
      output: 'start();\n\nif (ready) {\n  work();\n}',
      errors: [{ messageId: 'missingBlankLine' }]
    },
    {
      code: 'if (first) {\n  run();\n}\nif (second) {\n  run();\n}',
      output: 'if (first) {\n  run();\n}\n\nif (second) {\n  run();\n}',
      errors: [{ messageId: 'missingBlankLine' }]
    },
    {
      code: 'function run() {\n  work();\n  return result;\n}',
      output: 'function run() {\n  work();\n\n  return result;\n}',
      errors: [{ messageId: 'missingBlankLine' }]
    },
    {
      code: 'if (ready) {\n  start();\n}\n// explain next step\nfinish();',
      output: 'if (ready) {\n  start();\n}\n\n// explain next step\nfinish();',
      errors: [{ messageId: 'missingBlankLine' }]
    },
    {
      code: 'if (first) {\n  run();\n}\n\n\nif (second) {\n  run();\n}',
      output: 'if (first) {\n  run();\n}\n\nif (second) {\n  run();\n}',
      errors: [{ messageId: 'excessBlankLines' }]
    },
    {
      code: 'function run() {\n  if (ready) {\n    start();\n  }\n  finish();\n}',
      output: 'function run() {\n  if (ready) {\n    start();\n  }\n\n  finish();\n}',
      errors: [{ messageId: 'missingBlankLine' }]
    },
    {
      code: 'switch (value) {\n  case 1:\n    if (ready) {\n      start();\n    }\n    finish();\n}',
      output:
        'switch (value) {\n  case 1:\n    if (ready) {\n      start();\n    }\n\n    finish();\n}',
      errors: [{ messageId: 'missingBlankLine' }]
    },
    {
      code: 'const occurrences = new Map();\nconst prepare = (\n  item,\n  index\n) => {\n  occurrences.set(item, index);\n};',
      output:
        'const occurrences = new Map();\n\nconst prepare = (\n  item,\n  index\n) => {\n  occurrences.set(item, index);\n};',
      errors: [{ messageId: 'missingBlankLine' }]
    },
    {
      code: 'const total = name.length;\nfunction format(item) {\n  return item.trim();\n}',
      output: 'const total = name.length;\n\nfunction format(item) {\n  return item.trim();\n}',
      errors: [{ messageId: 'missingBlankLine' }]
    },
    {
      code: 'export const a = (value) => {\n  const base = value + 1;\n\n  return base;\n};\nexport const b = (...args) => args;',
      output:
        'export const a = (value) => {\n  const base = value + 1;\n\n  return base;\n};\n\nexport const b = (...args) => args;',
      errors: [{ messageId: 'missingBlankLine' }]
    }
  ]
});

describe('separated-block-statements integration cases', () => {
  it('keeps one-line guards and consecutive declarations together', () => {
    assertValid(
      'function getUser() {\n  if (!user) return null;\n  if (!user.active) return null;\n}\n'
    );
    assertValid('const user = getUser();\nlet active = true;\nvar count = 0;\n');
  });

  it('does not insert padding before a control on the same line as the prior statement', () => {
    assertValid('run(); if (ready) {\n  start();\n}\n');
  });

  it('preserves blank lines inside block comments while separating controls', () => {
    assertFixed(
      'if (a) {\n  x();\n}\n/* k\n\n\nz */\nif (b) {\n  y();\n}\n',
      'if (a) {\n  x();\n}\n\n/* k\n\n\nz */\nif (b) {\n  y();\n}\n'
    );
  });

  it('does not count a block-comment blank line as statement separation', () => {
    assertFixed(
      'start();\n/* uno\n\ndos */\nif (ready) {\n  work();\n}\n',
      'start();\n\n/* uno\n\ndos */\nif (ready) {\n  work();\n}\n'
    );
  });

  it('normalizes excess blank lines before a return', () => {
    assertFixed(
      'function f() {\n  a();\n\n\n  return 1;\n}\n',
      'function f() {\n  a();\n\n  return 1;\n}\n'
    );
  });

  it('allows a standalone note with blank lines on both sides', () => {
    const source =
      'function getUser() {\n' +
      '  if (user) {\n    save(user);\n  }\n\n' +
      '  // note\n\n' +
      '  return user;\n}\n';

    assertValid(source);
  });

  it('separates declarations containing arbitrary multiline callbacks', () => {
    assertFixed(
      'const a = 1;\n' +
        'const cb = useCallback(() => {\n  run();\n}, []);\n' +
        'const rows = items.map((item) => {\n  return item;\n});\n' +
        'React.useEffect(() => {\n  run();\n}, []);\n' +
        'beforeEach(() => {\n  reset();\n});\n',
      'const a = 1;\n\n' +
        'const cb = useCallback(() => {\n  run();\n}, []);\n\n' +
        'const rows = items.map((item) => {\n  return item;\n});\n\n' +
        'React.useEffect(() => {\n  run();\n}, []);\n\n' +
        'beforeEach(() => {\n  reset();\n});\n'
    );
  });

  it('separates multiline callbacks passed to calls', () => {
    assertFixed(
      'const total = items.length;\n' +
        'useEffect(() => {\n  track(total);\n}, [total]);\n' +
        'const label = useMemo(() => {\n  return format(total);\n}, [total]);\n',
      'const total = items.length;\n\n' +
        'useEffect(() => {\n  track(total);\n}, [total]);\n\n' +
        'const label = useMemo(() => {\n  return format(total);\n}, [total]);\n'
    );
  });

  it('separates multiline callbacks passed to Array.from', () => {
    assertFixed(
      'const required = [pick(LOWERCASE), pick(UPPERCASE), pick(DIGITS), pick(SYMBOLS)];\n' +
        'const filler = Array.from({ length: PASSWORD_LENGTH - required.length }, () =>\n' +
        '  pick(PASSWORD_ALPHABET)\n);\n' +
        "const password = shuffle([...required, ...filler]).join('');\n",
      'const required = [pick(LOWERCASE), pick(UPPERCASE), pick(DIGITS), pick(SYMBOLS)];\n\n' +
        'const filler = Array.from({ length: PASSWORD_LENGTH - required.length }, () =>\n' +
        '  pick(PASSWORD_ALPHABET)\n);\n\n' +
        "const password = shuffle([...required, ...filler]).join('');\n"
    );
  });

  it('separates multiline test callbacks inside describe blocks', () => {
    assertFixed(
      'describe("login", () => {\n' +
        '  it("enters", () => {\n    run();\n  });\n' +
        '  it("fails", () => {\n    run();\n  });\n' +
        '});\n',
      'describe("login", () => {\n' +
        '  it("enters", () => {\n    run();\n  });\n\n' +
        '  it("fails", () => {\n    run();\n  });\n' +
        '});\n'
    );
  });

  it('separates TypeScript class, interface, enum, and default arrow declarations', () => {
    assertFixed(
      'const base = 1;\n' +
        'class Service {\n  run() {}\n}\n' +
        'interface User {\n  id: string;\n}\n' +
        'enum State {\n  Ready,\n}\n' +
        'export default () => {\n  return base;\n};\n',
      'const base = 1;\n\n' +
        'class Service {\n  run() {}\n}\n\n' +
        'interface User {\n  id: string;\n}\n\n' +
        'enum State {\n  Ready,\n}\n\n' +
        'export default () => {\n  return base;\n};\n',
      { typescript: true }
    );
  });

  it('does not separate one-line TypeScript declarations', () => {
    assertValid(
      'interface A { id: string }\n' +
        'interface B { id: string }\n' +
        'class C {}\n' +
        'class D {}\n' +
        'enum E { A }\n' +
        'enum F { B }\n',
      { typescript: true }
    );
  });

  it('separates multiline type aliases from adjacent statements', () => {
    assertFixed(
      'const a = 1;\n' + 'type User = {\n  id: string;\n};\n' + 'const b = 2;\n',
      'const a = 1;\n\n' + 'type User = {\n  id: string;\n};\n\n' + 'const b = 2;\n',
      { typescript: true }
    );
  });

  it('checks statements inside static blocks and TypeScript namespaces', () => {
    assertFixed(
      'class Cache {\n' +
        '  static {\n    const size = 10;\n    if (size > 5) {\n      init(size);\n    }\n  }\n' +
        '}\n' +
        'namespace CacheState {\n  const size = 10;\n  if (size > 5) {\n    init(size);\n  }\n}\n',
      'class Cache {\n' +
        '  static {\n    const size = 10;\n\n    if (size > 5) {\n      init(size);\n    }\n  }\n' +
        '}\n\n' +
        'namespace CacheState {\n  const size = 10;\n\n  if (size > 5) {\n    init(size);\n  }\n}\n',
      { typescript: true }
    );
  });

  it('does not separate TypeScript overload signatures from the implementation', () => {
    assertValid(
      'export function parse(value: string): number;\n' +
        'export function parse(value: number): number;\n' +
        'export function parse(value: unknown) {\n  return Number(value);\n}\n',
      { typescript: true }
    );
  });

  it('moves separation before a leading return comment', () => {
    assertFixed(
      'function getUser() {\n' +
        '  if (user) {\n    save(user);\n  }\n' +
        '  // return the user\n\n' +
        '  return user;\n}\n',
      'function getUser() {\n' +
        '  if (user) {\n    save(user);\n  }\n\n' +
        '  // return the user\n  return user;\n}\n'
    );
  });

  it('keeps consecutive leading comments together when fixing return spacing', () => {
    assertFixed(
      'function getUser() {\n' +
        '  if (user) {\n    save(user);\n  }\n' +
        '  // return the user\n' +
        '  // keep this explanation\n\n' +
        '  return user;\n}\n',
      'function getUser() {\n' +
        '  if (user) {\n    save(user);\n  }\n\n' +
        '  // return the user\n' +
        '  // keep this explanation\n' +
        '  return user;\n}\n'
    );
  });

  it('preserves an inline comment while separating it from the following return', () => {
    assertFixed(
      'function getUser() {\n' +
        '  if (user) {\n    save(user);\n  } // return the user\n' +
        '  return user;\n}\n',
      'function getUser() {\n' +
        '  if (user) {\n    save(user);\n  } // return the user\n\n' +
        '  return user;\n}\n'
    );
  });

  it('reports distinct messages for missing and excess blank lines', () => {
    const missing = 'const a = 1;\nif (a) {\n  run();\n}\n';
    const excess = 'if (a) {\n  runA();\n}\n\n\nif (b) {\n  runB();\n}\n';

    expect(verify(missing)[0]?.message).toBe('Agrega una línea en blanco antes de este statement.');
    expect(verify(excess)[0]?.message).toBe('Deja una sola línea en blanco entre estos bloques.');
  });

  it('keeps if-else chains together and separates them from adjacent statements', () => {
    assertFixed(
      'const status = getStatus();\n' +
        "if (status === 'active') {\n  activate();\n} else if (status === 'pending') {\n  queue();\n} else {\n  reject();\n}\n" +
        'finish();\n',
      'const status = getStatus();\n\n' +
        "if (status === 'active') {\n  activate();\n} else if (status === 'pending') {\n  queue();\n} else {\n  reject();\n}\n\n" +
        'finish();\n'
    );
  });
});
