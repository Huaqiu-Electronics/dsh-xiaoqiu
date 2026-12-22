/**
 * 对话动作标记解析单元测试 —— 钉住「模型选动作」的取舍规则：
 * - 命中白名单 → 采纳并从正文剥离标记（标记不得留在用户可见文本里）；
 * - 白名单外名称 → 不采纳但标记照剥（不把标记露给用户）；
 * - 只回标记不回正文 → 文本为空（调用方据此不弹气泡）。
 *
 * 解析函数是纯函数、无 LLM 依赖（选动作在 chat-action.ts），故本测试只 import 它——
 * 避免拉起 chat.ts 的 @deepseek-ai/dsh-llm 依赖链。
 *
 * 跑法：node --experimental-strip-types --test src/host/chat.test.ts
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { extractChatAction } from './chat-action.ts';

const NAMES = ['优雅女仆舞', '原地小憩沉眠'];

describe('extractChatAction —— 模型选动作的采纳与剥离', () => {
  test('命中白名单 → 保留正文、返回动作名、剥离标记', () => {
    const r = extractChatAction('好呀～看我转一圈！\n[动作:优雅女仆舞]', NAMES);
    assert.equal(r.text, '好呀～看我转一圈！');
    assert.equal(r.action, '优雅女仆舞');
  });

  test('标记与正文同行也能剥（模型不总换行）', () => {
    const r = extractChatAction('累了吧 [动作:原地小憩沉眠]', NAMES);
    assert.equal(r.text, '累了吧');
    assert.equal(r.action, '原地小憩沉眠');
  });

  test('无标记 → 原样返回，不演动作', () => {
    const r = extractChatAction('嗯嗯，我明白了', NAMES);
    assert.equal(r.text, '嗯嗯，我明白了');
    assert.equal(r.action, undefined);
  });

  test('白名单外名称 → 不采纳，但标记仍剥离（不露给用户）', () => {
    const r = extractChatAction('好的\n[动作:自创动作]', NAMES);
    assert.equal(r.action, undefined);
    assert.equal(r.text, '好的');
  });

  test('只回标记没有正文 → 文本为空（调用方据此不弹气泡）', () => {
    const r = extractChatAction('[动作:优雅女仆舞]', NAMES);
    assert.equal(r.action, '优雅女仆舞');
    assert.equal(r.text, '');
  });

  test('全角冒号 / 多余空白 / 名称前后空格都能识别', () => {
    assert.equal(extractChatAction('好的\n[动作：优雅女仆舞]', NAMES).action, '优雅女仆舞');
    assert.equal(extractChatAction('好的\n[动作:  原地小憩沉眠  ]', NAMES).action, '原地小憩沉眠');
  });

  test('空名单 → 标记照剥但不采纳（开关关闭时的实际路径）', () => {
    const r = extractChatAction('好的\n[动作:优雅女仆舞]', []);
    assert.equal(r.action, undefined);
    assert.equal(r.text, '好的');
  });
});
