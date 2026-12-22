/**
 * 桌面端生命周期：/reload 重启 Helper，/desktop-stop 把所有宠物关掉（彻底），/quit 关闭宿主应用。
 *
 * 三条路径的边界：
 *   /reload       —— 改配置后重启 Helper，宠物列表、display、size 变化都要走它；发起者就是
 *                    即将被换掉的 Helper，响应不保证送达，故不 await。
 *   /desktop-stop —— 把 main layer 里所有宠物的 display 持久化为 'none'，再停 Helper 且不重启。
 *                    不是"让网页端接管"——是**彻底关掉两边**。原因：托盘"关闭桌面桌宠"的预期
 *                    是宠物消失，而不是 Helper 进程死了但网页端又冒出来一只（双端互斥只是
 *                    防止同屏两只，不帮用户兜底"点关闭但没真关"的体感）。
 *                    DSH bridge 下 Helper 自己退会被宿主守护循环当成崩溃重启，托盘"退出"菜单项
 *                    又因为宿主不提供 shutdownApp 而不出现——这条端点就是 bridge 模式唯一能
 *                    从托盘主动把 Helper 关掉的出口。
 *   /quit         —— 让宿主应用整体退出（整个 DSH 退出）。DSH 内宿主不提供 shutdownApp，
 *                    GET 因此回 canQuit:false，退出菜单项不出现；独立模式才走 app.quit()。
 *
 * 不负责 Helper 进程本身的拉活与重启（归桌面侧 spawn/sync）。
 * 依赖（PetRouteDeps）显式传入，模块内不读全局、不建状态。
 * @module dsh-pet/src/host/routes/desktop
 */
import { mkdir, writeFile } from 'node:fs/promises';
import type { PetRouteDeps, RouteInput } from './types.ts';
import type { RouteResult } from '../http.ts';
import { readAllConfig, saveUserConfig } from '../config.ts';
import { resolveConfigLayer } from './config/layer.ts';
import { failResult, methodNotAllowed, okResult } from './result.ts';

/**
 * 把所有 layer（main + 条目）里所有宠物的 display 持久化为 'none'。
 *
 * 放在 stopHelperAndWait **之前**：Helper 进程死了就没人管 display 持久化了。
 * 写盘流程与 routes/config/display.ts 的 setPetDisplay 完全一致：readAllConfig 合并 →
 * resolveConfigLayer 定位每层文件 → saveUserConfig 校验 + 重建 → writeFile。
 * 所有层都改：当前只有 main layer 有宠物，但架构上条目也可能有——都改成 none，
 * 避免 Helper 重启时某个条目又把宠物带出来。
 */
async function persistAllDisplayToNone(deps: PetRouteDeps): Promise<void> {
  const { configPaths, state, lock, log } = deps;
  try {
    const merged = readAllConfig(configPaths);
    let touchedAny = false;

    for (const [entry, conf] of Object.entries(merged)) {
      const pets = Array.isArray(conf?.pets) ? (conf.pets as Record<string, unknown>[]) : [];
      if (!pets.length) continue;
      const hidden = pets.map((p) => ({ ...p, display: 'none' }));
      const resolved = resolveConfigLayer(deps, entry);
      if (!resolved.ok) {
        log.warn(`[dsh-pet] persistAllDisplayToNone: entry ${entry} 找不到配置文件`);
        continue;
      }
      const clean = saveUserConfig({ pets: hidden }, resolved.layer.existing);
      if (!clean) {
        log.warn(`[dsh-pet] persistAllDisplayToNone: entry ${entry} 的 pets 校验失败，跳过`);
        continue;
      }
      await mkdir(resolved.layer.dir, { recursive: true });
      await writeFile(resolved.layer.path, JSON.stringify(clean, null, 2), 'utf8');
      touchedAny = true;
      for (const p of pets) {
        const id = typeof p.id === 'string' ? p.id : String(p.id ?? '');
        if (id) lock.release({ petId: id, force: true });
      }
    }

    if (touchedAny) state.writeSection('config', {});
  } catch (e) {
    log.warn(`[dsh-pet] persistAllDisplayToNone 失败：${e instanceof Error ? e.message : String(e)}`);
  }
}

/** 桌面端生命周期领域：未命中返回 undefined，命中返回应答。 */
export async function handleDesktopRoutes(deps: PetRouteDeps, input: RouteInput): Promise<RouteResult | undefined> {
  const { log, optionalService, requestRestart, stopHelperAndWait, desktopPresence } = deps;
  const { method, rest } = input;

  // 桌面端「重载配置」（右键菜单 → POST /reload）：重启桌面 Helper，全部窗口按最新配置重建。
  // 与保存走同一条重启路径（requestRestart），宠物数量 / display / size 的变化同样生效——渲染端
  // 就地重拉做不到这几项。发起者就是即将被重启的 helper，故不 await、立刻回 200。
  if (rest === 'reload') {
    if (method !== 'POST') return methodNotAllowed();
    void requestRestart();
    return okResult({ reloading: true });
  }

  // 托盘「关闭桌面桌宠」：先持久化所有 display=none，再停 Helper。**不重启**。
  // 关键：持久化必须同步在停 Helper 之前完成——否则 Helper 进程死了就没人写盘了。
  // desktopPresence 同时写 false：就算后面守护循环真的拉起新 Helper（display=none 应该不会），
  // 网页端也因为 desktopPresence=true 而让位，不会出现同屏两只。
  if (rest === 'desktop-stop') {
    if (method === 'GET') return okResult({ canStop: true });
    if (method !== 'POST') return methodNotAllowed();

    // 1. 持久化所有 main pets → display=none。await 完成后才往下走，确保 Helper 重启时读到新值。
    await persistAllDisplayToNone(deps);

    // 2. 写离线信号 + 停 Helper。不 await 停 Helper——Helper 收到 200 才会把菜单项关掉，
    // await 住会让响应写不出去。推到下一拍执行，让本次 200 先落盘。
    desktopPresence.set(false);
    setImmediate(() => {
      stopHelperAndWait('tray-desktop-stop').catch((e: unknown) => {
        log.warn(`[dsh-pet] 托盘停桌面 Helper 失败：${e instanceof Error ? e.message : String(e)}`);
      });
    });
    return okResult({ ok: true });
  }

  // 托盘「退出」（托盘菜单 → GET 探能力 / POST 执行，issue #178）。不能让 helper 自己 app.quit()：
  // BRIDGE 模式下它由宿主拉起，退出会被当成崩溃按指数退避重启，点了只是闪一下、进程还在；
  // 必须由宿主执行「停 Helper + 关服务 + 退出」。该能力只有独立模式提供，DSH 内 canQuit:false。
  if (rest === 'quit') {
    // 能力按请求时软取：DSH 宿主没有这个服务（裸读属性会抛，见 optionalService 的说明），
    // 于是拿到 undefined → canQuit:false，退出菜单项不出现；独立模式取得到 → 菜单可用。
    const quit = optionalService('shutdownApp');
    const canQuit = typeof quit === 'function';
    if (method === 'GET') return okResult({ canQuit });
    if (method !== 'POST') return methodNotAllowed();
    // 失败按动作端点口径回 200 + 结构化结果（与 /pet-display 一致）：不支持退出不是协议层错误。
    if (!canQuit) {
      return failResult('unsupported', '宿主未提供退出能力（DSH 内请关闭桌面桌宠）');
    }
    // 不 await：收尾会先停掉发起请求的这个 Helper，响应不保证送达（与 /reload 同一处境）。
    // 推到下一拍再执行，让本次 200 先写出去。
    setImmediate(() => {
      try {
        (quit as (reason: string) => void)('托盘退出');
      } catch (e: unknown) {
        log.warn(`[dsh-pet] 托盘退出失败：${e instanceof Error ? e.message : String(e)}`);
      }
    });
    return okResult({ ok: true });
  }

  return undefined;
}
