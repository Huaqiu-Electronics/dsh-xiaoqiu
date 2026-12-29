/**
 * 操作区：重置位置按钮，以及就地保存反馈（反馈只在有内容时出现，不占位）。
 * 配置改动自动保存，不再提供手动保存按钮。
 * @module dsh-pet/src/client/settings/actions
 */
import type { FunctionComponent } from 'react';
import type { SettingsRuntime } from './runtime.ts';
import { makeUiKit } from './ui.ts';

/** 一处反馈：文案与是否错误。 */
export interface Feedback {
  kind: 'ok' | 'err' | '';
  text: string;
}

/** 操作区的输入。 */
export interface ActionsProps {
  /** 配置未就绪时禁用重置位置。 */
  busy: boolean;
  /** 自动保存结果。 */
  msg: Feedback;
  /** 位置恢复默认右下角（清除拖拽记录）。 */
  onResetPosition: () => void;
}

/**
 * 造操作区。
 *
 * @param rt - 注入的 react 能力与翻译函数。
 * @returns 操作区组件。
 */
export function makeActions(rt: SettingsRuntime): FunctionComponent<ActionsProps> {
  const { h, t } = rt;
  const { tip } = makeUiKit({ h, t });

  return function Actions(props: ActionsProps) {
    const { busy, msg } = props;
    return h('div', {
      className: 'dsh-pet-cfg__actions',
      children: [
        h('button', {
          type: 'button',
          disabled: busy,
          onClick: props.onResetPosition,
          ...tip(t('resetPositionHint')),
          className: 'dsh-pet-cfg__btn',
          children: t('resetPosition'),
        }),
        msg.text
          ? h('span', {
              className: 'dsh-pet-cfg__msg' + (msg.kind === 'err' ? ' is-err' : ''),
              children: msg.text,
            })
          : null,
      ],
    });
  };
}
