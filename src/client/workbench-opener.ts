/**
 * 工作台打开资源的桥：app.ts 从 DSH 的 sidebarRight 服务惰性取到 openResource，
 * 注册成页面级单例；pet/multi 消费 sections.openFile 时调它开新 tab。
 *
 * 同时提供「这个文件是否已在工作台打开」的判定：app.ts 注册一个 checker，
 * 直接查 sidebarRight 的真实已打开 tab（tabsIn）。查不到时一律按「未打开」处理——
 * 宁可多弹一次确认框，也不误判为已打开而静默吞掉候选（那会让用户点确认时拿到
 * not-found、开不出新 tab）。不做本地记忆：tab 关掉后必须能重新打开。
 *
 * 为什么不直接在 multi.ts 里 inject sidebarRight：dsh-pet 的约定是可选能力缺失只降级、
 * 不阻断加载；直接 inject 会让服务缺席时整个插件加载失败。惰性探测 + 单例桥把这件事
 * 留在 app.ts 的 apply 里，缺服务时 opener 保持 undefined，openFile 只记一句告警。
 * 页面级单例，标签页之间不共享。
 *
 * @module dsh-pet/src/client/workbench-opener
 */

/** 打开一个 dsh-resource 地址；成功返回 true。 */
export type WorkbenchOpener = (address: string) => boolean;

/**
 * 判断一个 absolute scope 地址是否已在工作台打开。
 * 返回 true/false = 工作台给出了确定结论；undefined = 查询能力不可用，
 * 调用方按「未打开」处理（宁可弹窗，不可误吞候选）。
 */
export type WorkbenchOpenChecker = (address: string) => boolean | undefined;

let opener: WorkbenchOpener | undefined;
let checker: WorkbenchOpenChecker | undefined;

/** 注册 opener（唯一调用点是 app.ts 的 apply；重复注册覆盖）。 */
export function setWorkbenchOpener(fn: WorkbenchOpener | undefined): void {
  opener = fn;
}

/** 注册已打开查询（唯一调用点是 app.ts 的 apply；重复注册覆盖）。 */
export function setWorkbenchOpenChecker(fn: WorkbenchOpenChecker | undefined): void {
  checker = fn;
}

/**
 * 在工作台打开资源；没有可用服务时返回 false（不抛错、不阻断）。
 * @param address - 宿主构造好的 dsh-resource 地址。
 */
export function openInWorkbench(address: string): boolean {
  if (opener === undefined) return false;
  try {
    return opener(address) !== false;
  } catch (error) {
    console.error('[dsh-pet] 工作台打开资源失败（已忽略）：', error);
    return false;
  }
}

/**
 * 文件是否已在工作台打开。只信 checker 返回的确定结论（真实 tab 状态）；
 * 能力缺失、返回 undefined 或抛错一律返回 false —— 不确定就弹窗，绝不静默吞候选。
 * @param address - absolute scope 的 dsh-resource 地址（与 openFile section 同口径）。
 */
export function isWorkbenchFileOpen(address: string): boolean {
  if (checker === undefined) return false;
  try {
    return checker(address) === true;
  } catch (error) {
    console.warn('[dsh-pet] 工作台已打开查询失败，按未打开处理：', error);
    return false;
  }
}

/** 清空 opener / checker；测试用。 */
export function resetWorkbenchOpener(): void {
  opener = undefined;
  checker = undefined;
}
