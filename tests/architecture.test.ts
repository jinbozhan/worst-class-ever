import { ESLint } from 'eslint';
import path from 'node:path';
import ts from 'typescript';
import tseslint from 'typescript-eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');

/** 用虚拟文件验证边界规则真的会拦截，不在磁盘上留探针。 */
describe('lint 边界', () => {
  let eslint: ESLint;
  beforeAll(() => {
    eslint = new ESLint({
      cwd: root,
      overrideConfig: tseslint.configs.disableTypeChecked as never,
    });
  });

  const rulesHit = async (file: string, code: string) => {
    const [result] = await eslint.lintText(code, { filePath: path.join(root, file) });
    return result?.messages.map((m) => (m.fatal ? `fatal: ${m.message}` : m.ruleId)) ?? [];
  };

  it.each([
    ['src/bots/probe.ts', "import '../sim/state.ts';\n"],
    ['src/bots/teacher/probe.ts', "import '../../sim/state.ts';\n"],
    ['src/sim/probe.ts', "import 'three';\n"],
    ['src/ui/probe.ts', "import '../sim/state.ts';\n"],
    ['src/core/probe.ts', "import '../sim/state.ts';\n"],
  ])('%s 的越界导入被拒绝', async (file, code) => {
    expect(await rulesHit(file, code)).toEqual(['no-restricted-imports']);
  });

  it('允许的导入不受影响', async () => {
    expect(await rulesHit('src/bots/probe.ts', "import '../core/rng.ts';\n")).toEqual([]);
    expect(await rulesHit('src/match/probe.ts', "import '../sim/state.ts';\n")).toEqual([]);
  });

  it('纯逻辑层禁用不可复现的来源', async () => {
    expect(await rulesHit('src/sim/probe.ts', 'export const a = Math.random();\n')).toEqual([
      'no-restricted-properties',
    ]);
    expect(await rulesHit('src/sim/probe.ts', 'export const a = Date.now();\n')).toEqual([
      'no-restricted-globals',
    ]);
  });
});

describe('类型边界', () => {
  const typeErrors = (code: string) => {
    const configPath = path.join(root, 'tsconfig.pure.json');
    const parsed = ts.getParsedCommandLineOfConfigFile(configPath, undefined, {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (d) => {
        throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
      },
    });
    if (!parsed) throw new Error('Cannot read tsconfig.pure.json');
    const probe = path.join(root, 'src/sim/probe.ts');
    const host = ts.createCompilerHost(parsed.options);
    const readSource = host.getSourceFile.bind(host);
    host.getSourceFile = (name, target) =>
      name === probe ? ts.createSourceFile(name, code, target) : readSource(name, target);
    const program = ts.createProgram([probe], parsed.options, host);
    return ts.getPreEmitDiagnostics(program).map((d) => d.code);
  };

  it('纯逻辑层使用 window 或 document 无法编译', () => {
    const CANNOT_FIND_NAME = 2304;
    expect(typeErrors('export const w = window;')).toEqual([CANNOT_FIND_NAME]);
    expect(typeErrors('export const d = 1;')).toEqual([]);
  });
});
