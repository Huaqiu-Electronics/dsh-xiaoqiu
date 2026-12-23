/**
 * 桌面端抛掷运动接线测试：用 createRequire 真实加载 runtime/electron-helper/sprite/motion.js，
 * 注入真实 shared 物理函数与假 rAF，钉住高速多子步撞边/砸地时的撞击动画与落地 Q 弹触发。
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as physics from '../shared/physics.ts';
import { pick } from '../shared/pickers.ts';
import type { Rect } from '../shared/types.ts';

const require = createRequire(import.meta.url);

/** 单块 1920×1040 工作区。 */
const AREA: Rect = { x: 0, y: 0, width: 1920, height: 1040 };

const globals = globalThis as unknown as Record<string, unknown>;
globals.PetSprite = function PetSprite() {};
globals.S = { ...physics, pick };
globals.VIEW = { x: 0, y: 0, w: 1920, h: 1080 };
globals.toScreen = (v: number): number => v;
globals.window = {
  matchMedia: () => ({ matches: false }),
  petBridge: {},
  __dshPetDebug: {},
};
require('../../runtime/electron-helper/sprite/motion.js');
// 倾斜是独立 mixin：motion.js 的抛掷循环会调 updateTilt，必须一起加载。
require('../../runtime/electron-helper/sprite/tilt.js');

const spriteProto = (globals.PetSprite as { prototype: Record<string, unknown> }).prototype;
const origStartSquash = spriteProto.startSquash as (el: { style: Record<string, string> }, depth?: number) => void;

/** 装假时钟与 rAF，驱动桌面端 startThrow 的帧循环。 */
function withFakeFrames() {
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevNow = performance.now;
  let now = 0;
  let seq = 0;
  let pending: Array<{ id: number; cb: () => void }> = [];
  (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = (cb: () => void) => {
    const id = ++seq;
    pending.push({ id, cb });
    return id;
  };
  (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame = (id: number) => {
    pending = pending.filter((entry) => entry.id !== id);
  };
  performance.now = () => now;
  return {
    tick(ms: number): void {
      now += ms;
      const due = pending;
      pending = [];
      for (const entry of due) entry.cb();
    },
    get queued(): number {
      return pending.length;
    },
    restore(): void {
      (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = prevRaf;
      (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame = prevCancel;
      performance.now = prevNow;
    },
  };
}

interface MotionSprite {
  pos: { x: number; y: number };
  customPos: { rx: number; ry: number } | null;
  videoA: { style: Record<string, string> };
  startThrow(px: number, py: number, vx: number, vy: number): void;
}

/** 构造挂有真实 motion.js 原型方法的最小精灵替身。 */
function makeMotionSprite(areas: Rect[] = [AREA]) {
  const size = 440;
  const sideAllow = 137.5;
  const space = physics.throwSpace({ areas, panels: areas, size, sideAllow });
  const played: string[] = [];
  const squashes: number[] = [];
  const sprite = Object.assign(Object.create(spriteProto), {
    size,
    height: (size * 9) / 16,
    halfW: size / 2,
    halfH: (size * 9) / 32,
    bottomPad: 20.625,
    sideAllow,
    pos: { x: 600, y: 300 },
    customPos: null,
    confineToScreen: false,
    physics: { ...physics.DEFAULT_PHYSICS, petCollision: false },
    others: {},
    animations: { impacts: ['碰撞回应-眩晕扶额'] },
    sleeping: false,
    anim: '待机呼吸休闲',
    facing: 'left',
    front: 0,
    videoA: { style: { transformOrigin: '', transform: '' } },
    videoB: { style: { transformOrigin: '', transform: '' } },
    dragFollowToken: 0,
    dragFollow: null,
    moveToken: 0,
    moveRef: null,
    pendingMove: null,
    posFollowToken: 0,
    posFollow: null,
    throwToken: 0,
    throwRef: null,
    throwState: null,
    squashToken: 0,
    squashRef: null,
    tiltDeg: 0,
    tiltRef: null,
    tiltToken: 0,
    tiltLast: 0,
    throwSpaceOf: () => space,
    sendBounds(this: { pos: { x: number; y: number } }, x: number, y: number) {
      this.pos = { x: Math.round(x), y: Math.round(y) };
    },
    playOnce(this: { anim: string }, name: string) {
      played.push(name);
      this.anim = name;
    },
    startSquash(this: unknown, el: { style: Record<string, string> }, depth = physics.SQ_SQUASH) {
      squashes.push(depth);
      origStartSquash.call(this, el, depth);
    },
  }) as MotionSprite;
  return { sprite, space, played, squashes };
}

