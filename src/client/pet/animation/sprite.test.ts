/**
 * 精灵图动画链的契约测试 —— 钉住「换段落行、按 rAF 推进、once 收尾、循环不结束、
 * 冻结停帧并回执、同一段不重复计时」这几条静态渲染的行为。
 * 用假 rAF 与假时钟驱动，断言写入的 background-position；不碰真实 DOM。
 *
 * 跑法：node --experimental-strip-types --test src/client/pet/animation/sprite.test.ts
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { createSpriteAnimation } from './sprite.ts';
import type { SpriteAnimationDeps } from './sprite.ts';
import type { Animations, SpriteSpec } from '../../../shared/types.ts';

/** 4 列 6 行、4fps → 一段动画 1 秒；行号与内置形象的语义槽位同构。 */
const spec: SpriteSpec = {
  image: 'atlas.png',
  columns: 4,
  rows: 6,
  frameWidth: 160,
  frameHeight: 160,
  fps: 4,
  frames: { idle: 0, work: 1, pat: 2, drag: 3, sleep: 4, wait: 5 },
};

const animations = {
  idle: ['待机'],
  turn: ['张望'],
  drag: ['被拖拽'],
  clicks: ['点击'],
  impacts: ['撞击'],
  moves: { default: {}, actions: [{ name: '走路' }] },
  categories: [],
  events: { balance: ['余额'], whisper: ['碎碎念'], workStatus: ['思考', '处理', '整理', '等待', '完成', '出错'] },
  sleep: [{ start: ['入睡'], loop: ['睡循环'], end: ['起来'] }],
} as unknown as Animations;

/** 假图集容器：只留被写的两个 style 字段。 */
function fakeElement(): HTMLElement {
  return { style: { backgroundPosition: '', transform: '' } } as unknown as HTMLElement;
}

/** 假 rAF + 假 performance.now：tick(ms) 同时推进时钟并执行当帧回调。 */
function withFakeClock() {
  const previousRaf = globalThis.requestAnimationFrame;
  const previousCancel = globalThis.cancelAnimationFrame;
  const previousPerformance = globalThis.performance;
  let now = 0;
  let pending: Array<{ id: number; cb: (t: number) => void }> = [];
  let seq = 0;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true });
  (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = (cb: (t: number) => void) => {
    const id = ++seq;
    pending.push({ id, cb });
    return id;
  };
  (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame = (id: number) => {
    pending = pending.filter((entry) => entry.id !== id);
  };
  return {
    tick(at: number): void {
      now = at;
      const due = pending;
      pending = [];
      for (const entry of due) entry.cb(at);
    },
    get queued(): number {
      return pending.length;
    },
    restore(): void {
      (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = previousRaf;
      (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame = previousCancel;
      Object.defineProperty(globalThis, 'performance', { value: previousPerformance, configurable: true });
    },
  };
}

/** 装配一条精灵图链：记录回执、播完判定与就位回调。 */
function harness(overrides: Partial<SpriteAnimationDeps> = {}) {
  const el = fakeElement();
  const reports: Array<{ id: string; status: string; reason?: string }> = [];
  const ended: string[] = [];
  let currentAnim = '待机';
  const deps: SpriteAnimationDeps = {
    el: () => el,
    cfg: () => ({ id: 'pet-1', animations, sprite: spec }),
    currentAnim: () => currentAnim,
    workStatus: () => null,
    facing: () => 'left',
    report: (id, status, reason) => reports.push({ id, status, reason }),
    clearCuePlayback: () => {},
    onFrontReady: () => {},
    onEnded: (cue) => ended.push(cue.kind),
    isDragging: () => false,
    initiallyFrozen: false,
    ...overrides,
  };
  return {
    anim: createSpriteAnimation(deps),
    el,
    reports,
    ended,
    setCurrentAnim: (name: string) => {
      currentAnim = name;
    },
  };
}

describe('createSpriteAnimation —— 换段落行', () => {
  test('点击回应落到「被摸」行，写在 background-position 上', () => {
    const frames = withFakeClock();
    try {
      const h = harness();
      h.anim.switchTo('点击', true, null);
      assert.equal(h.el.style.backgroundPosition, '0% 40%', '第 2 行 = 2/(6-1)');
      h.anim.dispose();
    } finally {
      frames.restore();
    }
  });

  test('朝右时元素镜像，朝左时不带 transform', () => {
    const frames = withFakeClock();
    try {
      const h = harness({ facing: () => 'right' });
      h.anim.switchTo('待机', true, null);
      assert.equal(h.el.style.transform, 'scaleX(-1)');
      h.anim.dispose();
    } finally {
      frames.restore();
    }
  });

  test('未配置行号的动画回落待机行', () => {
    const frames = withFakeClock();
    try {
      const h = harness();
      h.anim.switchTo('余额', true, null);
      assert.equal(h.el.style.backgroundPosition, '0% 0%');
      h.anim.dispose();
    } finally {
      frames.restore();
    }
  });
});

describe('createSpriteAnimation —— 帧推进与收尾', () => {
  test('按帧率推进：4fps 下 250ms 走到第 2 帧（列 1）', () => {
    const frames = withFakeClock();
    try {
      const h = harness();
      h.anim.switchTo('待机', false, null);
      frames.tick(250);
      assert.equal(h.el.style.backgroundPosition, '33.3333% 0%');
      h.anim.dispose();
    } finally {
      frames.restore();
    }
  });

  test('循环段走过一整轮后回到第一帧，且不触发播完', () => {
    const frames = withFakeClock();
    try {
      const h = harness();
      h.anim.switchTo('待机', false, null);
      frames.tick(1250);
      assert.equal(h.el.style.backgroundPosition, '33.3333% 0%', '1250ms % 1000ms = 250ms');
      assert.deepEqual(h.ended, []);
      h.anim.dispose();
    } finally {
      frames.restore();
    }
  });

  test('只播一次：到时长停在最后一帧并给出播完判定，之后不再排帧', () => {
    const frames = withFakeClock();
    try {
      const h = harness();
      h.anim.switchTo('点击', true, null);
      frames.tick(1000);
      assert.equal(h.el.style.backgroundPosition, '100% 40%', '第 4 列（最后一帧）× 被摸行');
      assert.deepEqual(h.ended, ['interaction-done']);
      assert.equal(frames.queued, 0);
      h.anim.dispose();
    } finally {
      frames.restore();
    }
  });

  test('循环段被要求停循环：走完当前这一轮才收尾', () => {
    const frames = withFakeClock();
    try {
      const h = harness();
      h.anim.switchTo('待机', false, null);
      frames.tick(250);
      h.anim.stopLoopingFront();
      // 当前这一轮在 1000ms 结束：500ms 时还在轮内继续推进。
      frames.tick(500);
      assert.deepEqual(h.ended, []);
      frames.tick(1000);
      assert.deepEqual(h.ended, ['random']);
      h.anim.dispose();
    } finally {
      frames.restore();
    }
  });
});

describe('createSpriteAnimation —— 防重、冻结与进度', () => {
  test('同一段同一播放方式不重新计时，但点播照旧回执 playing', () => {
    const frames = withFakeClock();
    try {
      const h = harness();
      h.anim.switchTo('待机', true, null);
      frames.tick(250);
      h.anim.switchTo('待机', true, 'play-1');
      assert.deepEqual(h.reports, [{ id: 'play-1', status: 'playing', reason: undefined }]);
      assert.equal(h.el.style.backgroundPosition, '33.3333% 0%', '位置不该被重置回第一帧');
      h.anim.dispose();
    } finally {
      frames.restore();
    }
  });

  test('冻结停帧并取消正在播的点播，解冻后接着跑', () => {
    const frames = withFakeClock();
    try {
      const h = harness();
      h.anim.switchTo('待机', false, 'play-2');
      frames.tick(250);
      assert.deepEqual(h.anim.setFrozen(true), { kind: 'frozen' });
      assert.deepEqual(h.reports[h.reports.length - 1], { id: 'play-2', status: 'cancelled', reason: 'frozen' });
      const frozenAt = h.el.style.backgroundPosition;
      frames.tick(750);
      assert.equal(h.el.style.backgroundPosition, frozenAt, '冻结期间不推进');
      assert.deepEqual(h.anim.setFrozen(false), { kind: 'resumed' });
      assert.equal(frames.queued, 1, '解冻后重新排帧');
      h.anim.dispose();
    } finally {
      frames.restore();
    }
  });

  test('进度快照：时长 = 帧数 / 帧率，当前位置随帧推进', () => {
    const frames = withFakeClock();
    try {
      const h = harness();
      h.anim.switchTo('待机', false, 'play-3');
      frames.tick(500);
      const progress = h.anim.progress();
      assert.equal(progress.duration, 1);
      assert.equal(progress.currentTime, 0.5);
      assert.equal(progress.playbackId, 'play-3');
      assert.equal(progress.paused, false);
      assert.equal(progress.buffering, false);
      h.anim.dispose();
    } finally {
      frames.restore();
    }
  });
});
