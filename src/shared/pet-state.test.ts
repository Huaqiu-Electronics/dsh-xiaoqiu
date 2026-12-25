/**
 * 宠物顶层四态派生规则的单元测试：闲置/正常/提问/工作，优先级与档位映射。
 *
 * 跑法：node --experimental-strip-types --test src/shared/pet-state.test.ts
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { derivePetState, PET_STATES } from './pet-state.ts';

describe('derivePetState —— 四态派生', () => {
  test('四态词表固定为 idle / normal / asking / working', () => {
    assert.deepEqual([...PET_STATES], ['idle', 'normal', 'asking', 'working']);
  });

  test('睡觉优先于一切：即使有活跃工作状态也归闲置', () => {
    assert.equal(derivePetState({ sleeping: true, workState: null }), 'idle');
    assert.equal(derivePetState({ sleeping: true, workState: 'working' }), 'idle');
    assert.equal(derivePetState({ sleeping: true, workState: 'waiting' }), 'idle');
  });

  test('醒着且无工作状态 → 正常', () => {
    assert.equal(derivePetState({ sleeping: false, workState: null }), 'normal');
    assert.equal(derivePetState({ sleeping: false, workState: undefined }), 'normal');
  });

  test('waiting → 提问', () => {
    assert.equal(derivePetState({ sleeping: false, workState: 'waiting' }), 'asking');
  });

  test('其它工作档位 → 工作（含进行中与终态展示）', () => {
    for (const state of ['thinking', 'working', 'result', 'success', 'error'] as const) {
      assert.equal(derivePetState({ sleeping: false, workState: state }), 'working', state);
    }
  });
});
