/**
 * 斜杠命令注册的回归测试：宿主只注入 webServer 时不得让 apply 崩掉。
 * @module dsh-pet/src/host/plugin/command-pet.test
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { registerPetCommand } from './command-pet.ts';

describe('registerPetCommand —— 可选服务缺失时降级', () => {
  test('commands 未注入（严格 getter 抛错）：不抛错，也不注册命令', () => {
    const effects: string[] = [];
    const ctx = {
      get: () => undefined,
      effect: (_fn: () => unknown, label: string) => effects.push(label),
    };
    const strict = new Proxy(ctx, {
      get(target, key) {
        if (key in target) return (target as Record<string | symbol, unknown>)[key];
        throw new Error(`strict getter: ${String(key)}`);
      },
    });
    assert.doesNotThrow(() => registerPetCommand({ ctx: strict, effectivePetList: () => [], petDisplayName: () => '' }));
    assert.deepEqual(effects, []);
  });

  test('commands 存在时正常注册，且 /pet 仍列出宠物', () => {
    const specs: Array<{ name: string; input?: { hint: string }; handler: () => { text: string } }> = [];
    const ctx = {
      get: (name: string) => (name === 'commands' ? { register: (spec: (typeof specs)[number]) => specs.push(spec) } : undefined),
      effect: (fn: () => unknown) => fn(),
    };
    registerPetCommand({
      ctx,
      effectivePetList: () => [{ id: 'main', name: '小秋' }],
      petDisplayName: (p) => String(p.name ?? p.id),
    });
    assert.equal(specs.length, 1);
    assert.equal(specs[0].name, 'pet');
    // DSH 的 dsh-commands 要求 input.hint 非空；无参数命令不得提交空 hint，否则整个插件 apply 失败。
    assert.equal(specs[0].input, undefined);
    assert.equal(specs[0].handler().text, '当前桌宠列表：\n1. 小秋（id：main）');
  });
});
