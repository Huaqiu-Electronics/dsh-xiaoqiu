/**
 * readDefaultConfig 单元测试 —— 钉住「默认值只有一个来源」：只读包内默认文件，
 * 不叠加用户层、不受用户改动影响；默认文件缺失或解析失败必须抛错而不是返回半成品。
 *
 * 跑法：node --experimental-strip-types --test src/host/config/read.test.ts
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { ConfigPaths } from './constants.ts';
import { readAllConfig, readDefaultConfig } from './read.ts';

/** 最小内置默认：physics 用来对比「默认 vs 用户层」，其余字段只满足成品读取的最低形状。 */
const BASE = {
  pets: [
    {
      id: 'main',
      name: '主宠',
      size: 462,
      balanceEnabled: false,
      whisperEnabled: false,
      workStatusEnabled: false,
      fixedEnabled: false,
      display: 'both',
      position: { corner: 'bottom-right', marginX: 40, marginY: 40 },
    },
  ],
  physics: {
    gravity: 1400,
    restitution: 0.78,
    groundFriction: 2.5,
    ceilingBounce: true,
    throwPower: 1,
    petCollision: false,
  },
};

/** 在临时目录里造一套配置路径；回调结束后无论成败都删掉。 */
function withPaths(seed: (paths: ConfigPaths) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-pet-read-default-'));
  const paths: ConfigPaths = {
    defaultFile: join(dir, 'default.jsonc'),
    userFile: join(dir, 'main-config.jsonc'),
    petDir: join(dir, 'pet'), // 不存在 = 无文件宠物
  };
  try {
    seed(paths);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('sprite 段合并（静态形象）', () => {
  /** 合法图集：行列与单帧尺寸都为正，待机槽位必填。 */
  const SPRITE = {
    image: 'xiaoqiu.png',
    columns: 12,
    rows: 15,
    frameWidth: 160,
    frameHeight: 160,
    fps: 12,
    frames: { idle: 0, work: 9 },
  };

  test('内置默认写了 sprite、用户层没写 → 成品仍带 sprite（条目级字段继承默认）', () => {
    withPaths((paths) => {
      writeFileSync(paths.defaultFile, JSON.stringify({ ...BASE, sprite: SPRITE }));
      // 设置页保存的用户层只有 pets：sprite 属于条目级，不该被这次保存抹掉
      writeFileSync(paths.userFile, JSON.stringify({ pets: BASE.pets }));
      const merged = readAllConfig(paths);
      assert.deepEqual(merged.main.sprite, SPRITE);
    });
  });

  test('用户层写了合法 sprite → 整段替换默认', () => {
    withPaths((paths) => {
      const own = { ...SPRITE, image: 'other.png', columns: 8 };
      writeFileSync(paths.defaultFile, JSON.stringify({ ...BASE, sprite: SPRITE }));
      writeFileSync(paths.userFile, JSON.stringify({ sprite: own }));
      assert.deepEqual(readAllConfig(paths).main.sprite, own);
    });
  });

  test('用户层写了非法 sprite → 整段回落内置默认（告警一次，不渲染半截图集）', () => {
    withPaths((paths) => {
      writeFileSync(paths.defaultFile, JSON.stringify({ ...BASE, sprite: SPRITE }));
      // 缺 frames.idle：其余槽位都能回落到它，缺它就无法确定待机行
      writeFileSync(paths.userFile, JSON.stringify({ sprite: { ...SPRITE, frames: { work: 9 } } }));
      assert.deepEqual(readAllConfig(paths).main.sprite, SPRITE);
    });
  });

  test('scale 非正数视为坏段 → 回落内置默认（不能把形象缩没）', () => {
    withPaths((paths) => {
      writeFileSync(paths.defaultFile, JSON.stringify({ ...BASE, sprite: SPRITE }));
      writeFileSync(paths.userFile, JSON.stringify({ sprite: { ...SPRITE, scale: 0 } }));
      assert.deepEqual(readAllConfig(paths).main.sprite, SPRITE);
    });
  });

  test('sprite 写在 pets[] 里不算数：实例级不认这个字段', () => {
    withPaths((paths) => {
      writeFileSync(paths.defaultFile, JSON.stringify(BASE));
      writeFileSync(paths.userFile, JSON.stringify({ pets: [{ ...BASE.pets[0], sprite: SPRITE }] }));
      const pets = readAllConfig(paths).main.pets as Record<string, unknown>[];
      assert.equal('sprite' in pets[0], false);
    });
  });
});

describe('readDefaultConfig', () => {
  test('返回包内默认：用户层改过的字段不影响它，成品配置才叠用户层', () => {
    withPaths((paths) => {
      writeFileSync(paths.defaultFile, JSON.stringify(BASE));
      writeFileSync(paths.userFile, JSON.stringify({ physics: { ...BASE.physics, gravity: 200 } }));
      const defaults = readDefaultConfig(paths);
      assert.equal((defaults.physics as { gravity: number }).gravity, 1400, '默认值不应被用户层覆盖');
      const merged = readAllConfig(paths);
      assert.equal((merged.main.physics as { gravity: number }).gravity, 200, '成品配置应叠加用户层');
    });
  });

  test('不叠用户层：用户层独有的顶层键不出现在默认结果里', () => {
    withPaths((paths) => {
      writeFileSync(paths.defaultFile, JSON.stringify(BASE));
      writeFileSync(paths.userFile, JSON.stringify({ eventsRefreshSec: { whisper: 600 } }));
      assert.equal('eventsRefreshSec' in readDefaultConfig(paths), false, '默认结果只来自包内文件');
    });
  });

  test('内置默认缺失 → 抛错，不返回半成品', () => {
    withPaths((paths) => {
      assert.throws(() => readDefaultConfig(paths), /内置默认配置缺失/);
    });
  });
});
