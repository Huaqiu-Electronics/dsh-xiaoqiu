/**
 * 成品配置的读取：把宿主 `GET /config` 的聚合响应解析成「表单补丁」与「条目实例列表」。
 * 只认成品里合法性说得清的字段：缺字段或类型不对就跳过，让表单保留自己手里的值，不拿坏数据覆盖。
 * 与写方向（`http.ts`）分开：这里纯解析，不发请求、不碰状态。
 * @module dsh-pet/src/client/settings/config/read
 */
import { DEFAULT_FONT } from '../../../shared/fonts.ts';
import { DEFAULT_PHYSICS } from '../../../shared/physics.ts';
import type { FontConfig, Pet, PhysicsParams, Weights } from '../../../shared/types.ts';
import { parseWeights } from '../../../shared/weights.ts';

/** 宿主返回的成品聚合：`main` 是大配置条目，其余键是文件定义的其他宠物条目。 */
export type MergedConfig = Record<string, Record<string, unknown>>;

/** 表单要吃的补丁；字段缺省表示「这次响应里没有可信值」。 */
export interface MainConfigPatch {
  /** main 条目的宠物列表（已深拷贝位置，可直接进编辑列表）。 */
  pets?: Pet[];
  notificationsEnabled?: boolean;
  /** 前台聚焦时也提醒；缺省表示这次响应里没有可信值。 */
  notifyWhenFocused?: boolean;
  clickSoundEnabled?: boolean;
  /** 悬浮显示名字；缺省表示这次响应里没有可信值。 */
  nameTooltipEnabled?: boolean;
  /** 自动化任务静默；缺省表示这次响应里没有可信值。 */
  automationSilent?: boolean;
  /** 一级右键菜单的选显与顺序；缺省或空数组表示默认。 */
  menu?: readonly string[];
  confineToScreen?: boolean;
  trayEnabled?: boolean;
  /** 当前展示的宠物 id（多角色单选）；缺省表示这次响应里没有可信值。 */
  activePetId?: string;
  /** 物理参数：成品已按「内置默认 ← 用户层」填满，缺子键再用内置默认兜底一次。 */
  physics?: PhysicsParams;
  /** 字体：同物理参数。 */
  font?: FontConfig;
  /** 动作频率权重（main 条目）：缺省表示这次响应里没有可信值。 */
  animationWeights?: Weights;
}

/**
 * 从成品聚合里读出 main 条目的表单补丁。
 *
 * @param merged - `GET /config` 的响应体。
 * @returns 表单补丁；`main.pets` 缺失或不是数组时返回 `null`（响应本身坏了，调用方应报错）。
 */
export function readMainConfig(merged: MergedConfig): MainConfigPatch | null {
  const main = merged.main;
  if (!main || !Array.isArray(main.pets)) return null;
  const pets = main.pets as Pet[];
  const patch: MainConfigPatch = {
    // 位置深拷贝：编辑列表与容器手里的成品列表必须是两份数据。
    pets: pets.map((pet) => ({ ...pet, position: { ...pet.position } })),
  };
  if (typeof main.notificationsEnabled === 'boolean') patch.notificationsEnabled = main.notificationsEnabled;
  if (typeof main.notifyWhenFocused === 'boolean') patch.notifyWhenFocused = main.notifyWhenFocused;
  if (typeof main.clickSoundEnabled === 'boolean') patch.clickSoundEnabled = main.clickSoundEnabled;
  if (typeof main.nameTooltipEnabled === 'boolean') patch.nameTooltipEnabled = main.nameTooltipEnabled;
  if (typeof main.automationSilent === 'boolean') patch.automationSilent = main.automationSilent;
  // 菜单只收字符串元素：写坏的项在设置页显示不出来，也就没法编辑，直接丢。
  if (Array.isArray(main.menu)) {
    patch.menu = main.menu.filter((item): item is string => typeof item === 'string');
  }
  if (typeof main.confineToScreen === 'boolean') patch.confineToScreen = main.confineToScreen;
  if (typeof main.trayEnabled === 'boolean') patch.trayEnabled = main.trayEnabled;
  if (typeof main.activePetId === 'string' && main.activePetId) patch.activePetId = main.activePetId;
  if (main.physics && typeof main.physics === 'object') {
    patch.physics = { ...DEFAULT_PHYSICS, ...(main.physics as PhysicsParams) };
  }
  if (main.font && typeof main.font === 'object') {
    patch.font = { ...DEFAULT_FONT, ...(main.font as FontConfig) };
  }
  const weights = parseWeights(main.animationWeights);
  if (weights) patch.animationWeights = weights;
  return patch;
}

/** 一个条目（种类）与它的全部实例；`key` 即素材根。 */
export interface ConfigEntry {
  /** 条目名：`main`，或 `pet/<前缀>-config.json(c)` 的前缀。 */
  readonly key: string;
  /** `main` 由设置页连同全局字段整包写；`pack` 单独写回自己的配置文件。 */
  readonly kind: 'main' | 'pack';
  /** 该条目的实例；位置已深拷贝，`assetRoot` 即条目名。 */
  readonly pets: Pet[];
}

/**
 * 从成品聚合里读出全部条目及其实例（`main` 在前，其余按文件名顺序）。
 *
 * 只带实例字段：条目级的动画池等大对象不挂到每只宠物上——设置页的提交体会被整包
 * 序列化，挂上去等于把动画池复制 N 份。
 *
 * @param merged - `GET /config` 的响应体。
 * @returns 条目列表；`main.pets` 缺失或不是数组时返回 `null`（响应本身坏了，调用方应报错）。
 */
export function readConfigEntries(merged: MergedConfig): ConfigEntry[] | null {
  const main = merged.main;
  if (!main || !Array.isArray(main.pets)) return null;
  const out: ConfigEntry[] = [];
  for (const [key, conf] of Object.entries(merged)) {
    const pets = Array.isArray(conf?.pets) ? (conf.pets as Pet[]) : [];
    out.push({
      key,
      kind: key === 'main' ? 'main' : 'pack',
      pets: pets.map((pet) => ({ ...pet, position: { ...pet.position }, assetRoot: key })),
    });
  }
  return out;
}
