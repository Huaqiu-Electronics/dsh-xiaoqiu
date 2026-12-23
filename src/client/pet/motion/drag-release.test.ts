/**
 * 松手结算（src/client/pet/motion/drag-release.ts）的契约测试：
 * 当前策略不支持甩抛/弹弓，松手一律原地放下。
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_PHYSICS } from '../../../shared/physics/constants.ts';
import { decideRelease, type ReleaseInput } from './drag-release.ts';

/** 基准输入：盒 200×112.5，按在中心，没拉也没动。 */
function input(overrides: Partial<ReleaseInput> = {}): ReleaseInput {
  return {
    box: { x: 400, y: 300 },
    anchor: { x: 500, y: 356.25 },
    half: { w: 100, h: 56.25 },
    size: 200,
    sling: false,
    trail: [],
    now: 1000,
    physics: DEFAULT_PHYSICS,
    ...overrides,
  };
}

describe('decideRelease —— 一律原地放下', () => {
  test('没有轨迹也不弹弓：原地放下', () => {
    assert.deepEqual(decideRelease(input()), { kind: 'place' });
  });

  test('轨迹再快：不甩抛，原地放下', () => {
    const trail = [
      { t: 950, x: 500, y: 356 },
      { t: 970, x: 600, y: 356 },
      { t: 990, x: 700, y: 356 },
    ];
    assert.deepEqual(decideRelease(input({ trail })), { kind: 'place' });
  });

  test('弹弓按住再松手：也不弹弓，原地放下', () => {
    assert.deepEqual(decideRelease(input({ sling: true, box: { x: 300, y: 250 } })), { kind: 'place' });
  });
});
