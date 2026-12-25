/**
 * 斜杠命令 /pet：查看当前配置的宠物列表。
 *
 * 对话链已删（产品定位为纯桌宠）：`/pet` 不再切换「对话目标」，
 * 只用于列出当前生效的宠物 id 与显示名。
 * @module dsh-pet/src/host/plugin/command-pet
 */
import type { HostContext } from './context.ts';

/** 桌宠查看命令的输入。 */
export type CommandPetInput = {
  /** 宿主上下文（apply 收到的那一个）。 */
  ctx: HostContext;
  /** 当前生效的宠物列表。 */
  effectivePetList: () => Record<string, unknown>[];
  /** 宠物的显示名。 */
  petDisplayName: (pet: Record<string, unknown>) => string;
};

/** 注册桌宠查看命令；返回的清理函数由 ctx.effect 收集。 */
export function registerPetCommand(deps: CommandPetInput): void {
  const { ctx, effectivePetList, petDisplayName } = deps;
  // DSH 产品 bundle 可能只给本插件注入 webServer；ctx 是严格 getter，直接读未注入的
  // commands 服务会抛错并让整个插件 apply 失败（连带撤销已注册的 HTTP 路由与桌面 Helper）。
  let commands: unknown;
  try {
    commands = typeof ctx.get === 'function' ? ctx.get('commands', false) : ctx.commands;
  } catch {
    commands = undefined;
  }
  const register = (commands as { register?: unknown } | undefined)?.register;
  if (typeof register !== 'function') return;
  ctx.effect(
    () =>
      (register as (spec: unknown) => unknown).call(commands, {
        name: 'pet',
        description: '查看当前配置的桌宠列表',
        handler: (): { kind: 'success'; text: string } => {
          let eff: Record<string, unknown>[];
          try {
            eff = effectivePetList();
          } catch {
            eff = [];
          }
          if (eff.length === 0) return { kind: 'success', text: '当前未配置任何桌宠' };
          const lines = eff.map((p, i) => `${i + 1}. ${petDisplayName(p)}（id：${String(p.id)}）`);
          return { kind: 'success', text: '当前桌宠列表：\n' + lines.join('\n') };
        },
      }),
    'dsh-pet: /pet command',
  );
}
