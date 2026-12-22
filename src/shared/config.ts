/**
 * 共享层：把宿主半侧的成品配置拍平成渲染用宠物列表。
 * 不负责读取、合并与校验——那是宿主半侧 readAllConfig 的职责，本层只消费其结果。
 * 不依赖 React / DOM；宿主半侧不 import 本目录，其配置实现自包含、规则须与本层同步。
 * 条目级字段必须吹进每只实例：多实例共享所属条目的同一份值。
 * @module dsh-pet/src/shared/config
 */
import type {
  Animations,
  FontConfig,
  ModelSelection,
  Pet,
  PetDisplay,
  PhysicsParams,
  SpriteSpec,
  Weights,
} from './types.ts';

/** 显示开关白名单：两态就够——桌面进程跑着就显示桌面宠物，浏览器打开网页就显示网页宠物。 */
export const PET_DISPLAYS: PetDisplay[] = ['both', 'none'];

/** 老配置（web / desktop / 缺失）一律当作显示：这两个值只表达"只在一端出现"，
 *  在自动检测的模型下等价于显示；只有显式写 none 才是隐藏。 */
export const normalizeDisplay = (value: unknown): PetDisplay => (value === 'none' ? 'none' : 'both');

/** 该宠物是否参与浏览器半侧渲染（等于"是否显示"）。 */
export const isWebVisible = (display: PetDisplay): boolean => display !== 'none';

/** 该宠物是否参与桌面模式（Electron 透明窗）渲染（等于"是否显示"）。 */
export const isDesktopVisible = (display: PetDisplay): boolean => display !== 'none';

/** 网页端是否渲染某只宠物：显示开关打开，且桌面端不在线。
 *  桌面端在跑时网页让位——两端画同一只就是同一块屏幕上两只小秋；
 *  桌面端一退出（心跳超时）网页自动接管，不需要任何设置项。 */
export const shouldRenderInWeb = (display: PetDisplay, desktopOnline: boolean): boolean =>
  isWebVisible(display) && !desktopOnline;

/** 把成品聚合拍平成渲染用宠物列表。
 *  条目级字段（animations / physics / font 等）由所属条目一份、多实例共享；assetRoot 取条目 key，
 *  即素材根。非 main 条目打 extra 标记：文件宠物在设置页不可编辑、保存时排除。 */
export function flattenConfigPets(merged: Record<string, Record<string, unknown>>): Pet[] {
  const out: Pet[] = [];
  for (const [entry, conf] of Object.entries(merged)) {
    const list = Array.isArray(conf?.pets) ? (conf.pets as Pet[]) : [];
    for (const p of list) {
      out.push({
        ...p,
        animations: conf.animations as Animations | undefined,
        // 静态形象：条目级规格（与 animations 同级），写了就用精灵图集替代 webm 动画。
        sprite: conf.sprite as SpriteSpec | undefined,
        // 一级菜单选显：与 animations 同一类条目级字段，两端拼菜单时都要读它。
        menu: conf.menu as readonly string[] | undefined,
        animationWeights: conf.animationWeights as Weights | undefined,
        eventsRefreshSec: conf.eventsRefreshSec as Record<string, number> | undefined,
        physics: conf.physics as PhysicsParams | undefined,
        font: conf.font as FontConfig | undefined,
        confineToScreen: conf.confineToScreen as boolean | undefined,
        workStatusTexts: conf.workStatusTexts as string[][] | undefined,
        // 睡觉文案：渲染端要能「睡着时点对话/碎碎念就弹拒绝台词」，所以必须在拍平时带出来
        // （与 workStatusTexts 同一类条目级字段：多实例共享所属条目那一份）。
        sleepStartTexts: conf.sleepStartTexts as string[] | undefined,
        sleepEndTexts: conf.sleepEndTexts as string[] | undefined,
        sleepRefuseTexts: conf.sleepRefuseTexts as string[] | undefined,
        whisperModel: conf.whisperModel as ModelSelection | undefined,
        chatModel: conf.chatModel as ModelSelection | undefined,
        // 对话动作联动开关：条目级字段，多实例共享所属条目那一份。
        chatAnimationEnabled: conf.chatAnimationEnabled as boolean | undefined,
        // 笔记面板缩放：面板尺寸由这一项决定，桌面端算窗口上边距时也要读它，所以必须拍平出来。
        notePanelScale: conf.notePanelScale as number | undefined,
        assetRoot: entry,
        extra: entry !== 'main',
      });
    }
  }
  return out;
}
