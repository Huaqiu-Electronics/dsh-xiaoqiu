/**
 * 精灵图动画链：一张静态图集按行列切帧，用 rAF 推进 `background-position`。
 *
 * 与视频链共用同一套对外能力（{@link OwnAnimation}），所以卡片、运动与进度服务都不需要知道
 * 底下是 `<video>` 还是图集——切到某一行就等于「这一段动画就位」：没有下载等待、没有 blob 生命周期，
 * 也不再请求任何 webm。行号语义（哪个动画对应哪一行）在 shared/sprite 里定义，本模块只驱动时钟。
 *
 * 必须始终成立：同一时刻只有一条 rAF；换行、冻结与卸载都让旧帧自弃（世代号）。
 * @module dsh-pet/src/client/pet/animation/sprite
 */
import { isEventAnim } from '../../../shared/pickers.ts';
import { resolveSpriteRow, spriteCellPosition, spriteDurationSec, spriteFrameAt } from '../../../shared/sprite.ts';
import { resolveEnded } from './ended.ts';
import type { OwnAnimation, OwnAnimationDeps } from './animation.ts';
import type { EndedCue } from './cues.ts';
import type { Animations, SpriteSpec } from '../../../shared/types.ts';
import type { PlaybackProgress } from '../../progress.ts';
import type { WorkStatusSnapshot } from '../../../shared/work-status.ts';

/** 精灵图链读的配置面：只要 id、动画池与图集规格——热重载可能把 sprite 摘掉，所以它是可选的。 */
export interface SpriteConfig {
  id: string;
  animations: Animations;
  sprite?: SpriteSpec;
}

/** 精灵图链的依赖：与视频链同形（全部取值函数），只把两个视频槽换成一个图集容器。 */
export interface SpriteAnimationDeps {
  /** 图集容器（舞台里那个铺满的 div）；挂载前为空。 */
  el: () => HTMLElement | null;
  /** 该宠物的成品配置：id 用于日志；sprite 缺失时本条链不出画（下一次渲染就会被换回视频链）。 */
  cfg: () => SpriteConfig;
  /** 当前动画名。 */
  currentAnim: () => string;
  /** 工作状态叶子；播完判定要读。 */
  workStatus: () => WorkStatusSnapshot | null | undefined;
  /** 当前朝向，决定镜像。 */
  facing: () => 'left' | 'right';
  /** 上报第三方点播的真实状态。 */
  report: OwnAnimationDeps['report'];
  /** 消费掉点播编号（清 React 状态，避免 effect 再跑一趟）。 */
  clearCuePlayback: () => void;
  /** 新动画已就位：组件在这里补 Q 弹与走位驱动。 */
  onFrontReady: (el: HTMLElement) => void;
  /** 前台播完的判定结果；组件据此改 React 状态。 */
  onEnded: (cue: EndedCue) => void;
  /** 用户是否正按着宠物（拖拽期间不推进动画链）。 */
  isDragging: () => boolean;
  /** 挂载那一刻是否已被锁冻住。 */
  initiallyFrozen: boolean;
}

/** 换源失败与打断的原因，落进回执的 `reason` 字段。 */
const REASON_FROZEN = 'frozen';

/** 日志时间戳：与其余宠物日志同一格式，便于对照同一次事件。 */
const stamp = (petId: string): string => new Date().toTimeString().slice(0, 8) + ' pet=' + petId;

/** 正在播的一段：动画名、是否只播一次、落在哪一行。 */
interface SpriteSegment {
  anim: string;
  once: boolean;
  row: number;
}

/**
 * 造精灵图动画链。
 *
 * @param deps - 元素、配置与回调。
 * @returns 与视频链同形的换源、播完判定、冻结控制与清理。
 */
export function createSpriteAnimation(deps: SpriteAnimationDeps): OwnAnimation {
  /** 当前这一段；`null` = 还没有播过任何一段。 */
  let segment: SpriteSegment | null = null;
  /** 正在播的点播编号。 */
  let playing: string | null = null;
  /** 冻结标志：只挡自动来源，显式指令照常。 */
  let frozen = deps.initiallyFrozen;
  /** 本段已播放的毫秒数（不含正在跑的这一次）：冻结与解冻都累加到这里。 */
  let elapsedMs = 0;
  /** 当前这一轮开跑的 `performance.now()`；`null` = 没有在跑（冻结 / 播完 / 未开始）。 */
  let runFrom: number | null = null;
  /** 本段是否循环播放。 */
  let looping = false;
  /** 到这一刻（毫秒）就收尾；`null` = 一直循环下去。 */
  let endAtMs: number | null = null;
  /** 进行中的 rAF；`null` = 没有帧在跑。 */
  let frame: number | null = null;
  /** 世代号：换段、冻结与卸载都 +1，迟到的帧据此自弃。 */
  let token = 0;
  /** 挂载标志：卸载后迟到的帧直接丢弃。 */
  let mounted = true;

  /** 此刻本段已播放的毫秒数（含正在跑的这一次）。 */
  const elapsedNow = (): number => elapsedMs + (runFrom === null ? 0 : performance.now() - runFrom);

  /** 当前图集规格；`undefined` = 配置刚被热重载摘掉，本条链不出画（下一次渲染就换回视频链）。 */
  const spec = (): SpriteSpec | undefined => deps.cfg().sprite;

  /** 把一帧画到元素上。 */
  const paint = (row: number, column: number): void => {
    const el = deps.el();
    const atlas = spec();
    if (el === null || atlas === undefined) return;
    el.style.backgroundPosition = spriteCellPosition(atlas, row, column);
  };

  const stopClock = (): void => {
    token += 1;
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };

  /** 起一条帧循环：从当前进度继续，按 endAtMs 决定何时收尾。 */
  const startClock = (): void => {
    stopClock();
    if (!mounted || deps.el() === null || segment === null) return;
    runFrom = performance.now();
    const own = token;
    const step = (now: number): void => {
      if (!mounted || own !== token) return;
      const atlas = spec();
      const current = segment;
      if (current === null || atlas === undefined) return;
      const total = elapsedMs + (now - (runFrom ?? now));
      const durationMs = spriteDurationSec(atlas) * 1000;
      // 收尾：本段到此为止（once 或已经被要求停止循环），停在最后一帧。
      if (endAtMs !== null && total >= endAtMs) {
        paint(current.row, Math.max(0, Math.floor(atlas.columns) - 1));
        frame = null;
        runFrom = null;
        elapsedMs = total;
        deps.onEnded(handleEnded());
        return;
      }
      // 一律按轮内进度取帧：只播一次时总时长就是一帧轮，停循环时最后这一轮也要走完。
      const local = total % durationMs;
      paint(current.row, spriteFrameAt(atlas, local / 1000));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  const handleEnded = (): EndedCue =>
    resolveEnded({
      animations: deps.cfg().animations,
      current: segment?.anim ?? deps.currentAnim(),
      workState: deps.workStatus()?.state,
      frozen,
      dragging: deps.isDragging(),
      petId: deps.cfg().id,
      playing,
      report: deps.report,
      // 先清再上报，后续换源不会把它当成被打断。
      clearPlaying: () => {
        playing = null;
      },
    });

  const switchTo = (next: string, once: boolean, cuePlaybackId: string | null): void => {
    // 一次性消费点播编号：清空会再跑一趟 effect，那一趟落入防重分支。
    if (cuePlaybackId !== null) deps.clearCuePlayback();
    if (next === '') return;
    const cfg = deps.cfg();
    const atlas = cfg.sprite;
    if (atlas === undefined) return;
    // 防重：同一段、同一播放方式且还在这段里，就不重新计时（照旧给点播补一条回执）。
    if (segment !== null && segment.anim === next && segment.once === once && (frame !== null || frozen)) {
      if (cuePlaybackId !== null) {
        playing = cuePlaybackId;
        deps.report(cuePlaybackId, 'playing');
      }
      return;
    }
    const el = deps.el();
    if (el === null) return;
    const row = resolveSpriteRow(atlas, cfg.animations, next);
    if (isEventAnim(cfg.animations.events, next)) {
      console.log('[dsh-pet] ' + stamp(cfg.id) + ' sprite switch ' + next + ' once=' + once + ' row=' + row);
    }
    segment = { anim: next, once, row };
    // 换段等于重新开头：进度、循环与收尾点全部归零。
    elapsedMs = 0;
    looping = !once;
    endAtMs = once ? spriteDurationSec(atlas) * 1000 : null;
    playing = cuePlaybackId;
    el.style.transform = deps.facing() === 'right' ? 'scaleX(-1)' : '';
    paint(row, 0);
    if (frozen) {
      // 冻结期间只定首帧、不走进度：解冻时才从这一帧继续。
      runFrom = null;
      stopClock();
    } else {
      startClock();
    }
    deps.onFrontReady(el);
    if (cuePlaybackId !== null) deps.report(cuePlaybackId, 'playing');
  };

  /** 进度快照：冻结或未开播时按已累积的位置报，`paused` 由冻结状态决定。 */
  const progress = (): PlaybackProgress => {
    const atlas = spec();
    const duration = atlas === undefined ? 0 : spriteDurationSec(atlas);
    const elapsed = Math.min(elapsedNow() / 1000, duration);
    const currentTime = looping && duration > 0 ? elapsed % duration : elapsed;
    return {
      playbackId: playing,
      anim: segment?.anim ?? deps.currentAnim(),
      currentTime,
      duration,
      paused: frozen || frame === null,
      // 图集是本地一张图，没有缓冲这回事。
      buffering: false,
    };
  };

  return {
    switchTo,
    handleEnded,
    stopLoopingFront: () => {
      if (frame === null) {
        // 没在跑（冻结 / 已停）：直接按「下一帧就到头」处理，解冻后立刻收尾。
        endAtMs = Math.max(elapsedMs, 1);
        looping = false;
        return;
      }
      const atlas = spec();
      if (atlas === undefined) return;
      const durationMs = spriteDurationSec(atlas) * 1000;
      const total = elapsedNow();
      // 当前轮播到哪一轮了：停循环要等这一轮走完，不能当场跳最后一帧。
      endAtMs = durationMs * (Math.floor(total / durationMs) + 1);
      looping = false;
    },
    setCueUrl: () => {
      // 图集画不出外部 webm：点播地址在精灵模式下不被消费，按动画名正常落行（外部地址回落待机行）。
    },
    setFrozen: (next) => {
      if (frozen === next) return null;
      frozen = next;
      if (next) {
        // 先把已跑的时间结算掉，再停帧：否则解冻会把冻结的那段算进进度。
        elapsedMs = elapsedNow();
        runFrom = null;
        stopClock();
        // 冻结打断了正在播的点播：解冻不会接回来，所以是 cancelled 而不是暂停。
        if (playing !== null) {
          const done = playing;
          playing = null;
          deps.report(done, 'cancelled', REASON_FROZEN);
        }
        return { kind: 'frozen' };
      }
      startClock();
      return { kind: 'resumed' };
    },
    isFrozen: () => frozen,
    frontElement: () => deps.el(),
    progress,
    playingPlayback: () => playing,
    dispose: () => {
      mounted = false;
      stopClock();
      segment = null;
      runFrom = null;
    },
  };
}
