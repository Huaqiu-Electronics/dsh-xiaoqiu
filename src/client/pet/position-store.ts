/**
 * 拖拽落点的浏览器本地持久化：拖完记住归一化中心，下次打开回到上次位置。
 *
 * 落点是「用户当前摆在哪」，不是配置字段——不写磁盘配置就不会触发桌面 Helper 重启，
 * 也不与设置页的角落默认值打架。重置时统一清掉，并通知同一页面里已挂载的宠物卡立刻回默认位置；
 * 桌面 Helper 是另一个浏览上下文，由宿主的 `config` 状态段带 `positionReset` 信号跨进程通知。
 * @module dsh-pet/src/client/pet/position-store
 */
import type { Center } from './motion/geometry.ts';

const STORAGE_KEY = 'dsh-pet:custom-pos:v1';
type Stored = Record<string, Center>;
type Listener = () => void;
const listeners = new Set<Listener>();

/** 读取本地存储里的全部落点；隐私模式或解析失败一律当空。 */
function readAll(): Stored {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (raw === undefined || raw === null || raw === '') return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Stored;
  } catch {
    return {};
  }
}

function writeAll(value: Stored): void {
  try {
    if (value === undefined) return;
    const keys = Object.keys(value);
    if (keys.length === 0) globalThis.localStorage?.removeItem(STORAGE_KEY);
    else globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // 存储不可用时退化为「本次会话内有效」，不影响拖拽本身。
  }
}

/** 读某只宠物上次拖拽的归一化中心；没有记录返回 null。 */
export function readCustomPos(petId: string): Center | null {
  const hit = readAll()[petId];
  if (!hit || typeof hit !== 'object') return null;
  const { rx, ry } = hit as Partial<Center>;
  if (typeof rx !== 'number' || !Number.isFinite(rx) || typeof ry !== 'number' || !Number.isFinite(ry)) return null;
  return { rx, ry };
}

/** 记住某只宠物的最新拖拽落点；传 null 清掉这一只的记录。 */
export function writeCustomPos(petId: string, center: Center | null): void {
  const all = readAll();
  if (center === null) delete all[petId];
  else all[petId] = { rx: center.rx, ry: center.ry };
  writeAll(all);
}

/** 清除拖拽位置记录（不传 petId 则清全部），并通知本页已挂载的宠物卡回到角落默认位置。 */
export function clearCustomPos(petId?: string): void {
  if (petId === undefined) writeAll({});
  else writeCustomPos(petId, null);
  for (const listener of listeners) listener();
}

/** 订阅位置重置；返回取消订阅函数。 */
export function onPositionReset(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
