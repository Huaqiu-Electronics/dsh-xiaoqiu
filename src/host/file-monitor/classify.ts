/**
 * 可打开工程文件分类与选中项解析（纯函数，可单独测试）。
 *
 * 原生 addon 的 status() 只给选中显示名，全路径在 SelectionChanged 事件的 detail 里，
 * 以 "; " 分隔；这里按「绝对路径优先、显示名 + 目录兜底」还原完整路径，再按扩展名白名单分类。
 *
 * @module dsh-pet/src/host/file-monitor/classify
 */
import { basename, extname, isAbsolute, join } from 'node:path';
import { PROJECT_EXTENSIONS } from '../../shared/constants.ts';
import type { MonitorStatus } from './addon.ts';

/** 默认识别的工程文件：AD 与 KiCad 的 PCB / 原理图 / 工程。
 *  与共享层、两端拖拽入口同源（PROJECT_EXTENSIONS），不再各维护一份白名单。 */
export const DEFAULT_EXTENSIONS = PROJECT_EXTENSIONS;

/** 扩展名 → 展示名（小写、带点）。未列出的扩展名走兜底标签「工程文件」。 */
export const AD_KIND_LABELS: Record<string, string> = {
  '.pcbdoc': 'PCB 电路板',
  '.schdoc': '原理图',
  '.prjpcb': 'Altium 工程',
  '.kicad_pro': 'KiCad 工程',
  '.kicad_sch': 'KiCad 原理图',
  '.kicad_pcb': 'KiCad PCB',
};

/** 把配置里的扩展名数组归一成小写带点的集合；空/非法项丢弃。 */
export function normalizeExtensions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_EXTENSIONS];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const lower = item.trim().toLowerCase();
    if (lower === '') continue;
    const withDot = lower.startsWith('.') ? lower : '.' + lower;
    if (!out.includes(withDot)) out.push(withDot);
  }
  return out.length > 0 ? out : [...DEFAULT_EXTENSIONS];
}

/** 分类一个路径；不是白名单里的工程文件 → null。 */
export function classifyAdFile(
  filePath: string,
  extensions: readonly string[],
): { kind: string; label: string } | null {
  const ext = extname(filePath).toLowerCase();
  return extensions.includes(ext) ? { kind: ext, label: AD_KIND_LABELS[ext] ?? '工程文件' } : null;
}

/**
 * 从 SelectionChanged 的 detail 还原选中项完整路径。
 *
 * detail 在原生侧是 `selectedPaths` 或 `selectedNames` 以 "; " 拼接；status 里的
 * `selectedItems` 是同一批显示名。优先采用绝对路径，显示名则与 folderPath 拼回全路径。
 */
export function selectedPathsFrom(
  detail: string,
  status: Pick<MonitorStatus, 'folderPath' | 'selectedItems'>,
): string[] {
  const names = new Set(status.selectedItems.map((n) => n.toLowerCase()));
  const parts = detail
    .split('; ')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  const out: string[] = [];
  for (const part of parts) {
    if (isAbsolute(part)) {
      if (names.size === 0 || names.has(basename(part).toLowerCase())) out.push(part);
      continue;
    }
    if (names.has(part.toLowerCase()) && status.folderPath !== '') out.push(join(status.folderPath, part));
  }
  return [...new Set(out)];
}

/**
 * 从 DragEnd 的 detail 还原拖拽源文件路径。
 *
 * 原生侧 detail 形如 `源: C:\a\Board.PrjPcb; C:\a\Sch.SchDoc    -> 目标: 某窗口`：
 * 前缀 `源: ` 之后、`    -> 目标: ` 之前是拖拽源，以 `; ` 分隔（优先完整路径，拿不到时是显示名）。
 * 绝对路径直接采用；显示名与 folderPath 拼回全路径。空 detail 返回空数组。
 */
export function dragSourcePathsFrom(detail: string, status: Pick<MonitorStatus, 'folderPath'>): string[] {
  const SOURCE_PREFIX = '源: ';
  const TARGET_MARK = '    -> 目标: ';
  let body = detail.trim();
  if (body.startsWith(SOURCE_PREFIX)) body = body.slice(SOURCE_PREFIX.length);
  const targetAt = body.indexOf(TARGET_MARK);
  if (targetAt >= 0) body = body.slice(0, targetAt);
  const out: string[] = [];
  for (const part of body.split('; ')) {
    const item = part.trim();
    if (item === '') continue;
    if (isAbsolute(item)) {
      out.push(item);
    } else if (status.folderPath !== '') {
      out.push(join(status.folderPath, item));
    }
  }
  return [...new Set(out)];
}

/** 一组路径里第一只可打开工程文件（按数组顺序，即资源管理器里的选中顺序）。 */
export function firstAdFile(
  paths: readonly string[],
  extensions: readonly string[],
): { filePath: string; kind: string; label: string } | null {
  for (const filePath of paths) {
    const hit = classifyAdFile(filePath, extensions);
    if (hit) return { filePath, ...hit };
  }
  return null;
}
