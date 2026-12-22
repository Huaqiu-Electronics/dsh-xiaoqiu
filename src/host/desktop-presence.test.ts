/**
 * 桌面显示面在线状态（src/host/desktop-presence.ts）的单测。
 *
 * 契约：只有状态真的变化才回调一次——这个回调会写 S 的 sections.desktop，
 * 每写一次就推进 counter 并唤醒所有挂起的长轮询；重复上报同一个值不该造成无谓广播。
 * 网页端靠这条叶子让位渲染，所以它必须「宁可早报在线、不早报离线」：
 * 这里只钉住存储本身的语义，谁在什么时机调用由 helper 生命周期负责。
 *
 * 用 Node 内置 test runner，不引入任何 npm 依赖。
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { DesktopPresenceStore } from './desktop-presence.ts';

describe('DesktopPresenceStore —— 只报变化', () => {
  test('初始离线：构造时不回调（节点刚起来，桌面端还没拉起来）', () => {
    const seen: boolean[] = [];
    const store = new DesktopPresenceStore((p) => seen.push(p.online));
    assert.equal(store.online(), false);
    assert.deepEqual(seen, []);
  });

  test('离线 → 在线 → 离线：每次真实变化各回调一次', () => {
    const seen: boolean[] = [];
    const store = new DesktopPresenceStore((p) => seen.push(p.online));
    store.set(true);
    assert.equal(store.online(), true);
    store.set(false);
    assert.equal(store.online(), false);
    assert.deepEqual(seen, [true, false]);
  });

  test('重复置同一个值不回调（避免每次崩溃重启都白推进一次 counter）', () => {
    const seen: boolean[] = [];
    const store = new DesktopPresenceStore((p) => seen.push(p.online));
    store.set(true);
    store.set(true);
    store.set(true);
    assert.deepEqual(seen, [true], '三次置在线只该广播一次');
  });
});
