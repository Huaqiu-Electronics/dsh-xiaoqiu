/**
 * 桌面 Helper 唤窗口的回归测试：点工作气泡 / Ctrl+点击必须请宿主 POST /reveal，
 * 不能拿成品配置里的默认 revealScheme（"dsh"）自己拼协议——在 Huaqiu 宿主上那会打开标准 DSH。
 *
 * 只测不依赖 Electron 的行为：events.js 在 vm 里按浏览器脚本方式执行，断言发起的请求。
 * 跑法：node --test scripts/tests/helper-reveal.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const helperDir = new URL('../../runtime/electron-helper/', import.meta.url);
const read = (rel) => readFileSync(fileURLToPath(new URL(rel, helperDir)), 'utf8');

/** 在最小浏览器环境里加载 events.js；返回测试需要的钩子与调用记录。 */
function loadEvents({ openTarget = 'desktop' } = {}) {
  const calls = { postAction: [], revealHost: [] };
  function PetSprite() {}
  const S = {
    postAction: (url, body) => {
      calls.postAction.push([url, body]);
      return Promise.resolve(true);
    },
    chooseOpenAction: (target) => (target === 'desktop' ? 'reveal' : 'site'),
    revealHost: (routePath) => {
      calls.revealHost.push(routePath);
      return Promise.resolve(true);
    },
  };
  const context = {
    PetSprite,
    S,
    OPEN_TARGET: openTarget,
    BASE: 'http://127.0.0.1:56352/dsh-pet-7340',
    FOCUS_SESSION_URL: 'http://127.0.0.1:56352/dsh-pet-7340/focus-session',
    config: { revealScheme: 'dsh' }, // 成品配置默认值：旧实现会直接拿它拼 dsh://open
    console,
    setTimeout,
    clearTimeout,
    window: { clearTimeout, setTimeout },
  };
  vm.runInNewContext(read('events.js'), context, { filename: 'events.js' });
  return { PetSprite, calls };
}

test('点击工作气泡：写会话意图并请宿主 /reveal，不自己拼协议', async () => {
  const { PetSprite, calls } = loadEvents();
  const sprite = Object.create(PetSprite.prototype);
  sprite.pet = { id: 'main' };
  sprite.workSessionId = 'session-123';
  sprite.openWorkSession();
  assert.equal(calls.postAction.length, 1);
  assert.equal(calls.postAction[0][0], 'http://127.0.0.1:56352/dsh-pet-7340/focus-session');
  assert.equal(calls.postAction[0][1].sessionId, 'session-123');
  assert.deepEqual([...calls.revealHost], ['http://127.0.0.1:56352/dsh-pet-7340']);
});

test('web 形态的工作气泡：不请求 /reveal（只打开站点，没有桌面宿主窗口可叫）', () => {
  const { PetSprite, calls } = loadEvents({ openTarget: 'web' });
  const sprite = Object.create(PetSprite.prototype);
  sprite.pet = { id: 'main' };
  sprite.workSessionId = 'session-123';
  sprite.openWorkSession();
  assert.deepEqual(calls.revealHost, []);
});

test('helper 渲染端不再通过 IPC 打开配置里的协议', () => {
  for (const rel of ['events.js', 'sprite/input.js', 'renderer.js', 'preload.js']) {
    const source = read(rel);
    assert.doesNotMatch(source, /\bfocusDshHost\b|pet:focus-host/, `${rel} 不应再使用旧的协议唤起 IPC`);
    assert.doesNotMatch(source, /config\.revealScheme|main\.revealScheme/, `${rel} 不应再读取/转发 revealScheme`);
  }
  const input = read('sprite/input.js');
  assert.match(input, /chooseOpenAction\(OPEN_TARGET\) === 'reveal'[\s\S]{0,120}S\.revealHost\(BASE\)/);
});

test('helper 主进程不再自己用 shell.openExternal 打开 <scheme>://open', () => {
  const source = read('main/ipc.js');
  assert.doesNotMatch(source, /focusDesktopApp|focus-host/);
  assert.doesNotMatch(source, /openExternal\([^)]*\/\/open/);
});