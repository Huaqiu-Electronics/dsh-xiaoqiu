/**
 * 桌面窗口唤起的契约测试：唤起命令、spawn 选项、失败归一化与路由语义。
 *
 * 这里守的是行为，不是源码文本：detached 与剥离 ELECTRON_RUN_AS_NODE 都是「起进程时用的选项」，
 * 直接断言选项对象就够，不必去读文件的字符。
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  commandExe,
  defaultSchemeProbe,
  openerEnv,
  openerSpawnOptions,
  resolveRevealScheme,
  revealCommand,
  revealDesktopWindow,
  revealUrl,
  spawnOpener,
  type RevealLogger,
} from './reveal.ts';
import { handleRevealRoutes } from './routes/reveal.ts';
import type { PetRouteDeps, RouteInput } from './routes/types.ts';

/** 记日志的替身：只收集，不输出。 */
function recordingLogger(): { logger: RevealLogger; info: string[]; warn: string[] } {
  const info: string[] = [];
  const warn: string[] = [];
  return { logger: { info: (m: string) => info.push(m), warn: (m: string) => warn.push(m) }, info, warn };
}

/** 只带 log 的最小 deps：/reveal 用不到别的东西。 */
function depsWith(log: RevealLogger): PetRouteDeps {
  return { log } as unknown as PetRouteDeps;
}

/** 构造一次路由输入。 */
function input(rest: string, method: string): RouteInput {
  return { url: new URL(`http://127.0.0.1/dsh-pet-7340/${rest}`), rest, method };
}

describe('revealCommand —— 经 shell 打开唤起协议', () => {
  test('win32 走 explorer，参数是 <scheme>://open', () => {
    assert.deepEqual(revealCommand('win32', 'dsh', 'C:\\Windows'), {
      command: 'C:\\Windows\\explorer.exe',
      args: ['dsh://open'],
    });
  });

  test('协议名原样进 URL：二创宿主靠它区分唤谁', () => {
    assert.equal(revealUrl('lobsterai'), 'lobsterai://open');
    assert.deepEqual(revealCommand('darwin', 'lobsterai'), { command: 'open', args: ['lobsterai://open'] });
    assert.deepEqual(revealCommand('linux', 'lobsterai'), {
      command: 'xdg-open',
      args: ['lobsterai://open'],
    });
  });

  test('win32 的 explorer 用系统目录拼绝对路径：PATH 里未必有 C:\\Windows', () => {
    assert.equal(revealCommand('win32', 'dsh', 'D:\\SYSTEM').command, 'D:\\SYSTEM\\explorer.exe');
  });
});

describe('openerEnv —— 起子进程的环境', () => {
  test('剔除 ELECTRON_RUN_AS_NODE：透传下去会以 node 模式跑、开不了窗口', () => {
    const env = openerEnv({ ELECTRON_RUN_AS_NODE: '1', PATH: 'x', DSH_HOME: 'y' });
    assert.equal('ELECTRON_RUN_AS_NODE' in env, false);
    assert.equal(env.PATH, 'x');
    assert.equal(env.DSH_HOME, 'y');
  });

  test('不修改入参对象', () => {
    const base: NodeJS.ProcessEnv = { ELECTRON_RUN_AS_NODE: '1' };
    openerEnv(base);
    assert.equal(base.ELECTRON_RUN_AS_NODE, '1');
  });
});

describe('openerSpawnOptions —— 起子进程的 spawn 选项', () => {
  test('必须 detached 起：跟着宿主继承控制台会被一起带走', () => {
    const options = openerSpawnOptions({ PATH: 'x' });
    assert.equal(options.detached, true);
    assert.equal(options.stdio, 'ignore');
    assert.equal(options.windowsHide, true);
  });

  test('选项里的环境同样已剔除 ELECTRON_RUN_AS_NODE', () => {
    const options = openerSpawnOptions({ ELECTRON_RUN_AS_NODE: '1', PATH: 'x' });
    assert.equal('ELECTRON_RUN_AS_NODE' in options.env, false);
    assert.equal(options.env.PATH, 'x');
  });
});

describe('spawnOpener —— 只看 spawn 事件', () => {
  test('进程起得来就算成功', async () => {
    const outcome = await spawnOpener({ command: process.execPath, args: ['-e', '0'] });
    assert.equal(outcome.revealed, true);
    if (outcome.revealed) assert.equal(outcome.command, process.execPath);
  });

  test('命令不存在时给出 spawn-failed 而不是抛异常', async () => {
    const rec = recordingLogger();
    const outcome = await spawnOpener({ command: 'dsh-pet-no-such-command-xyz', args: [] }, rec.logger);
    assert.equal(outcome.revealed, false);
    if (!outcome.revealed) assert.equal(outcome.reason, 'spawn-failed');
    assert.equal(rec.warn.length, 1);
  });
});

describe('协议自动探测 —— 兼容 Huaqiu 定制版与标准 DSH', () => {
  test('commandExe 剥出 exe 路径，兼容引号、参数与空值', () => {
    assert.equal(commandExe('"C:\\Program Files\\Huaqiu\\App.exe" "%1"'), 'C:\\Program Files\\Huaqiu\\App.exe');
    assert.equal(commandExe('/usr/bin/dsh %1'), '/usr/bin/dsh');
    assert.equal(commandExe('  '), undefined);
    assert.equal(commandExe(undefined), undefined);
  });

  test('用户显式配置优先，不做探测', () => {
    let called = false;
    assert.equal(
      resolveRevealScheme('lobsterai', () => {
        called = true;
        return undefined;
      }),
      'lobsterai',
    );
    assert.equal(called, false);
  });

  test('未配置时按系统已注册协议选：只注册 huaqiu / 只注册 dsh / 都没注册', () => {
    assert.equal(resolveRevealScheme(undefined, (s) => (s === 'huaqiu' ? '"C:\\Huaqiu.exe" "%1"' : undefined)), 'huaqiu');
    assert.equal(resolveRevealScheme(undefined, (s) => (s === 'dsh' ? '"C:\\Dsh.exe" "%1"' : undefined)), 'dsh');
    assert.equal(resolveRevealScheme(undefined, () => undefined), 'dsh');
  });

  test('两个都注册时优先与当前宿主 exe 一致的协议（Windows 大小写/斜杠不敏感）', () => {
    const probe = (s: string): string | undefined =>
      s === 'huaqiu' ? '"C:\\Apps\\Huaqiu.exe" "%1"' : '"C:\\Apps\\Dsh.exe" "%1"';
    assert.equal(resolveRevealScheme(undefined, probe, 'c:/apps/huaqiu.exe'), 'huaqiu');
    assert.equal(resolveRevealScheme(undefined, probe, 'C:\\Apps\\DSH.EXE'), 'dsh');
    assert.equal(resolveRevealScheme(undefined, probe, 'C:\\Other\\Host.exe'), 'huaqiu');
  });

  test('注册表不可读时按宿主 exe 名兜底：Huaqiu 定制版选 huaqiu，其余 dsh', () => {
    assert.equal(
      resolveRevealScheme(undefined, () => undefined, 'C:\\Apps\\Huaqiu Electronic Design Agent Platform.exe'),
      'huaqiu',
    );
    assert.equal(resolveRevealScheme(undefined, () => undefined, 'C:\\Apps\\dsh.exe'), 'dsh');
  });

  test('非 Windows 探测函数一律回退 undefined', () => {
    const probe = defaultSchemeProbe('linux');
    assert.equal(probe('huaqiu'), undefined);
    assert.equal(probe('dsh'), undefined);
  });
});

describe('revealDesktopWindow —— 非桌面宿主不 spawn', () => {
  test('dsh web 直接给 not-desktop', async () => {
    const outcome = await revealDesktopWindow(undefined);
    assert.equal(outcome.revealed, false);
    if (!outcome.revealed) assert.equal(outcome.reason, 'not-desktop');
  });

  test('配了协议名也一样：非桌面宿主不 spawn', async () => {
    const outcome = await revealDesktopWindow('lobsterai');
    assert.equal(outcome.revealed, false);
    if (!outcome.revealed) assert.equal(outcome.reason, 'not-desktop');
  });
});

describe('POST /reveal —— 路由契约', () => {
  test('未命中别的 rest 时不下结论', async () => {
    assert.equal(await handleRevealRoutes(depsWith(recordingLogger().logger), input('state', 'POST')), undefined);
  });

  test('只有 POST：GET 回 405', async () => {
    const result = await handleRevealRoutes(depsWith(recordingLogger().logger), input('reveal', 'GET'));
    assert.equal(result?.kind, 'json');
    if (result?.kind === 'json') assert.equal(result.status, 405);
  });

  test('非桌面宿主回 200 + revealed:false（结论不是协议错误）', async () => {
    const result = await handleRevealRoutes(depsWith(recordingLogger().logger), input('reveal', 'POST'));
    assert.equal(result?.kind, 'json');
    if (result?.kind === 'json') {
      assert.equal(result.status, 200);
      assert.deepEqual(result.obj, { revealed: false, reason: 'not-desktop' });
    }
  });

  test('配置读不到也不抛：仍回 200', async () => {
    // 没有 configPaths＝配置读取会抛，路由必须自己吞掉并交给唤起侧按缺省协议处理。
    const deps = { log: recordingLogger().logger } as unknown as PetRouteDeps;
    const result = await handleRevealRoutes(deps, input('reveal', 'POST'));
    assert.equal(result?.kind, 'json');
    if (result?.kind === 'json') assert.equal(result.status, 200);
  });

  test('用户显式写了 revealScheme 时照常回 200', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-pet-reveal-'));
    try {
      const userFile = join(dir, 'main-config.jsonc');
      writeFileSync(userFile, '{"revealScheme":"huaqiu"}', 'utf8');
      const deps = {
        log: recordingLogger().logger,
        configPaths: { userFile, defaultFile: join(dir, 'missing.jsonc'), petDir: join(dir, 'pet') },
      } as unknown as PetRouteDeps;
      const result = await handleRevealRoutes(deps, input('reveal', 'POST'));
      assert.equal(result?.kind, 'json');
      if (result?.kind === 'json') assert.equal(result.status, 200);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
