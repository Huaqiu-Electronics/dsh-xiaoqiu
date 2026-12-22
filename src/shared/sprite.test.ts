/**
 * 精灵图纯换算单元测试 —— 钉住「动画名落到哪一行」与「帧坐标怎么算」两套语义。
 * 行号映射是形象正确性的根：名字认错 = 宠物在工作时睡觉、被拖拽时待机，这类错误不会报错，只会看着怪。
 *
 * 跑法：node --experimental-strip-types --test src/shared/sprite.test.ts
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { resolveSpriteRow, spriteCellPosition, spriteDurationSec, spriteFrameAt, spriteScale } from './sprite.ts';
import type { Animations, SpriteSpec } from './types.ts';

/** 一张 12 列 15 行的图集，语义槽位与内置形象一致：0 待机 / 9 工作 / 10 等待 / 11 被摸 / 12 跳 / 13 拖拽 / 14 睡。 */
const spec: SpriteSpec = {
  image: 'xiaoqiu.png',
  columns: 12,
  rows: 15,
  frameWidth: 160,
  frameHeight: 160,
  fps: 12,
  frames: { idle: 0, look: 5, walk: 3, work: 9, wait: 10, pat: 11, jump: 12, drag: 13, sleep: 14 },
};

/** 与 spec 配套的动画池：每个池里放一个名字，用来验证池归属优先于待机回落。 */
const animations: Animations = {
  idle: ['待机呼吸'],
  turn: ['东张西望'],
  drag: ['被拖拽'],
  clicks: ['点击回应-开心'],
  impacts: ['撞击-眩晕'],
  moves: { default: {}, actions: [{ name: '螃蟹走路' }] },
  categories: [],
  events: {
    balance: ['余额-钱袋满溢'],
    whisper: ['碎碎念-发呆'],
    workStatus: ['工作-思考', '工作-处理', '工作-整理', '工作-等待', '工作-完成', '工作-出错'],
  },
  sleep: [{ start: ['睡觉-开始'], loop: ['睡觉-循环'], end: ['睡觉-起来'] }],
};

describe('resolveSpriteRow —— 动画名 → 行号', () => {
  test('精确映射优先于池归属', () => {
    const pinned: SpriteSpec = { ...spec, animations: { '点击回应-开心': 1 } };
    assert.equal(resolveSpriteRow(pinned, animations, '点击回应-开心'), 1);
  });

  test('按池落槽位：点击 / 拖拽 / 撞击 / 转向 / 走位 / 睡觉', () => {
    assert.equal(resolveSpriteRow(spec, animations, '点击回应-开心'), 11);
    assert.equal(resolveSpriteRow(spec, animations, '被拖拽'), 13);
    assert.equal(resolveSpriteRow(spec, animations, '撞击-眩晕'), 12);
    assert.equal(resolveSpriteRow(spec, animations, '东张西望'), 5);
    assert.equal(resolveSpriteRow(spec, animations, '螃蟹走路'), 3);
    assert.equal(resolveSpriteRow(spec, animations, '睡觉-循环'), 14);
  });

  test('工作状态档位：等待确认单独一行，其余档共用工作行', () => {
    assert.equal(resolveSpriteRow(spec, animations, '工作-思考'), 9);
    assert.equal(resolveSpriteRow(spec, animations, '工作-处理'), 9);
    assert.equal(resolveSpriteRow(spec, animations, '工作-等待'), 10);
    assert.equal(resolveSpriteRow(spec, animations, '工作-出错'), 9);
  });

  test('没有专属行的事件与分类动作回落待机行', () => {
    assert.equal(resolveSpriteRow(spec, animations, '余额-钱袋满溢'), 0);
    assert.equal(resolveSpriteRow(spec, animations, '碎碎念-发呆'), 0);
    assert.equal(resolveSpriteRow(spec, animations, '不存在的动画'), 0);
    // 点播地址同样不在任何池里
    assert.equal(resolveSpriteRow(spec, animations, 'https://example.com/a.webm'), 0);
  });

  test('语义槽位缺失时回落待机行', () => {
    const sparse: SpriteSpec = { ...spec, frames: { idle: 2 } };
    assert.equal(resolveSpriteRow(sparse, animations, '点击回应-开心'), 2);
    assert.equal(resolveSpriteRow(sparse, animations, '睡觉-开始'), 2);
  });

  test('行号越界夹回图集范围', () => {
    assert.equal(resolveSpriteRow(spec, animations, '待机呼吸'), 0);
    const pinned: SpriteSpec = { ...spec, animations: { a: 99, b: -3 } };
    assert.equal(resolveSpriteRow(pinned, animations, 'a'), 14);
    assert.equal(resolveSpriteRow(pinned, animations, 'b'), 0);
  });
});

describe('spriteCellPosition —— 帧坐标', () => {
  test('首帧贴左上、末帧贴右下：百分比按 (n-1) 等分', () => {
    assert.equal(spriteCellPosition(spec, 0, 0), '0% 0%');
    assert.equal(spriteCellPosition(spec, 14, 11), '100% 100%');
    // 12 列 → 每格 100/11 %；15 行 → 每格 100/14 %
    assert.equal(spriteCellPosition(spec, 1, 1), '9.0909% 7.1429%');
  });

  test('列/行越界夹回范围，单行单列的图集恒为 0%', () => {
    assert.equal(spriteCellPosition(spec, 99, 99), '100% 100%');
    const single: SpriteSpec = { ...spec, columns: 1, rows: 1 };
    assert.equal(spriteCellPosition(single, 5, 5), '0% 0%');
  });
});

describe('spriteScale —— 视觉缩放', () => {
  test('缺省不校正；写了就用配置值', () => {
    assert.equal(spriteScale(spec), 1);
    assert.equal(spriteScale({ ...spec, scale: 0.9 }), 0.9);
  });

  test('非法值（0 / 负数 / 非数字）按 1 兜底：不能把形象缩没', () => {
    assert.equal(spriteScale({ ...spec, scale: 0 }), 1);
    assert.equal(spriteScale({ ...spec, scale: -2 }), 1);
    assert.equal(spriteScale({ ...spec, scale: Number.NaN }), 1);
  });
});

describe('spriteDurationSec / spriteFrameAt —— 播放时钟', () => {
  test('时长 = 帧数 / 帧率', () => {
    assert.equal(spriteDurationSec(spec), 1);
    assert.equal(spriteDurationSec({ ...spec, columns: 12, fps: 8 }), 1.5);
  });

  test('帧率非法时按 1 兜底，不出现除零', () => {
    assert.equal(spriteDurationSec({ ...spec, fps: 0 }), 12);
    assert.equal(spriteFrameAt({ ...spec, fps: 0 }, 2.5), 2);
  });

  test('已播时长换算成帧号并夹在最后一帧', () => {
    assert.equal(spriteFrameAt(spec, 0), 0);
    assert.equal(spriteFrameAt(spec, 0.5), 6);
    assert.equal(spriteFrameAt(spec, 99), 11);
    assert.equal(spriteFrameAt(spec, -1), 0);
  });
});
