/**
 * 浏览器半侧的说话气泡：哑组件，只把 shared 的行数据或节点树映射成 React 节点。
 * 不发起请求，显隐与停留时长由 pet.ts 控制。
 * 依赖运行时注入的 react 与 shared 的 whisper 视图。
 * 必须始终成立：样式与桌面端同源，文案与档位由 shared 计算。
 * @module dsh-pet/src/client/bubble
 */
import {
  BUBBLE_HAS_IMG_CLASS,
  BUBBLE_IMG_CLASS,
  injectWhisperBubbleCss,
  whisperBubbleView,
} from '../shared/whisper.ts';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import type * as ReactNS from 'react';
import type { jsx } from 'react/jsx-runtime';
import { ROUTE_PATH } from '../shared/constants.ts';

/** 说话气泡被戳破后的消失时长（ms），与 `.is-popping` 的 keyframes 同值：到点才允许上层收起。 */
const WHISPER_POP_MS = 420;

/** 气泡内联样式：白色半透明圆泡加底部小尾巴，盒子尺寸锚字号 `--f`，位置锚宠物尺寸。
 *  width:max-content 不可省：left:50% 的绝对定位盒可用宽度只有包含块一半，shrink-to-fit
 *  会先被卡死；先按内容取宽，再由 max-width 收口。box-sizing 钉死 content-box，避免宿主
 *  全局 border-box 把内边距算进宽度；断词用 break-word，数字与单位不会被拆行。
 */
const bubbleCss = [
  // 本地字体：由 host 从 assets/fonts 提供；font-display:swap 先回退后切换。
  `@font-face{font-family:"ShangshouSoftCandy";src:url("${ROUTE_PATH}/font/上首软糖体.ttf") format("truetype");font-display:swap;font-weight:400}`,
  '.dsh-pet-bubble{position:absolute;left:50%;transform:translateX(-50%);' +
    'bottom:calc(100% - var(--dsh-pet-size)*0.108);' +
    'width:max-content;min-width:calc(var(--f)*5.7143);max-width:min(calc(var(--f)*16),100%);' +
    // 钉死 content-box：宿主可能全局设了 border-box，让 min/max-width 把内边距算进去，
    // 表现为「明明还有空位却折行」；桌面端同样钉死，两端一致。
    'box-sizing:content-box;' +
    'padding:calc(var(--f)*0.4835) calc(var(--f)*0.6593);' +
    'border-radius:calc(var(--f)*0.7692);' +
    'background:rgba(255,255,255,.92);' +
    '--f0:var(--dsh-pet-font-bubble,calc(var(--dsh-pet-size)*0.0455));--f:var(--f0);' +
    'color:#2b2b2b;font-family:var(--dsh-pet-font-family,"ShangshouSoftCandy","Yuanti SC","YouYuan","幼圆","Comic Sans MS","PingFang SC","Microsoft YaHei",sans-serif);' +
    'font-size:var(--f);line-height:1.6;z-index:3;pointer-events:none;' +
    'box-shadow:0 calc(var(--f)*0.1978) calc(var(--f)*0.7692) rgba(0,0,0,.14),0 1px 3px rgba(0,0,0,.08);' +
    'backdrop-filter:blur(6px);opacity:0;transition:opacity .25s ease;' +
    'white-space:normal;overflow-wrap:break-word}',
  // 底部尾巴：小三角指向下方宠物，尺寸锚字号。
  '.dsh-pet-bubble::after{content:"";position:absolute;left:50%;bottom:calc(var(--f)*-0.3736);' +
    'transform:translateX(-50%);border:calc(var(--f)*0.3736) solid transparent;' +
    'border-top-color:rgba(255,255,255,.92);border-bottom:none}',
  '.dsh-pet-bubble.is-on{opacity:1}',
  // 碎碎念变体：字号缩到余额气泡的 0.75，宽度下限更窄，上限与折行规则相同。
  '.dsh-pet-bubble.dsh-pet-whisper{font-size:calc(var(--f)*0.7473);' +
    'min-width:calc(var(--f)*2.1978);max-width:min(calc(var(--f)*10.989),100%)}',
  // 气泡图片样式在 shared 的 WHISPER_BUBBLE_CSS，这里只保留标题与行样式。
  '.dsh-pet-bubble .pet-bub-title{font-size:calc(var(--f)*0.7692);color:rgba(43,43,43,.6);margin-bottom:calc(var(--f)*0.1978)}',
  '.dsh-pet-bubble .pet-bub-row{display:flex;justify-content:space-between;gap:calc(var(--f)*0.6593);flex-wrap:wrap}',
  // 档位行由多个片段拼成：只在片段之间换行，片段内部不拆字，避免竖排。
  '.dsh-pet-bubble .pet-bub-row>span{white-space:nowrap}',
  // 档位行是连成一句的三段：space-between 只服务「标签 + 数值」两端对齐的行，
  // 用在句子上会把换行后的首行顶成两段，中间空出一片。
  '.dsh-pet-bubble .pet-bub-tier-line{justify-content:flex-start}',
  // 档位句拼起来比宠物宽，宠物宽度装不下只能断行；只放宽这一种气泡到窗口可用
  // 宽度（左右各半个宠物宽，窗口 = 2 × 宠物），其余气泡仍按宠物宽度收口。
  '.dsh-pet-bubble.is-tier{max-width:min(calc(var(--f)*16),calc(var(--dsh-pet-size)*2 - var(--f)*0.6593*2))}',
  '.dsh-pet-bubble .pet-bub-sub{font-size:calc(var(--f)*0.7692);color:rgba(43,43,43,.6)}',
  '.dsh-pet-bubble .pet-bub-val{font-variant-numeric:tabular-nums;font-weight:650;color:#1f1f1f}',
  '.dsh-pet-bubble .pet-bub-err{color:#d94f3d;font-size:calc(var(--f)*0.7692)}',
  '.dsh-pet-bubble .pet-bub-tag{margin-left:calc(var(--f)*0.2857);font-size:calc(var(--f)*0.4835);color:rgba(43,43,43,.55);border:1px solid rgba(43,43,43,.25);' +
    'border-radius:calc(var(--f)*0.2857);padding:0 calc(var(--f)*0.1978);vertical-align:1px}',
  // 峰/谷计价档位：峰红、谷绿。
  '.dsh-pet-bubble .pet-bub-tier{font-weight:700}',
  '.dsh-pet-bubble .pet-bub-tier-peak{color:#e53935}',
  '.dsh-pet-bubble .pet-bub-tier-idle{color:#2e9e4f}',
  // 展开态：每个窗口一行，进度条长度等于已用百分比。
  // 气泡默认不挡宿主页面，只有可点的气泡（余额翻页、工作状态跳会话、说话气泡戳破）才开命中。
  '.dsh-pet-bubble.is-clickable{pointer-events:auto;cursor:pointer}',
  // 戳破：鼓一下 → 缩成小泡泡 → 模糊散掉。transform 必须带上 translateX(-50%)，否则动画一覆盖
  // 就把居中定位丢了，气泡会横向跳半个身位；时长与 WHISPER_POP_MS 保持一致。
  '.dsh-pet-bubble.is-popping{pointer-events:none;animation:dsh-pet-bubble-pop-out ' +
    WHISPER_POP_MS +
    'ms cubic-bezier(.2,.72,.3,1) forwards}',
  '@keyframes dsh-pet-bubble-pop-out{0%{transform:translateX(-50%) scale(1);opacity:1;filter:blur(0)}' +
    '16%{transform:translateX(-50%) scale(1.07);opacity:1;filter:blur(0)}' +
    '34%{transform:translateX(-50%) scale(1.16);opacity:.92;filter:blur(.3px)}' +
    '62%{transform:translateX(-50%) scale(.9);opacity:.42;filter:blur(2px)}' +
    '100%{transform:translateX(-50%) scale(.55);opacity:0;filter:blur(7px)}}',
  // 收起态排不下「窗口名 + 条 + 百分比 + 重置」四列，展开态单独加宽并缩到 60% 字号。
  '.dsh-pet-bubble.is-expanded{--f:calc(var(--f0)*0.6);width:min(calc(var(--f)*21),100%);max-width:100%}',
  // 淡出：换内容前先透明，换完去掉这个类再淡入。
  '.dsh-pet-bubble.is-on.is-fading{opacity:0}',
  '.dsh-pet-bubble .pet-bub-quota{display:flex;align-items:center;gap:calc(var(--f)*0.4);margin:calc(var(--f)*0.13) 0}',
  '.dsh-pet-bubble .pet-bub-quota-label{flex:none;min-width:calc(var(--f)*1.9);font-size:calc(var(--f)*0.7692);color:rgba(43,43,43,.6)}',
  '.dsh-pet-bubble .pet-bub-quota-bar{flex:1 1 auto;height:calc(var(--f)*0.5);border-radius:calc(var(--f)*0.25);background:rgba(43,43,43,.12);overflow:hidden}',
  '.dsh-pet-bubble .pet-bub-quota-fill{display:block;height:100%;border-radius:inherit;background:#2e9e4f}',
  '.dsh-pet-bubble .pet-bub-quota-fill.pet-bub-quota-warn{background:#e8952f}',
  '.dsh-pet-bubble .pet-bub-quota-fill.pet-bub-quota-crit{background:#e53935}',
  '.dsh-pet-bubble .pet-bub-quota-used{flex:none;min-width:calc(var(--f)*2.2);text-align:right;font-variant-numeric:tabular-nums;font-weight:650;color:#1f1f1f}',
  '.dsh-pet-bubble .pet-bub-quota-reset{flex:none;min-width:calc(var(--f)*2.6);text-align:right;font-size:calc(var(--f)*0.7692);color:rgba(43,43,43,.6)}',
  // 用量页（第三页）：三行两列占满展开态宽度，总量是唯一的大字。
  // 配色只给进/出两处强调，其余沿用次级灰——同页里超过两种彩色会盖过数值本身。
  '.dsh-pet-bubble .pet-bub-usage{display:flex;flex-direction:column;gap:calc(var(--f)*0.22);margin:calc(var(--f)*0.1) 0}',
  '.dsh-pet-bubble .pet-bub-usage-line{display:flex;align-items:baseline;justify-content:space-between;gap:calc(var(--f)*0.8);line-height:1.45}',
  '.dsh-pet-bubble .pet-bub-usage-title{font-size:calc(var(--f)*0.7692);color:rgba(43,43,43,.62)}',
  '.dsh-pet-bubble .pet-bub-usage-total{font-size:calc(var(--f)*1.45);line-height:1.2;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-.02em;color:#1f1f1f}',
  '.dsh-pet-bubble .pet-bub-usage-in{font-size:calc(var(--f)*0.7692);font-variant-numeric:tabular-nums;color:#3f6ea8}',
  '.dsh-pet-bubble .pet-bub-usage-out{font-size:calc(var(--f)*0.7692);font-variant-numeric:tabular-nums;color:#b4703c}',
  '.dsh-pet-bubble .pet-bub-usage-period{font-size:calc(var(--f)*0.7692);color:rgba(43,43,43,.62)}',
  '.dsh-pet-bubble .pet-bub-usage-spend{font-size:calc(var(--f)*0.7692);font-weight:650;font-variant-numeric:tabular-nums;color:#1f1f1f}',
  // 进出比例条：两段按真实占比分宽，颜色与下面的数字一一对应；占比极小时只留一条细线，不放大。
  '.dsh-pet-bubble .pet-bub-usage-bar{display:flex;height:calc(var(--f)*0.3);border-radius:calc(var(--f)*0.15);overflow:hidden;background:rgba(43,43,43,.1);margin:calc(var(--f)*0.05) 0}',
  '.dsh-pet-bubble .pet-bub-usage-bar-in{display:block;height:100%;background:#3f6ea8}',
  '.dsh-pet-bubble .pet-bub-usage-bar-out{display:block;height:100%;background:#b4703c}',
].join('\n');

/** 注入气泡样式，每页只注入一次。 */
function injectBubbleCss(): void {
  if (typeof document !== 'undefined' && document.querySelector('style[data-plugin-css="dsh-pet/bubble"]') === null) {
    const tag = document.createElement('style');
    tag.dataset.plugin = 'dsh-pet';
    tag.dataset.pluginCss = 'dsh-pet/bubble';
    tag.textContent = bubbleCss;
    document.head.appendChild(tag);
  }
}

/** 制造说话气泡组件（工厂）。
 *  url 是第三方给的完整地址；有图片时渲染在文字上方，图片样式取自 shared 的 WHISPER_BUBBLE_CSS。
 *  可点有两个来源：工作状态气泡经 `onClick` 跳会话，说话气泡经 `onPop` 被戳破；两者不会同时给。
 */
export function makeWhisperBubble(rt: {
  h: typeof jsx;
  useState: <T>(init: T) => [T, Dispatch<SetStateAction<T>>];
  useEffect: (effect: ReactNS.EffectCallback, deps?: ReactNS.DependencyList) => void;
  useRef: <T>(initial: T) => ReactNS.MutableRefObject<T>;
}): (props: {
  text: string;
  url?: string;
  on: boolean;
  voiceState?: 'idle' | 'loading' | 'ready' | 'failed';
  /** 可点时的回调；工作状态气泡用它跳会话，缺省即不可点。 */
  onClick?: (e: ReactNS.MouseEvent<HTMLDivElement>) => void;
  /** 戳破回调：消失动画播完才调它；缺省即不可戳破。 */
  onPop?: () => void;
}) => ReactNode {
  const { h, useEffect, useRef, useState } = rt;
  injectBubbleCss();
  injectWhisperBubbleCss();

  return function WhisperBubble({
    text,
    url,
    on,
    onClick,
    onPop,
  }: {
    text: string;
    url?: string;
    on: boolean;
    onClick?: (e: ReactNS.MouseEvent<HTMLDivElement>) => void;
    onPop?: () => void;
  }) {
    // 戳破中：内容仍挂着，只是正在播消失动画；动画走完才由 onPop 收掉气泡。
    const [popping, setPopping] = useState(false);
    const popTimerRef = useRef<number | null>(null);
    // 换台词要撤销未到点的收起：上一条的计时不该收掉新台词。
    useEffect(() => {
      if (popTimerRef.current !== null) {
        window.clearTimeout(popTimerRef.current);
        popTimerRef.current = null;
      }
      setPopping(false);
    }, [text]);
    // 卸载时同理：卸载后再调 onPop 会对着已销毁的组件写状态。
    useEffect(
      () => () => {
        if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
      },
      [],
    );

    const rows = whisperBubbleView({ ok: true, text, ts: 0 });
    const href = String(url ?? '').trim();
    // 说话气泡只渲染文本行（无图片时）；有图片时图片在文本上方。
    const textNodes = rows.map((r, i) => h('div', { key: i, children: r.text }));
    const body = href ? [h('img', { key: 'img', className: BUBBLE_IMG_CLASS, src: href, alt: href }), ...textNodes] : textNodes;
    // 两种可点语义共用命中样式：跳会话（工作气泡）与戳破（说话气泡）。
    const interactive = onPop !== undefined || onClick !== undefined;
    return h('div', {
      className:
        'dsh-pet-bubble dsh-pet-whisper' +
        (href ? ' ' + BUBBLE_HAS_IMG_CLASS : '') +
        (on ? ' is-on' : '') +
        (interactive ? ' is-clickable' : '') +
        (popping ? ' is-popping' : ''),
      // 点在气泡上不能漏到底下的宠物本体：那里是拖拽与「摸一下」的命中区。
      onClick: !interactive
        ? undefined
        : (e: ReactNS.MouseEvent<HTMLDivElement>) => {
            e.stopPropagation();
            if (popping) return; // 动画期间不重复触发
            if (onPop === undefined) {
              onClick?.(e);
              return;
            }
            setPopping(true);
            popTimerRef.current = window.setTimeout(() => {
              popTimerRef.current = null;
              onPop();
            }, WHISPER_POP_MS);
          },
      children: body,
    });
  };
}
