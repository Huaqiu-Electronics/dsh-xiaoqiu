/** 设置页「右键菜单」卡的菜单项目录：id、文案与是否仅桌面端有。 */

/** 纯桌宠精简后的菜单固定项顺序：睡觉/起来、显示/隐藏、回到初始位置。 */
export const MENU_ORDER = [
  'sleep',
  'display',
  'home',
] as const;

/** 一级菜单项 id：叶子取 action，分支取分支 id。 */
export type MenuItemId = (typeof MENU_ORDER)[number];

/** 菜单文案的唯一来源：设置页列表与两端菜单都从这里取，改文案只改这一处。
 *  sleep 一项在菜单里随状态显示「睡觉」或「起来」，这里给两者合写的说明。 */
export const MENU_LABELS: Readonly<Record<MenuItemId, string>> = {
  sleep: '睡觉 / 起来',
  display: '显示 / 隐藏',
  home: '回到初始位置',
};
