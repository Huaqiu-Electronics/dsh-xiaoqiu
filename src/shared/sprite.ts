/**
 * 精灵图的纯换算：动画名 → 行号、行内第几帧 → background-position、一段动画的时长。
 * 只做算术与查表，不碰 DOM、不读时钟——播放由客户端动画链驱动，视图只消费这里的结果。
 * 与桌面端可共用：图集语义（哪一行是什么动作）只在这一处定义。
 * @module dsh-pet/src/shared/sprite
 */
import { WORK_STATUS_INDEX } from './work-status.ts';
import type { Animations, SpriteSpec } from './types.ts';

/** 行号夹回图集范围：配置写大了不该让整只宠物不可见，退回最后一行。 */
const clampRow = (spec: SpriteSpec, row: number): number => {
  if (!Number.isFinite(row)) return 0;
  const last = Math.max(0, Math.floor(spec.rows) - 1);
  return Math.min(last, Math.max(0, Math.floor(row)));
};

/** 某个名字是否出现在动画池里（池可能是单个名字或档内候选数组）。 */
const inSlot = (slot: unknown, name: string): boolean =>
  typeof slot === 'string' ? slot === name : Array.isArray(slot) && slot.includes(name);

/**
 * 按所属动画池挑语义槽位。
 *
 * 只认配置里「这一段属于哪一档」这件事：点击回应 / 拖拽 / 撞击 / 转向 / 走位 / 睡觉 / 工作状态。
 * 余额、碎碎念、右侧分类里的具体动作没有专属行，统一回落待机行——图集没有对应姿势时，
 * 让宠物保持待机比让它消失或抖动更像话。
 */
function poolRow(spec: SpriteSpec, animations: Animations, anim: string): number | undefined {
  const { frames } = spec;
  if (animations.clicks.includes(anim)) return frames.pat;
  if (animations.drag.includes(anim)) return frames.drag;
  if ((animations.impacts ?? []).includes(anim)) return frames.jump;
  if (animations.turn.includes(anim)) return frames.look ?? frames.idle;
  if (animations.moves.actions.some((action) => action.name === anim)) return frames.walk ?? frames.idle;
  if ((animations.sleep ?? []).some((set) => [...set.start, ...set.loop, ...set.end].includes(anim))) {
    return frames.sleep ?? frames.idle;
  }
  const workPool = animations.events?.workStatus;
  if (Array.isArray(workPool)) {
    const index = workPool.findIndex((slot) => inSlot(slot, anim));
    if (index !== -1) {
      // 等待确认档单独一行（原地张望），其余三档共用工作行，完成 / 出错也回工作行——
      // 图集没有「庆祝」「叹气」的姿势，用工作姿势收尾比跳回待机更连贯。
      return index === WORK_STATUS_INDEX.waiting ? (frames.wait ?? frames.work) : (frames.work ?? frames.idle);
    }
  }
  return undefined;
}

/**
 * 动画名 → 图集行号。
 *
 * 查找次序：`sprite.animations` 的精确映射 → 所属动画池的语义槽位 → 待机行。
 *
 * @param spec - 该条目的精灵图规格。
 * @param animations - 该条目的动画池，用来判断这个名字属于哪一档。
 * @param anim - 动画名（或点播地址；地址不在任何池里，落到待机行）。
 * @returns 0 起的行号，已夹回 `0 .. rows - 1`。
 */
export function resolveSpriteRow(spec: SpriteSpec, animations: Animations, anim: string): number {
  const exact = spec.animations?.[anim];
  if (typeof exact === 'number') return clampRow(spec, exact);
  const byPool = poolRow(spec, animations, anim);
  return clampRow(spec, byPool ?? spec.frames.idle);
}

/** 百分比坐标保留 4 位小数：够精确又不让样式串长出一串浮点尾巴。 */
const pct = (part: number, total: number): string =>
  Number((total > 1 ? (part / (total - 1)) * 100 : 0).toFixed(4)).toString() + '%';

/**
 * 某一行第 `column` 帧的 background-position。
 *
 * 前提：元素的 background-size 是 `columns*100% rows*100%`（即整张图集铺成 columns × rows 格），
 * 此时百分比定位正好把对应格子对齐到元素框。
 *
 * @param spec - 图集规格。
 * @param row - 行号。
 * @param column - 帧序号（0 起）。
 * @returns 可直接写进 `background-position` 的字符串。
 */
export function spriteCellPosition(spec: SpriteSpec, row: number, column: number): string {
  const col = Math.min(Math.max(0, Math.floor(spec.columns) - 1), Math.max(0, Math.floor(column)));
  return pct(col, Math.floor(spec.columns)) + ' ' + pct(clampRow(spec, row), Math.floor(spec.rows));
}

/** 一段动画的时长（秒）= 帧数 / 帧率；帧率非法时按 1 兜底，避免除零变成无限循环。 */
export function spriteDurationSec(spec: SpriteSpec): number {
  const fps = Number.isFinite(spec.fps) && spec.fps > 0 ? spec.fps : 1;
  return Math.max(1, Math.floor(spec.columns)) / fps;
}

/**
 * 视觉缩放：图集帧里的形象通常比视频画布（640×360，脚底 y=330）里的大，
 * 按这个系数把显示尺寸校正回原来的观感；缺省或非法值按 1（= 不做校正）。
 *
 * 只影响画框尺寸，不影响命中区与窗口几何——命中区仍按舞台比例算，与视频模式一致。
 *
 * @param spec - 图集规格。
 * @returns 大于 0 的缩放系数。
 */
export function spriteScale(spec: SpriteSpec): number {
  const scale = Number(spec.scale);
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/**
 * 已播放时长 → 当前帧序号。
 *
 * @param spec - 图集规格。
 * @param elapsedSec - 本段已播放的秒数（调用方负责循环取模）。
 * @returns 0 起的帧序号，已夹回 `0 .. columns - 1`。
 */
export function spriteFrameAt(spec: SpriteSpec, elapsedSec: number): number {
  const fps = Number.isFinite(spec.fps) && spec.fps > 0 ? spec.fps : 1;
  const last = Math.max(0, Math.floor(spec.columns) - 1);
  return Math.min(last, Math.max(0, Math.floor(Math.max(0, elapsedSec) * fps)));
}
