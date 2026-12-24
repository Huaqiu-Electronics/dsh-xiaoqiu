/**
 * 快捷键卡：把键分成两组——宠物自己的悬停键，与 DSH 分发的全局快捷键。
 *
 * 悬停键是插件自己的监听，直接读各模块常量；全局快捷键的键位可以被用户改绑，
 * 必须问 DSH 要当前值——否则改完绑，这张卡还在念默认组合。
 * 分组不是排版偏好：两组键由不同代码派发、生效条件也不同（悬停 vs 页面任意位置），
 * 混在一张表里读者分不清按了没反应是哪种原因。
 * 与页尾其它参考卡一样默认收起；纯展示，开合态只活在组件里。
 * @module dsh-pet/src/client/settings/shortcuts-card
 */
import type { FunctionComponent } from 'react';
import { SLEEP_HOTKEY_HINT } from '../../shared/sleep-hotkey.ts';
import type { ShortcutHost } from '../app-shortcut.ts';
import type { SettingsRuntime } from './runtime.ts';
import { makeUiKit } from './ui.ts';

/** 折叠正文的 id：与标题按钮的 `aria-controls` 成对。 */
const BODY_ID = 'pet-cfg-shortcuts';

/**
 * 造快捷键卡。
 *
 * @param rt - 注入的 react 能力与翻译函数。
 * @param _ctx - 客户端上下文（保留接口兼容）。
 * @returns 卡片组件。
 */
export function makeShortcutsCard(rt: SettingsRuntime, _ctx?: ShortcutHost): FunctionComponent {
  const { h, t, useState } = rt;
  const { foldCard } = makeUiKit({ h, t });

  return function ShortcutsCard() {
    const [open, setOpen] = useState(false);
    /** 一行：左边动作名，右边键帽。 */
    const row = (label: string, keys: string) =>
      h('div', {
        className: 'dsh-pet-cfg__field',
        children: [
          h('span', { key: 'l', className: 'dsh-pet-cfg__flabel', children: t(label) }),
          h('span', { key: 'v', className: 'dsh-pet-cfg__note', children: keys }),
        ],
      });

    return foldCard({
      id: BODY_ID,
      title: t('shortcutCardTitle'),
      hint: t('shortcutCardHint'),
      body: [
        h('p', { key: 'petTitle', className: 'dsh-pet-cfg__cardTitle', children: t('shortcutGroupPet') }),
        h('p', { key: 'petHint', className: 'dsh-pet-cfg__note', children: t('shortcutGroupPetHint') }),
        h('div', {
          key: 'petRows',
          className: 'dsh-pet-cfg__grid2',
          children: [
            row('shortcutRowSleep', SLEEP_HOTKEY_HINT),
          ],
        }),
      ],
      open,
      onToggle: () => setOpen(!open),
    });
  };
}
