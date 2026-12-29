/**
 * 拖拽落点本地持久化的契约：读 / 写 / 单点清除 / 全量清除 + 重置通知。
 * 用假 localStorage 跑在 Node 里，不引 jsdom。
 * @module dsh-pet/src/client/pet/position-store
 */
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { clearCustomPos, onPositionReset, readCustomPos, writeCustomPos } from './position-store.ts';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
});

afterEach(() => {
  store.clear();
  clearCustomPos();
});

describe('position-store —— 拖拽落点持久化', () => {
  test('没有记录时返回 null；写入后重新读仍是同一归一化中心', () => {
    assert.equal(readCustomPos('main'), null);
    writeCustomPos('main', { rx: 0.2, ry: 0.8 });
    assert.deepEqual(readCustomPos('main'), { rx: 0.2, ry: 0.8 });
    assert.equal(readCustomPos('other'), null);
  });

  test('多只宠物各存各的，单点清除不影响其它', () => {
    writeCustomPos('main', { rx: 0.1, ry: 0.9 });
    writeCustomPos('cat', { rx: 0.7, ry: 0.3 });
    clearCustomPos('main');
    assert.equal(readCustomPos('main'), null);
    assert.deepEqual(readCustomPos('cat'), { rx: 0.7, ry: 0.3 });
  });

  test('全量清除会移除存储键并通知订阅者', () => {
    let hits = 0;
    const stop = onPositionReset(() => { hits += 1; });
    writeCustomPos('main', { rx: 0.4, ry: 0.6 });
    clearCustomPos();
    assert.equal(readCustomPos('main'), null);
    assert.equal(store.size, 0);
    assert.equal(hits, 1);
    stop();
    clearCustomPos();
    assert.equal(hits, 1, '取消订阅后不再回调');
  });

  test('存储内容损坏时静默回落 null，不抛异常', () => {
    store.set('dsh-pet:custom-pos:v1', '{not json');
    assert.equal(readCustomPos('main'), null);
    store.set('dsh-pet:custom-pos:v1', JSON.stringify({ main: { rx: 'x', ry: 0.5 } }));
    assert.equal(readCustomPos('main'), null);
  });
});
