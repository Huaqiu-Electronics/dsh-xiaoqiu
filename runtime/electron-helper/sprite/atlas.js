/**
 * 静态形象（精灵图集）的桌面实现：媒体替身 + 换段。
 *
 * 桌面播放链是围绕 `<video>` 写的（换源、冻结暂停、走位读时长、倾斜写 transform）。
 * 图集没有这些属性，所以这里造一个「视频替身」：把图集的一行伪装成一段时长恒定的视频，
 * 对外只暴露那条链真正用到的成员（duration / currentTime / play / pause / loop / onended / style）。
 * 这样 playback / motion / tilt 不必到处判模式，静态形象与 web 端（src/client/pet/animation/sprite.ts）
 * 保持同一套行为：同一时刻只有一条 rAF、换段重新计时、once 到点回调、循环永不 ended。
 *
 * 行号与帧坐标都取自 shared（src/shared/sprite.ts），与浏览器端同一份语义。
 * PetSprite 由 sprite.js 定义，本文件只往原型上挂 switchToAtlas，必须在其后加载。
 * @module dsh-pet/runtime/electron-helper/sprite-atlas
 */
'use strict';

/**
 * 造视频替身。
 *
 * @param {HTMLElement} el - 图集容器（背景图按 columns × rows 铺开）。
 * @param {() => object} specOf - 取当前图集规格；用取值函数读，配置热重载后不用重建替身。
 * @returns {object} 只实现播放链用到的那部分媒体接口。
 */
function createAtlasMedia(el, specOf) {
  /** 当前播放的行号。 */
  let row = 0;
  /** 是否循环（once 段为 false，到时长就回调 onended）。 */
  let loop = true;
  /** 是否暂停：只有 play()/pause() 与到点收尾会改它。 */
  let paused = true;
  /** 已累积的播放毫秒数：暂停与解冻都结算到这里。 */
  let offset = 0;
  /** 本轮起跑时刻（performance.now）；暂停时无意义。 */
  let startedAt = 0;
  /** 帧句柄；null = 没有帧在跑。 */
  let raf = null;

  const durationSec = () => S.spriteDurationSec(specOf());
  /** 本段已播放的毫秒数（含正在跑的这一轮）。 */
  const elapsedMs = () => offset + (paused ? 0 : performance.now() - startedAt);

  /** 把某一时刻画到容器上。 */
  const paint = (ms) => {
    const spec = specOf();
    el.style.backgroundPosition = S.spriteCellPosition(spec, row, S.spriteFrameAt(spec, ms / 1000));
  };

  const stopFrame = () => {
    if (raf !== null) {
      cancelAnimationFrame(raf);
      raf = null;
    }
  };

  const tick = () => {
    raf = null;
    const duration = durationSec() * 1000;
    const total = elapsedMs();
    // once 段到点：停在末帧、结算进度、回调播完（与 <video> 的 ended 同一时机）。
    if (!loop && total >= duration) {
      paint(duration);
      offset = duration;
      paused = true;
      if (typeof media.onended === 'function') media.onended();
      return;
    }
    paint(loop ? total % duration : total);
    raf = requestAnimationFrame(tick);
  };

  const media = {
    el,
    // 倾斜、Q 弹与换段的镜像都直接写元素样式，透传即可。
    style: el.style,
    classList: el.classList,
    // 播放链会写这几个属性；图集没有音画设置，写进来只为不改调用方。
    muted: true,
    autoplay: true,
    playsInline: true,
    src: '',
    readyState: 4,
    onended: null,
    load() {},
    addEventListener() {},
    removeEventListener() {},

    /**
     * 换段：定行、定循环、回到第 0 帧并从此刻重新计时。
     *
     * @param {number} nextRow - 图集行号。
     * @param {boolean} nextLoop - 是否循环。
     */
    reset(nextRow, nextLoop) {
      row = nextRow;
      loop = nextLoop === true;
      offset = 0;
      startedAt = performance.now();
      paused = true;
      stopFrame();
      paint(0);
    },

    play() {
      if (!paused) return Promise.resolve();
      paused = false;
      startedAt = performance.now();
      stopFrame();
      raf = requestAnimationFrame(tick);
      return Promise.resolve();
    },

    pause() {
      if (paused) return;
      offset = elapsedMs();
      paused = true;
      stopFrame();
    },

    get paused() {
      return paused;
    },

    get loop() {
      return loop;
    },
    set loop(next) {
      loop = next === true;
    },

    /** 一段动画的时长（秒）= 帧数 / 帧率，与浏览器端同一算式。 */
    get duration() {
      return durationSec();
    },

    /** 播放位置（秒）：循环段取轮内进度，与 `<video>` 的 currentTime 同义。 */
    get currentTime() {
      const duration = durationSec();
      const total = elapsedMs() / 1000;
      return loop ? (duration > 0 ? total % duration : 0) : Math.min(total, duration);
    },
    set currentTime(next) {
      offset = Math.max(0, Number(next) || 0) * 1000;
      startedAt = performance.now();
      paint(offset);
    },
  };
  return media;
}

Object.assign(PetSprite.prototype, {
  /**
   * 换到某一段（精灵图版）：没有加载步骤，「就位」是同步的。
   *
   * 与浏览器端 sprite 链逐条对齐：防重命中仍回执 playing、冻结只定首帧不推进、
   * once 到点由媒体替身回调 onended（再进 handleEnded 走随机链）。
   *
   * @param {string} next - 动画名（或外部地址：不在任何池里，落待机行）。
   * @param {boolean} nextOnce - 是否只播一次。
   * @param {string} [playbackId] - 第三方点播编号。
   */
  switchToAtlas(next, nextOnce, playbackId) {
    // 当前在播哪一段只在这里写：ended 分流与随机链避重都读它（与视频分支同一条纪律）。
    this.anim = next;
    this.once = !nextOnce;
    const pending = this.pending;
    if (pending && pending.anim === next && pending.once === nextOnce) {
      if (this.pendingSquash) {
        this.pendingSquash = false;
        this.startSquash(this.atlasMedia);
      }
      if (playbackId) {
        this.playback = playbackId;
        this.reportPlayback(playbackId, 'playing');
      }
      return;
    }
    const media = this.atlasMedia;
    const row = S.resolveSpriteRow(this.spriteSpec, this.animations, next);
    this.atlasRow = row;
    this.pending = { anim: next, once: nextOnce, gen: ++this.gen };
    media.reset(row, !nextOnce);
    media.onended = () => this.handleEnded();
    media.style.transform = S.petTransform({ facing: this.facing, tiltDeg: this.tiltDeg });
    // 换段是同步完成的：先把 pending 结清，再起播/回执，避免回调里再看到挂起态。
    this.pending = null;
    this.front = this.front === 0 ? 1 : 0;
    this.playback = playbackId || null;
    // 冻结期间只定首帧：解冻走 applyFreeze(false) 的恢复路径，与视频一致。
    if (!this.frozen) media.play();
    if (playbackId) this.reportPlayback(playbackId, 'playing');
    if (this.pendingSquash) {
      this.pendingSquash = false;
      this.startSquash(media);
    }
    if (this.pendingMove) this.startMoveDrive(media);
  },
});
