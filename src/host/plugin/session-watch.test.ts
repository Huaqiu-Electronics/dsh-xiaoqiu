/**
 * 工作状态监听的完成态闸门（src/host/plugin/session-watch.ts）的接线测试。
 *
 * 钉住三件事：子代理的普通事件照常写入、完成时不写 success 并清条目；完成态在同步阶段不落库；
 * 还有活时 1.5s 后什么都不写、也不排终态清理。用假 ctx 直接驱动注册进来的 session/event 处理器。
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { registerSessionWatch } from './session-watch.ts';

/** 一条「对话完成」收尾事件。 */
const COMPLETED = { type: 'turn/end', seq: 3, data: { reason: { kind: 'completed' } } };

/** 一条工具结果事件：先把档位压到 result，模拟完成前的最后一个真实事件。 */
const TOOL_RESULT = { type: 'tool/result', seq: 2, data: {} };

/** 一条 user/message；kind 即消息来源。 */
const userMessage = (kind: string, seq = 1): Record<string, unknown> => ({
  type: 'user/message',
  seq,
  data: { source: { kind } },
});

/** 等异步那一拍跑完（定时器是假时钟，microtask 仍是真的）。 */
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/**
 * 造一个最小装配：假 ctx + 假 store，记录写入、发布与清理。
 *
 * @param activity - 活动门返回的活跃族；缺省表示「没有在跑的活」。
 * @param silentEnabled - 自动化任务静默开关的当前值。
 * @returns 记录与驱动入口。
 */
function make(activity: unknown[] = [], silentEnabled = false) {
  const states = new Map<string, string>();
  const tasks = new Map<string, string | null>();
  const cleaned: string[] = [];
  let published = 0;
  const handlers: Array<(session: unknown, event: unknown) => void> = [];
  const cleanups: Array<() => void> = [];
  const ctx = {
    on: (_name: string, handler: (session: unknown, event: unknown) => void) => {
      handlers.push(handler);
      return () => {};
    },
    effect: (fn: () => () => void) => {
      cleanups.push(fn());
    },
    waterfall: async () => activity,
  };
  const workStatus = {
    setState: (sessionId: string, state: string) => {
      states.set(sessionId, state);
      return true;
    },
    setTask: (sessionId: string, task: string | null) => {
      tasks.set(sessionId, task);
      return true;
    },
    has: (sessionId: string) => states.has(sessionId),
    stateOf: (sessionId: string) => states.get(sessionId) ?? null,
    clear: (sessionId: string) => {
      states.delete(sessionId);
      tasks.delete(sessionId);
    },
  };
  registerSessionWatch({
    ctx,
    isAutomationSilent: () => silentEnabled,
    cancelTerminalCleanup: () => {},
    lastTodoText: new Map(),
    lastReplyText: new Map(),
    notifyActivityTimers: new Map(),
    publishWorkStatus: () => {
      published += 1;
    },
    pushNotifyFrame: () => {},
    scheduleCompletionNotify: () => {},
    scheduleTerminalCleanup: (sessionId: string) => {
      cleaned.push(sessionId);
    },
    terminalTimers: new Map(),
    toolsInFlight: new Map(),
    turnFlags: new Map(),
    workStatus,
  } as never);
  const emit = (session: unknown, event: unknown): void => {
    for (const handler of handlers) handler(session, event);
  };
  return {
    states,
    tasks,
    cleaned,
    emit,
    cleanups,
    published: () => published,
  };
}

describe('工作状态监听的完成态闸门', () => {
  test('子代理的普通事件照常写入，完成时不写 success 并清掉条目', () => {
    const h = make();
    const subagent = { header: { id: 'sub1', origin: 'subagent' } };

    h.emit(subagent, TOOL_RESULT);
    assert.equal(h.states.get('sub1'), 'result', '子代理的进行中档位照常显示');

    h.emit(subagent, COMPLETED);
    assert.equal(h.states.has('sub1'), false, '完成不写 success，条目也清掉');
    assert.deepEqual(h.cleaned, [], '不排终态清理');
  });

  test('子代理的错误照常写入：只拦 success，其余档位不动', () => {
    const h = make();
    const subagent = { header: { id: 'sub1', origin: 'subagent' } };

    h.emit(subagent, { type: 'turn/end', seq: 3, data: { reason: { kind: 'error' } } });

    assert.equal(h.states.get('sub1'), 'error');
  });

  test('主会话完成：同步阶段不写 success，确认空闲后才写', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const h = make();
    const session = { header: { id: 's1' } };

    h.emit(session, TOOL_RESULT);
    assert.equal(h.states.get('s1'), 'result');

    h.emit(session, COMPLETED);
    assert.equal(h.states.get('s1'), 'result', '完成态不能在同步阶段落库');

    t.mock.timers.tick(1500);
    await settle();

    assert.equal(h.states.get('s1'), 'success');
    assert.deepEqual(h.cleaned, ['s1']);
  });

  test('还有活：确认后什么都不写，也不排终态清理', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const h = make([{ kind: 'subagent' }]);
    const session = { header: { id: 's1' } };

    h.emit(session, TOOL_RESULT);
    h.emit(session, COMPLETED);
    t.mock.timers.tick(1500);
    await settle();

    assert.equal(h.states.get('s1'), 'result', '有活时保持最后一个真实档位');
    assert.deepEqual(h.cleaned, [], '不排终态清理');
  });

  test('回合中止：待判定被清掉，不会补写 success', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const h = make();
    const session = { header: { id: 's1' } };

    h.emit(session, TOOL_RESULT);
    h.emit(session, COMPLETED);
    h.emit(session, { type: 'turn/end', seq: 4, data: { reason: { kind: 'aborted' } } });
    t.mock.timers.tick(1500);
    await settle();

    assert.equal(h.states.size, 0, '中止后条目清掉，也不会补写 success');
    assert.deepEqual(h.cleaned, []);
  });

  test('等待期间来了新回合：旧的完成判定作废', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const h = make();
    const session = { header: { id: 's1' } };

    h.emit(session, TOOL_RESULT);
    h.emit(session, COMPLETED);
    h.emit(session, { type: 'turn/start', seq: 4 });
    h.emit(session, userMessage('user', 4));
    t.mock.timers.tick(1500);
    await settle();

    assert.equal(h.states.get('s1'), 'thinking', '新回合已经接管，旧判定不能补写 success');
    assert.deepEqual(h.cleaned, []);
  });

  test('开关开启：定时投递开启的轮次完全静默', () => {
    const h = make([], true);
    const session = { header: { id: 's1' } };

    h.emit(session, { type: 'turn/start', seq: 1 });
    assert.equal(h.states.has('s1'), false, 'turn/start 不再写档位');

    h.emit(session, userMessage('schedule'));
    assert.equal(h.states.has('s1'), false, '静默轮不写任何档位');

    h.emit(session, TOOL_RESULT);
    assert.equal(h.states.has('s1'), false, '静默轮内不写任何档位');

    h.emit(session, COMPLETED);
    assert.equal(h.states.has('s1'), false);
    assert.deepEqual(h.cleaned, [], '不排终态清理');
  });

  test('开关关闭：定时投递轮按普通轮处理', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const h = make([], false);
    const session = { header: { id: 's1' } };

    h.emit(session, { type: 'turn/start', seq: 1 });
    h.emit(session, userMessage('schedule'));
    h.emit(session, COMPLETED);
    t.mock.timers.tick(1500);
    await settle();

    assert.equal(h.states.get('s1'), 'success');
  });

  test('手动轮不受影响：轮内后到的定时通知不触发静默', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const h = make([], true);
    const session = { header: { id: 's1' } };

    h.emit(session, { type: 'turn/start', seq: 1 });
    h.emit(session, userMessage('user'));
    h.emit(session, TOOL_RESULT);
    assert.equal(h.states.get('s1'), 'result');

    h.emit(session, userMessage('schedule'));
    assert.equal(h.states.get('s1'), 'result', '并入已有轮次的通知不应清掉档位');

    h.emit(session, COMPLETED);
    t.mock.timers.tick(1500);
    await settle();

    assert.equal(h.states.get('s1'), 'success');
  });
});

describe('提问（waiting）气泡文案接线', () => {
  test('ask_user_question：写 waiting 档并把问题文本写进气泡', () => {
    const h = make();
    const session = { header: { id: 's1' } };

    h.emit(session, {
      type: 'tool/call',
      seq: 1,
      data: {
        name: 'ask_user_question',
        arguments: '{"questions":[{"question":"要改哪里？"},{"question":"顺便说下背景"}]}',
      },
    });

    assert.equal(h.states.get('s1'), 'waiting');
    assert.equal(h.tasks.get('s1'), '要改哪里？；顺便说下背景');
  });

  test('approval/asked：写 waiting 档并把审批请求写进气泡', () => {
    const h = make();
    const session = { header: { id: 's1' } };

    h.emit(session, {
      type: 'approval/asked',
      seq: 1,
      data: { toolName: 'pwsh', reason: '需要执行删除命令' },
    });

    assert.equal(h.states.get('s1'), 'waiting');
    assert.equal(h.tasks.get('s1'), '需要批准：工具「pwsh」：需要执行删除命令');
  });

  test('ask_user_question 缺问题文本：清掉旧文案（回落配置档位文案）', () => {
    const h = make();
    const session = { header: { id: 's1' } };

    h.emit(session, { type: 'tool/call', seq: 1, data: { name: 'read', arguments: '{"file_path":"a.ts"}' } });
    assert.equal(h.states.get('s1'), 'working');
    assert.ok(h.tasks.get('s1'));

    h.emit(session, { type: 'tool/call', seq: 2, data: { name: 'ask_user_question', arguments: 'not json' } });
    assert.equal(h.states.get('s1'), 'waiting');
    assert.equal(h.tasks.get('s1'), null);
  });
});
