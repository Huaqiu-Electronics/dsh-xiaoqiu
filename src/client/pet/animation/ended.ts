/**
 * 前台一段动画播完后的共同处理：先回执、再过门禁、最后才决定下一步。
 *
 * 视频链与精灵图链共用这一份——两套实现各写一遍，迟早会在「拖拽中播完该不该回随机链」
 * 「冻结时要不要补回执」这类细节上分叉，而这类分叉不会报错，只会让某些状态下动画卡住。
 * 不碰 DOM、不读时钟：判定与日志在这里，状态改写由调用方按返回的 cue 执行。
 * @module dsh-pet/src/client/pet/animation/ended
 */
import { decideEndedCue } from './cues.ts';
import type { EndedCue } from './cues.ts';
import type { Animations } from '../../../shared/types.ts';
import type { ReportableStatus } from '../../../shared/playback.ts';

/** 一次「前台播完」的上下文。 */
export interface EndedContext {
  /** 该条目的动画池：用来判断刚播完的是事件、互动还是普通段。 */
  animations: Animations;
  /** 刚播完的动画名。 */
  current: string;
  /** 当前工作状态：档位循环要据此决定续播还是退出。 */
  workState: string | null | undefined;
  /** 是否冻结（占用锁）：冻结时不推进动画链。 */
  frozen: boolean;
  /** 用户是否正按着宠物：拖拽期间不推进动画链。 */
  dragging: boolean;
  /** 宠物 id，只用于日志。 */
  petId: string;
  /** 正在播的点播编号；非空就代表这次播完要给第三方回执。 */
  playing: string | null;
  /** 回执上报。 */
  report: (playbackId: string, status: ReportableStatus, reason?: string) => void;
  /** 清掉「正在播」的编号：回执之后换源不该把它当成被打断。 */
  clearPlaying: () => void;
}

/** 日志时间戳：与其余宠物日志同一格式，便于对照同一次事件。 */
const stamp = (petId: string): string => new Date().toTimeString().slice(0, 8) + ' pet=' + petId;

/**
 * 处理一次前台播完。
 *
 * 次序不能改：回执先于拖拽与冻结门禁——「播完」是既成事实，不该因为动画链不推进就漏报。
 *
 * @param ctx - 动画池、当前动画与门禁状态。
 * @returns 组件据此改 React 状态的分支判定。
 */
export function resolveEnded(ctx: EndedContext): EndedCue {
  if (ctx.playing !== null) {
    const done = ctx.playing;
    ctx.clearPlaying();
    ctx.report(done, 'ended');
  }
  if (ctx.dragging) return { kind: 'ignore' };
  // 冻结时不推进：下面每条分支都会按当前工作状态换源，换源门禁拦不住。
  if (ctx.frozen) return { kind: 'ignore' };
  const cue = decideEndedCue({ animations: ctx.animations, current: ctx.current, workState: ctx.workState });
  if (cue.kind === 'work-rotate') {
    console.log('[dsh-pet] ' + stamp(ctx.petId) + ' workStatus 档内轮换: ' + ctx.current + ' -> ' + cue.anim);
  } else if (cue.kind === 'work-replay') {
    console.log('[dsh-pet] ' + stamp(ctx.petId) + ' workStatus 循环续播: ' + ctx.current);
  } else if (cue.kind === 'event-done') {
    console.log('[dsh-pet] ' + stamp(ctx.petId) + ' 事件动画播完 ended anim=' + ctx.current);
  }
  return cue;
}
