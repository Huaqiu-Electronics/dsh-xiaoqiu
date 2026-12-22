/**
 * 桌面显示面在线状态：网页端据此让位渲染，保证同一块屏幕上绝不同时出现两只宠物。
 *
 * 判据只有「桌面 Helper 子进程在不在跑」（同进程宿主则是「配置里有没有桌面宠物」）。
 * 不用位置上报那类间接信号：那种信号只能在窗口已经出现之后才到达，而这里要求
 * 「网页先让位、桌面窗口后出现」——宁可短暂零只，也绝不两只。
 * 状态变化写成 S 的 `sections.desktop`（推送而不是等下一拍轮询），
 * 网页端因此能在桌面窗口画出来之前就知道该让位。
 * 不负责渲染，也不判定配置里的显示开关（那是 pets / config 的事）。
 * @module dsh-pet/src/host/desktop-presence
 */

/** 一个桌面显示面的在线判定（`sections.desktop` 的 data 形状）。 */
export interface DesktopPresence {
  /** true = 桌面端正在画这只宠物，网页端必须让位。 */
  online: boolean;
}

/** 桌面显示面在线状态存储（一个插件实例一个；进程内内存态，宿主重启即空）。 */
export class DesktopPresenceStore {
  // 用 declare + 构造器赋值：类字段初始化器会降级出 @oxc-project/runtime 外部 helper，
  // 而它是未声明的依赖，会被 prepack 门禁拦下（同 ./state、./playback、./lock 的约定）。
  declare private onlineNow: boolean;
  declare private readonly onChange: (presence: DesktopPresence) => void;

  /**
   * @param onChange - 状态真的变化时调用一次（同一个值的重复上报不写叶子，白推进 counter）。
   */
  constructor(onChange: (presence: DesktopPresence) => void) {
    this.onlineNow = false;
    this.onChange = onChange;
  }

  /** 置在线 / 离线；值没变就什么都不做。 */
  set(online: boolean): void {
    if (this.onlineNow === online) return;
    this.onlineNow = online;
    this.onChange({ online });
  }

  /** 当前判定（测试与诊断用；线上消费方读的是 S 的 sections.desktop）。 */
  online(): boolean {
    return this.onlineNow;
  }
}
