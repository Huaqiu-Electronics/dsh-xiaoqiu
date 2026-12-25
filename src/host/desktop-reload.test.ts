/**
 * 宿主「重载配置」契约测试：POST /dsh-pet-7340/reload → 宿主 syncDesktop()。
 *
 * 背景：桌面宠物的配置只在 Helper 启动时拉一次（renderer.js 的 boot → GET /config），手改配置后
 * 桌面端不会自己跟上；/reload 把这条路径显式暴露出来。
 *
 * 重载必须复用 syncDesktop()（串行队列 + 等旧进程真正退出），不得自己实现一套停/起：
 *   ① 每只桌面宠物一个窗口，是宿主启动时按 DSH_PET_PETS 建的——就地重拉改不了宠物数量 / display / size；
 *   ② 余额 / 触发计数 / 工作状态等全局轮询由 events.js 的 loopsStarted 一次性启动，就地重建 sprite 会漏启新循环或留下旧定时器。
 *
 * 本文件钉住宿主侧契约（两半各自构建、无法互相 import，只能读源码断言）：
 *   ① 宿主有 POST /reload 路由，且它调用的正是 requestRestart()，且不写任何配置文件；
 *   ② requestRestart 是唯一重启入口，各写接口都走它。
 *
 * 用 Node 内置 test runner（node:test），不引入任何 npm 依赖。
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** 包内文件源码（守卫用；相对 src/host/ 解析） */
const readSource = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

/** 路由源码：扫整个目录而不是写死文件名——领域拆分与搬迁不该让守卫误报 */
const routeSource = readdirSync(fileURLToPath(new URL('./routes/', import.meta.url)))
  .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
  .map((name) => readSource('./routes/' + name))
  .join('\n');

describe('宿主「重载配置」—— 重启 Helper', () => {
  test('宿主：POST /reload 复用 syncDesktop()，且只重启、不写配置文件', () => {
    const block = /if \(rest === 'reload'\) \{([\s\S]*?)\n {2}\}/.exec(routeSource);
    assert.ok(block, '宿主必须有 /reload 路由');
    const body = block[1];
    assert.ok(/method !== 'POST'/.test(body), 'reload 只接受 POST（重载是动作，不是可缓存的资源）');
    assert.ok(/void requestRestart\(\)/.test(body), 'reload 必须复用 requestRestart()：与保存同一条重启路径');
    assert.ok(
      !/writeFile|saveUserConfig|syncUserConfigFromDefault/.test(body),
      'reload 只重启 Helper，绝不碰配置文件（写盘是 PUT /config 的职责）',
    );
  });

  test('宿主：requestRestart 是唯一的重启入口，四个写接口都走它', () => {
    // 按模块断言「这条路由里有调用」，而不是数全仓调用点：以后新增写接口不该让用例变红，
    // 而某个既有接口丢了重启必须红。调用点可能写作 `void requestRestart()` 或 `void deps.requestRestart()`。
    const call = /void (?:deps\.)?requestRestart\(\)/;
    for (const rel of [
      './routes/config/save.ts',
      './routes/config/display.ts',
      './routes/config/entry.ts',
      './routes/desktop.ts',
    ]) {
      assert.ok(call.test(readSource(rel)), rel + ' 必须经 requestRestart() 重启 Helper（自己停/起会与串行队列打架）');
    }
  });
});
