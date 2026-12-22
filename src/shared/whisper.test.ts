/**
 * 碎碎念共享契约测试 —— 钉住两端共用的气泡图片渲染与视图语义：
 * - createBubbleImageFromUrl 地址缺失/空白/非字符串 → 不产出节点（纯文本气泡）；
 * - 图片节点与样式由本模块统一提供，浏览器 React 壳与桌面 DOM 壳各引用同一常量。
 *
 * 跑法：node --experimental-strip-types --test src/shared/whisper.test.ts
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  BUBBLE_HAS_IMG_CLASS,
  BUBBLE_IMG_CLASS,
  WHISPER_BUBBLE_CSS,
  createBubbleImageFromUrl,
  whisperBubbleView,
} from './whisper.ts';

describe('whisperBubbleView —— 气泡行数据', () => {
  test('成功：一句话单行', () => {
    assert.deepEqual(whisperBubbleView({ ok: true, text: '你好', ts: 0 }), [{ role: 'label', text: '你好' }]);
  });

  test('缺少模型 / 生成失败：显式文案', () => {
    assert.match(whisperBubbleView({ ok: false, reason: 'provider-missing' })[0].text, /未配置模型/);
    assert.match(whisperBubbleView({ ok: false, reason: 'generate-error', message: '超时' })[0].text, /超时/);
  });
});

describe('createBubbleImageFromUrl —— 两端共用的气泡图片节点', () => {
  /** 最小 DOM 桩：共用函数只用到 document.createElement（Node 里没有 DOM） */
  function stubDocument(): { created: { tag: string; props: Record<string, string> }[]; restore: () => void } {
    const created: { tag: string; props: Record<string, string> }[] = [];
    const g = globalThis as { document?: unknown };
    const prev = g.document;
    g.document = {
      createElement(tag: string) {
        const rec = { tag, props: {} as Record<string, string> };
        created.push(rec);
        return {
          dataset: {} as Record<string, string>,
          textContent: '',
          set className(v: string) {
            rec.props.className = v;
          },
          set src(v: string) {
            rec.props.src = v;
          },
          set alt(v: string) {
            rec.props.alt = v;
          },
        };
      },
      querySelector: () => null, // 视为未注入过样式 → 走注入分支
      head: { appendChild: () => {} },
    };
    return {
      created,
      restore: () => {
        g.document = prev;
      },
    };
  }

  test('地址缺失/空白 → null（调用方据此走纯文本路径）', () => {
    for (const v of [undefined, '', '   ']) {
      assert.equal(createBubbleImageFromUrl(v), null);
    }
  });

  test('有地址 → 产出 img，class/src/alt 齐全', () => {
    const doc = stubDocument();
    try {
      createBubbleImageFromUrl('https://cdn.example.com/拒绝换壁纸.png');
      assert.equal(doc.created.filter((c) => c.tag === 'img').length, 1);
      const img = doc.created.find((c) => c.tag === 'img');
      assert.equal(img?.props.className, BUBBLE_IMG_CLASS);
      assert.equal(img?.props.src, 'https://cdn.example.com/拒绝换壁纸.png');
      assert.equal(img?.props.alt, '');
    } finally {
      doc.restore();
    }
  });

  test('两端选择器/变量都写在 shared 里（避免浏览器与桌面各写一份走样）', () => {
    assert.ok(WHISPER_BUBBLE_CSS.includes('.' + BUBBLE_IMG_CLASS));
    assert.ok(WHISPER_BUBBLE_CSS.includes('.' + BUBBLE_HAS_IMG_CLASS));
    // 尺寸同时兼容两端变量名：浏览器 --dsh-pet-size、桌面 --pet-size
    assert.ok(WHISPER_BUBBLE_CSS.includes('--dsh-pet-size'));
    assert.ok(WHISPER_BUBBLE_CSS.includes('--pet-size'));
  });
});
