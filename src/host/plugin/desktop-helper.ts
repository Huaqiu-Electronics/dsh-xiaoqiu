/**
 * 桌面 Helper 的组合根：把宠物列表、进程拉起、重启串行化三块拼成对外能力。
 *
 * 只做装配，不含逻辑；三块的分工见 ./desktop/ 下各自模块头。
 * 必须始终成立：requestRestart 是唯一的重启入口，内部串行且不重叠。
 * @module dsh-pet/src/host/plugin/desktop-helper
 */
import { createDesktopPets } from './desktop/pets.ts';
import { createDesktopSpawn } from './desktop/spawn.ts';
import { createDesktopSync } from './desktop/sync.ts';
import type { DesktopHelperDeps } from './desktop/types.ts';

export type { DesktopHelperDeps };

/**
 * 创建桌面 Helper 的全部能力。
 * @param deps - 装配期对象与桌面侧需要的动作函数。
 * @returns 启动、停止、请求重启与素材根解析。
 */
export function createDesktopHelper(deps: DesktopHelperDeps) {
  const pets = createDesktopPets(deps);
  const spawn = createDesktopSpawn({ ...deps, ...pets });
  const sync = createDesktopSync({ ...deps, ...pets, ...spawn });
  // 同进程宿主（独立应用）：没有子进程可探测，桌面窗口由本进程按 DSH_PET_PETS 建。
  // 配置上有桌面宠物就按「桌面显示面在线」处理，后续配置变化由 ./desktop/sync 同步——
  // 宁可多判在线（网页端让位、短暂零只），也绝不允许两边同时画。
  if (process.env.DSH_PET_IN_PROCESS === '1') deps.desktopPresence.set(pets.desktopPetList().length > 0);
  return {
    startHelper: spawn.startHelper,
    stopHelper: spawn.stopHelper,
    stopHelperAndWait: spawn.stopHelperAndWait,
    requestRestart: sync.requestRestart,
    assetRootFor: spawn.assetRootFor,
    userRootFor: spawn.userRootFor,
    markDisposed: spawn.markDisposed,
  };
}

/** 桌面 Helper 生命周期的产出（供下游工厂按需 Pick）。 */
export type DesktopHelper = ReturnType<typeof createDesktopHelper>;
