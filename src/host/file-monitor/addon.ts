/**
 * 文件监控原生 addon（Win32）：加载、类型与平台降级。
 *
 * addon 是 N-API 模块，导出 start/stop/isRunning/status/drainEvents 五个同步函数；
 * 原生侧自带 STA 线程与全局鼠标钩子，JS 侧只做短促的锁内拷贝 + 150ms 轮询。
 * 预编译二进制随包发布（native/file-monitor/prebuilds/win32-x64），消费方不需要 MSVC。
 *
 * 加载是惰性的：配置没开、或非 Windows 平台时绝不碰 .node 文件；加载失败只记录原因，
 * 不影响插件激活。宿主半侧不 import src/shared（DSH 单文件加载约束），类型在此自持一份。
 *
 * @module dsh-pet/src/host/file-monitor/addon
 */
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 鼠标位置。 */
export interface MonitorPoint {
  x: number;
  y: number;
}

/** status() 的快照。 */
export interface MonitorStatus {
  cursor: MonitorPoint;
  rootClass: string;
  inBrowser: boolean;
  browserHwnd: string | null;
  folderPath: string;
  overItem: boolean;
  hoverItemName: string;
  hoverItemSelected: boolean;
  selectedItems: string[];
  dragState: string;
  dragStateCode: number;
  dragSource: string;
  dragTarget: string;
  dragEvidence: boolean;
  monitoring: boolean;
}

/** drainEvents() 的一条事件。kind 是中文名，判种类请以 kindCode 为准。 */
export interface MonitorEvent {
  kind: string;
  kindCode: number;
  timestamp: string;
  summary: string;
  detail: string;
}

/** addon 的导出。clearSelection 可选，兼容尚未重编的旧二进制与测试假 addon。 */
export interface MonitorAddon {
  start(): boolean;
  stop(): boolean;
  isRunning(): boolean;
  status(): MonitorStatus;
  drainEvents(): MonitorEvent[];
  clearSelection?(): boolean;
}

/** SelectionChanged 在 native/core/monitor_types.h 的枚举序号。 */
export const SELECTION_CHANGED_CODE = 2;
/** DragEnd（拖拽松手投放）在 native/core/monitor_types.h 的枚举序号。 */
export const DRAG_END_CODE = 5;

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const RELATIVE = join('native', 'file-monitor', 'prebuilds', 'win32-x64', 'monitor_addon.node');

/**
 * 候选路径：lib/*.js（打包产物）与 src/host/file-monitor/*.ts（源码直跑）各一份。
 * 只设这两处，不猜 process.cwd()——调用方的工作目录与包位置无关。
 */
const CANDIDATES = [join(here, '..', RELATIVE), join(here, '..', '..', '..', RELATIVE)];

let cached: { addon: MonitorAddon | null; error: string | null } | null = null;

/** 惰性加载：只在配置启用时调用；失败原因缓存，避免每 150ms 重试一次 require。 */
export function loadMonitorAddon(): { addon: MonitorAddon | null; error: string | null } {
  if (cached !== null) return cached;
  if (process.platform !== 'win32') {
    cached = { addon: null, error: `文件监控仅支持 Windows（当前 ${process.platform}）` };
    return cached;
  }
  const found = CANDIDATES.find((p) => existsSync(p));
  if (found === undefined) {
    cached = { addon: null, error: `未找到文件监控预编译模块：${CANDIDATES[0]}` };
    return cached;
  }
  try {
    cached = { addon: require(found) as MonitorAddon, error: null };
  } catch (e) {
    cached = { addon: null, error: `加载文件监控模块失败：${e instanceof Error ? e.message : String(e)}` };
  }
  return cached;
}
