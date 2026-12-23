/**
 * 抛体单步的边界撞击上报与四向接触：钉住「撞哪条边」「撞前速度」以及墙 / 顶也带摩擦。
 *
 * hit 只服务触觉与强度换算；contacts 与 atRest 决定何时停帧。
 * 新用例统一关掉重力或取整数值，避免浮点噪声干扰断言。
 *
 * 跑法：node --experimental-strip-types --test src/shared/physics/throw.test.ts
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { throwBounds, throwFrame, throwFrameRegion, throwSpace, throwStep, throwStepRegion } from './throw.ts';
import { DEFAULT_PHYSICS } from './constants.ts';
import type { PhysicsParams } from '../types.ts';

/** 800×600 视口、100px 宽的宠物：maxX = 700，maxY = 600 - 56.25。 */
const BOUNDS = throwBounds({ W: 800, H: 600, size: 100, sideAllow: 0 });

/** 无重力：只验接触求解本身，不让重力增量混进期望值。 */
const NO_GRAVITY = { gx: 0, gy: 0 };

/** 浮点近似断言：逐位相等会把 0.78 的二进制误差变成假红。 */
const near = (actual: number, expected: number, message: string): void => {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${message}（期望 ${expected}，实际 ${actual}）`);
};

describe('throwStep —— hit 上报', () => {
  test('没撞边：hit 为 null', () => {
    const res = throwStep({ x: 300, y: 300, vx: 0, vy: 0 }, 1 / 60, BOUNDS, DEFAULT_PHYSICS);
    assert.equal(res.hit, null);
  });

  test('撞左墙：edge=left，speed = 撞击前的水平速度', () => {
    const res = throwStep({ x: 1, y: 100, vx: -500, vy: 0 }, 0.01, BOUNDS, DEFAULT_PHYSICS);
    assert.deepEqual(res.hit, { edge: 'left', speed: 500 });
  });

  test('撞右墙：edge=right', () => {
    const res = throwStep({ x: 699, y: 100, vx: 500, vy: 0 }, 0.01, BOUNDS, DEFAULT_PHYSICS);
    assert.deepEqual(res.hit, { edge: 'right', speed: 500 });
  });

  test('落地：edge=floor，speed 是撞地前的竖直速度', () => {
    // 当前 DEFAULT_PHYSICS 无重力，撞地速度 = 给定初速。
    const res = throwStep({ x: 100, y: 540, vx: 0, vy: 600 }, 0.02, BOUNDS, DEFAULT_PHYSICS);
    assert.equal(res.hit?.edge, 'floor');
    assert.equal(res.hit?.speed, 600, `无重力下撞地速度应等于初速，实际 ${res.hit?.speed}`);
  });

  test('撞顶：ceilingBounce 开启时上报 ceiling（无重力下速度不变）', () => {
    const ceilingBounce: PhysicsParams = { ...DEFAULT_PHYSICS, ceilingBounce: true };
    const res = throwStep({ x: 100, y: 1, vx: 0, vy: -500 }, 0.01, BOUNDS, ceilingBounce);
    // 无重力：vy 不变，撞顶速度 = |-500| = 500
    assert.deepEqual(res.hit, { edge: 'ceiling', speed: 500 });
  });

  test('撞顶：ceilingBounce 关闭时无边界，不上报', () => {
    const physics = { ...DEFAULT_PHYSICS, ceilingBounce: false };
    const res = throwStep({ x: 100, y: 1, vx: 0, vy: -500 }, 0.01, BOUNDS, physics);
    assert.equal(res.hit, null);
  });

  test('角落同时撞两条边：取速度更大的那条', () => {
    const res = throwStep({ x: 1, y: 540, vx: -5000, vy: 600 }, 0.01, BOUNDS, DEFAULT_PHYSICS);
    assert.equal(res.hit?.edge, 'left');
    assert.equal(res.hit?.speed, 5000);
  });
});

describe('throwStep —— 四向摩擦与贴面静止', () => {
  test('撞左墙：restitution=0 法向归零，切向速度不变', () => {
    // 当前 DEFAULT_PHYSICS: restitution=0, groundFriction=0
    const res = throwStep({ x: 1, y: 100, vx: -500, vy: 300 }, 0.01, BOUNDS, DEFAULT_PHYSICS, NO_GRAVITY);
    near(res.vx, 0, 'restitution=0 时水平速度应归零');
    near(res.vy, 300, 'groundFriction=0 时竖直速度不变');
  });

  test('撞天花板：restitution=0 法向归零，切向速度不变', () => {
    const ceilingBounce: PhysicsParams = { ...DEFAULT_PHYSICS, ceilingBounce: true };
    const res = throwStep({ x: 100, y: 1, vx: 300, vy: -500 }, 0.01, BOUNDS, ceilingBounce, NO_GRAVITY);
    near(res.vx, 300, 'groundFriction=0 时水平速度不变');
    near(res.vy, 0, 'restitution=0 时竖直速度应归零');
  });

  test('重力朝上贴天花板：法向归零后 atRest 成立', () => {
    const ceilingBounce: PhysicsParams = { ...DEFAULT_PHYSICS, ceilingBounce: true };
    const res = throwStep({ x: 100, y: 0, vx: 0, vy: 0 }, 1 / 60, BOUNDS, ceilingBounce, { gx: 0, gy: -1400 });
    assert.deepEqual(res.contacts, ['ceiling']);
    assert.equal(res.atRest, true);
  });

  test('贴墙但沿墙仍有速度：atRest 不成立', () => {
    const res = throwStep({ x: 0, y: 100, vx: -500, vy: 300 }, 0.01, BOUNDS, DEFAULT_PHYSICS, NO_GRAVITY);
    assert.deepEqual(res.contacts, ['left']);
    assert.equal(res.atRest, false);
  });

  test('角落同时接触两面：contacts 保留全部接触边', () => {
    const res = throwStep({ x: 1, y: 540, vx: -5000, vy: 600 }, 0.01, BOUNDS, DEFAULT_PHYSICS, NO_GRAVITY);
    assert.deepEqual(res.contacts, ['left', 'floor']);
  });

  test('贴地低速：atRest 与改动前的落地静止一致', () => {
    const res = throwStep({ x: 300, y: 543.75, vx: 10, vy: 0 }, 1 / 60, BOUNDS, DEFAULT_PHYSICS);
    assert.deepEqual(res.contacts, ['floor']);
    assert.equal(res.atRest, true);
  });
});

describe('throwFrame / throwFrameRegion —— 多子步归约', () => {
  const AREA = { x: 0, y: 0, width: 800, height: 600 };
  const SPACE = throwSpace({ areas: [AREA], size: 100, sideAllow: 0 });

  test('单子步（位移 ≤ SUBSTEP_PX）与原 throwStep / throwStepRegion 逐位等价', () => {
    const state = { x: 200, y: 300, vx: 300, vy: -200 };
    assert.deepEqual(
      throwFrame(state, 1 / 60, BOUNDS, DEFAULT_PHYSICS),
      throwStep(state, 1 / 60, BOUNDS, DEFAULT_PHYSICS),
    );
    assert.deepEqual(
      throwFrameRegion(state, 1 / 60, SPACE, DEFAULT_PHYSICS),
      throwStepRegion(state, 1 / 60, SPACE, DEFAULT_PHYSICS),
    );
  });

  test('前序子步撞墙且末子步已停下：保留 bounced、hit 与 contacts', () => {
    const res = throwFrame({ x: 2, y: 200, vx: -2400, vy: 0 }, 1 / 60, BOUNDS, DEFAULT_PHYSICS, NO_GRAVITY);
    // restitution=0：撞墙后停下，x 停在 minX。
    assert.equal(res.x, BOUNDS.minX, '撞墙后应停在 minX');
    assert.equal(res.bounced, true);
    assert.deepEqual(res.hit, { edge: 'left', speed: 2400 });
    assert.deepEqual(res.contacts, ['left']);
    assert.equal(res.atRest, true);
  });

  test('多子步先后撞墙与撞地：hit 取最重一次，contacts 去重合并', () => {
    const res = throwFrame(
      { x: 2, y: BOUNDS.maxY - 6, vx: -1800, vy: 3000 },
      1 / 60,
      BOUNDS,
      DEFAULT_PHYSICS,
      NO_GRAVITY,
    );
    // restitution=0：撞墙撞地都停下，hit 取较重的 floor（3000 > 1800）。
    assert.equal(res.bounced, true);
    assert.equal(res.hit?.edge, 'floor');
    assert.ok((res.hit?.speed ?? 0) >= 1800);
    assert.deepEqual(res.contacts, ['left', 'floor']);

    // 连续子步重复贴地滑行时 contacts 不重复入表
    const slide = throwFrame({ x: 100, y: BOUNDS.maxY, vx: 1800, vy: 0 }, 1 / 60, BOUNDS, DEFAULT_PHYSICS);
    assert.deepEqual(slide.contacts, ['floor']);
  });

  test('throwFrameRegion：前序子步触外屏底边保留碰撞与 floor，跨上下屏缝不记 floor', () => {
    const hitFloor = throwFrameRegion({ x: 200, y: BOUNDS.maxY - 2, vx: 0, vy: 2400 }, 1 / 60, SPACE, DEFAULT_PHYSICS);
    // restitution=0：撞地停下，y 停在 maxY。
    assert.equal(hitFloor.y, BOUNDS.maxY, '撞地后应停在 maxY');
    assert.equal(hitFloor.bounced, true);
    assert.equal(hitFloor.hit?.edge, 'floor');
    assert.ok((hitFloor.hit?.speed ?? 0) >= 2400);
    assert.deepEqual(hitFloor.contacts, ['floor']);

    const stacked = throwSpace({
      areas: [AREA, { x: 0, y: 600, width: 800, height: 600 }],
      size: 100,
      sideAllow: 0,
    });
    const crossSeam = throwFrameRegion(
      { x: 200, y: BOUNDS.maxY - 2, vx: 0, vy: 2400 },
      1 / 60,
      stacked,
      DEFAULT_PHYSICS,
    );
    assert.equal(crossSeam.bounced, false);
    assert.equal(crossSeam.hit, null);
    assert.deepEqual(crossSeam.contacts, []);
  });
});
