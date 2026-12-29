/**
 * 把桌面宿主主窗口叫回前台：点系统通知、右键「打开软件」、点工作状态气泡都走这里。
 *
 * 宿主自己是后台进程，Windows 前台锁会拒绝它的 `SetForegroundWindow`；`show()` 对已可见窗口更是
 * 空操作，只有从最小化 `restore()` 才带得起来。唯一稳定的是把激活交回 shell：explorer 用
 * `ShellExecute` 打开 `<scheme>://open`，协议处理器即宿主自己，第二实例转给首实例 →
 * `focusPrimaryWindow()`，前台权限由 shell 转交。
 *
 * 协议名来自配置 `revealScheme`（默认 `dsh`）：协议归属由注册表决定，内嵌 dsh 运行时的宿主注册的是
 * 自己的协议，写错就会唤醒别人。
 * @module dsh-pet/src/host/reveal
 */
import { execFileSync, spawn } from 'node:child_process';
import { win32 } from 'node:path';
import { isDesktopHost } from './host-shape.ts';

/** 一次唤起尝试的结论：`revealed:false` 是结论不是异常，调用方一律按 200 处理。 */
export type RevealOutcome =
  { revealed: true; command: string } | { revealed: false; reason: 'not-desktop' | 'spawn-failed'; message?: string };

/** 记日志用的最小接口：`FileLogger` 满足它，测试替身也满足。 */
export interface RevealLogger {
  info?(message: string): void;
  warn?(message: string): void;
}

/** 唤起 URL：协议只表示「把主窗口叫回前台」，不带其它参数。 */
export function revealUrl(scheme: string): string {
  return `${scheme}://open`;
}

/** 自动探测候选：Huaqiu 定制宿主与标准 DSH 宿主。 */
const REVEAL_SCHEME_CANDIDATES = ['huaqiu', 'dsh'] as const;

/** 协议探测：返回该协议 `shell\open\command` 的原始值；未注册返回 undefined。 */
export type SchemeProbe = (scheme: string) => string | undefined;

/** 从 `shell\open\command` 的值里剥出 exe 路径（可能带引号和 `%1` 参数）。 */
export function commandExe(command: string | undefined): string | undefined {
  if (command === undefined) return undefined;
  const trimmed = command.trim();
  if (trimmed.startsWith('"')) return trimmed.slice(1).split('"')[0] || undefined;
  return trimmed.split(/\s+/)[0] || undefined;
}

/** 同一 exe：Windows 路径大小写不敏感、斜杠归一。 */
function sameExe(a: string | undefined, b: string | undefined): boolean {
  if (a === undefined || b === undefined) return false;
  const norm = (p: string): string => p.replace(/\//g, '\\').toLowerCase();
  return norm(a) === norm(b);
}

/**
 * 解析最终协议名：用户显式配置优先；否则按系统已注册协议自动适配。
 *
 * 两个协议都注册时优先与当前宿主 exe 一致的那个，避免定制版与标准 DSH 同装时唤错应用；
 * 注册表不可读时按当前宿主 exe 名兜底（`huaqiu` → huaqiu），其余回退 `dsh`。
 *
 * @param configured - 用户显式配置的协议名（不能传内置默认值）。
 * @param probe - 系统协议探测函数。
 * @param currentExe - 当前宿主 exe 路径，缺省取 `process.execPath`。
 * @returns 要打开的协议名。
 */
export function resolveRevealScheme(
  configured: string | undefined,
  probe: SchemeProbe,
  currentExe = process.execPath,
): string {
  if (configured) return configured;
  const registered: { scheme: string; exe: string }[] = [];
  for (const scheme of REVEAL_SCHEME_CANDIDATES) {
    const exe = commandExe(probe(scheme));
    if (exe !== undefined) registered.push({ scheme, exe });
  }
  const own = registered.find((item) => sameExe(item.exe, currentExe));
  if (own !== undefined) return own.scheme;
  if (registered.length > 0) return registered[0].scheme;
  // 注册表查不到（安全策略禁用 reg.exe / 首次安装未注册）时看宿主自身：
  // Huaqiu 定制版 exe 名带 huaqiu，用它的协议；其余仍回退标准 dsh。
  return /huaqiu/i.test(win32.basename(currentExe)) ? 'huaqiu' : 'dsh';
}

/**
 * Windows 用 reg.exe 查 `HKCR\<scheme>\shell\open\command`：HKCR 是 HKCU/HKLM 的合并视图，
 * 既有用户级注册也能查到；只认 `REG_SZ` / `REG_EXPAND_SZ` 行，不依赖系统语言的「默认」字样。
 */
const win32SchemeProbe: SchemeProbe = (scheme) => {
  try {
    const systemRoot = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows';
    const out = execFileSync(
      win32.join(systemRoot, 'System32', 'reg.exe'),
      ['query', `HKCR\\${scheme}\\shell\\open\\command`, '/ve'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true },
    );
    const line = out.split(/\r?\n/).find((l) => /REG_(?:SZ|EXPAND_SZ)/.test(l));
    return line?.replace(/^.*?REG_(?:SZ|EXPAND_SZ)\s+/, '').trim();
  } catch {
    return undefined;
  }
};

/** 按平台取探测函数；非 Windows 没有统一协议注册表接口，回退默认 `dsh`。 */
export function defaultSchemeProbe(platform: NodeJS.Platform = process.platform): SchemeProbe {
  return platform === 'win32' ? win32SchemeProbe : () => undefined;
}

/**
 * 唤起用到的平台命令。
 *
 * win32 只能是 explorer：`cmd /c start` 与 PowerShell 都是宿主的子进程，继承不到前台权限；
 * explorer 走 shell 的 `ShellExecute`，把请求交给已运行的 shell 处理。
 *
 * win32 必须给**绝对路径**：宿主的 PATH 未必含 `C:\Windows`（被启动器注入过的环境就是这样），
 * 按名字起会直接 `ENOENT`——唤起一次都不会发生，而且只表现为「点了没反应」。
 *
 * @param platform - `process.platform` 的取值。
 * @param scheme - 唤起协议名（配置 `revealScheme`）。
 * @param systemRoot - Windows 目录；缺省取 `SystemRoot` / `WINDIR`，都没有才退回 `C:\Windows`。
 * @returns 可执行文件名与参数（URL 就是唯一参数）。
 */
export function revealCommand(
  platform: NodeJS.Platform,
  scheme: string,
  systemRoot = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows',
): { command: string; args: string[] } {
  // win32 分支必须用 win32.join：语义上是 Windows 路径，拼在别的平台上跑测试也不能出现混合分隔符。
  const url = revealUrl(scheme);
  if (platform === 'win32') return { command: win32.join(systemRoot, 'explorer.exe'), args: [url] };
  if (platform === 'darwin') return { command: 'open', args: [url] };
  return { command: 'xdg-open', args: [url] };
}

/**
 * 组装给子进程用的环境：去掉 `ELECTRON_RUN_AS_NODE`。
 *
 * 宿主自己就是被这个变量以纯 Node 模式拉起来的；透传下去，协议处理器（DSH 的 exe）会以 node 模式
 * 跑、开不了窗口，然后立刻退出——协议空转，连日志都没有（与 issue #63 同一个坑）。
 *
 * @param base - 起始环境（通常是 `process.env`）。
 * @returns 副本；`base` 本身不被修改。
 */
export function openerEnv(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...base };
  delete env.ELECTRON_RUN_AS_NODE;
  return env;
}

/**
 * 起 opener 用的 spawn 选项。
 *
 * `detached: true` 不是可选项：explorer 只在**没有控制台**时才把参数当「协议打开」转发给已运行的
 * shell，跟着宿主继承控制台时它启动完就退，窗口一次都不会被叫醒。这与「PowerShell 不能 detached」
 * 不矛盾——那条是 `DETACHED_PROCESS` 撞上 `CREATE_NO_WINDOW` 让进程根本起不来，边界按子进程类型定。
 *
 * @param base - 起始环境（通常是 `process.env`）。
 * @returns 传给 `spawn` 的选项；`env` 已剔除 `ELECTRON_RUN_AS_NODE`。
 */
export function openerSpawnOptions(base: NodeJS.ProcessEnv): {
  stdio: 'ignore';
  windowsHide: true;
  detached: true;
  env: NodeJS.ProcessEnv;
} {
  return { stdio: 'ignore', windowsHide: true, detached: true, env: openerEnv(base) };
}

/**
 * 起一个进程去打开协议，`spawn` 事件到达即算成功。
 *
 * 判定只看「进程起没起来」：真正把窗口提到前台的是协议处理器与首实例，opener 成功启动后自己会退出。
 *
 * @param spec - 命令与参数（{@link revealCommand} 的产物，测试也可传任意命令）。
 * @param logger - 可选日志出口；只记失败。
 * @returns 唤起结论，永不 reject。
 */
export function spawnOpener(spec: { command: string; args: string[] }, logger?: RevealLogger): Promise<RevealOutcome> {
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(spec.command, spec.args, openerSpawnOptions(process.env));
    } catch (e: unknown) {
      resolve({ revealed: false, reason: 'spawn-failed', message: e instanceof Error ? e.message : String(e) });
      return;
    }
    child.once('error', (err) => {
      logger?.warn?.(`[dsh-pet] 唤起桌面窗口失败（${spec.command}）：${err.message}`);
      resolve({ revealed: false, reason: 'spawn-failed', message: err.message });
    });
    child.once('spawn', () => {
      // unref 之后父进程不再等它：explorer 会把请求转给 shell 再自己退出，与我们无关。
      child.unref();
      resolve({ revealed: true, command: spec.command });
    });
  });
}

/**
 * 把桌面宿主主窗口叫回前台。
 *
 * @param scheme - 用户显式配置的唤起协议名；缺省时按系统已注册协议自动探测，不留「不唤起」的空档。
 * @param logger - 可选日志出口；只记结论，不刷屏。
 * @returns 唤起结论；非桌面宿主直接给 `not-desktop`，不 spawn 任何进程。
 */
export async function revealDesktopWindow(scheme: string | undefined, logger?: RevealLogger): Promise<RevealOutcome> {
  if (!isDesktopHost()) return { revealed: false, reason: 'not-desktop' };
  const resolved = resolveRevealScheme(scheme, defaultSchemeProbe());
  const outcome = await spawnOpener(revealCommand(process.platform, resolved), logger);
  if (outcome.revealed) logger?.info?.(`[dsh-pet] 唤起桌面窗口：ok（${outcome.command}，协议 ${resolved}）`);
  return outcome;
}
