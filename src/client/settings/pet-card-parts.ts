/**
 * 宠物卡的子部件：头像格与「身份」字段组（名字 / 大小滑杆 / 显示开关）。
 *
 * 从 pet-card 拆出来的唯一原因是那张卡超长；这些部件只被它使用，不与别处共享。
 * 字段补丁的形状定义在这里——补丁就是这些控件产生的。
 * @module dsh-pet/src/client/settings/pet-card-parts
 */
import type { ChangeEvent } from 'react';
import type { Pet } from '../../shared/types.ts';
import { PET_DISPLAYS } from '../../shared/config.ts';
import type { SettingsRuntime } from './runtime.ts';
import { INPUT_CLASS, makeUiKit } from './ui.ts';
import { SIZE_MAX, SIZE_MIN, SIZE_STEP } from '../../shared/pet-size.ts';

/** 宠物字段补丁：`position` 只带要改的子字段，其余字段走顶层。 */
export type PetPatch = Partial<Omit<Pet, 'position'>> & { position?: Partial<Pet['position']> };

/** 字段类部件的输入。 */
export interface PetFieldsProps {
  /** 当前选中的宠物（字段值的唯一来源）。 */
  readonly pet: Pet;
  /** 保存中或配置未就绪：全部控件禁用。 */
  readonly busy: boolean;
  /** 回传字段补丁。 */
  readonly onChange: (patch: PetPatch) => void;
}

/** 头像格的输入。 */
export interface PetAvatarCellProps {
  /** 预览地址（已带破缓存版本号）。 */
  readonly avatarSrc: string;
  /** 头像正在上传：遮罩常显且文件框禁用。 */
  readonly avatarBusy: boolean;
  /** 表单整体忙：同样禁用文件框。 */
  readonly busy: boolean;
  /** 选中新头像；`undefined` = 内置条目，只显示图、不可点。 */
  readonly onAvatar: ((file: File) => void) | undefined;
}

/**
 * 造头像格：可换时整块就是按钮（悬浮出遮罩、点它开文件框），内置条目只有图。
 *
 * @param rt - 注入的节点工厂与翻译。
 * @returns 头像格组件。
 */
export function makePetAvatarCell(rt: Pick<SettingsRuntime, 'h' | 't'>) {
  const { h, t } = rt;
  // 说明走页面自己的气泡层（data-tip），不用原生 title：title 会另起一个不可控的浏览器浮框。
  const { tip } = makeUiKit({ h, t });

  /** 头像图：两条分支共用同一份属性。 */
  const image = (src: string) =>
    h('img', { className: 'dsh-pet-cfg__avatarImg', src, alt: t('avatarLabel'), loading: 'lazy' });

  return function PetAvatarCell(props: PetAvatarCellProps) {
    if (props.onAvatar === undefined) {
      return h('div', { className: 'dsh-pet-cfg__avatarCol', children: image(props.avatarSrc) });
    }
    return h('div', {
      className: 'dsh-pet-cfg__avatarCol',
      children: h('div', {
        className: 'dsh-pet-cfg__avatarPick',
        ...tip(t('avatarHint')),
        children: [
          image(props.avatarSrc),
          h('span', {
            key: 'mask',
            className: 'dsh-pet-cfg__avatarMask' + (props.avatarBusy ? ' is-busy' : ''),
            children: props.avatarBusy ? t('avatarUploading') : t('avatarChange'),
          }),
          h('input', {
            key: 'file',
            className: 'dsh-pet-cfg__file',
            type: 'file',
            accept: 'image/png,image/jpeg,image/webp,image/gif',
            disabled: props.avatarBusy || props.busy,
            'aria-label': t('avatarUpload'),
            onChange: (e: ChangeEvent<HTMLInputElement>) => {
              const file = e.target.files?.[0];
              if (file !== undefined) props.onAvatar?.(file);
              e.target.value = '';
            },
          }),
        ],
      }),
    });
  };
}

/**
 * 造宠物卡顶部醒目的「显示 / 隐藏」状态条：状态灯 + 当前状态 + 两个大按钮。
 * 显示与隐藏是高频操作，不再塞进普通下拉里；切换只改顶层 `display`（both / none）。
 *
 * @param rt - 注入的 react 能力与翻译。
 * @returns 显示状态条组件。
 */
export function makePetVisibilityBar(rt: SettingsRuntime) {
  const { h, t } = rt;
  const { q } = makeUiKit({ h, t });

  return function PetVisibilityBar(props: PetFieldsProps) {
    const shown = props.pet.display !== 'none';
    return h('div', {
      className: 'dsh-pet-cfg__visibility' + (shown ? ' is-shown' : ' is-hidden'),
      children: [
        h('div', {
          key: 'info',
          className: 'dsh-pet-cfg__visInfo',
          children: [
            h('span', { key: 'dot', className: 'dsh-pet-cfg__visDot', 'aria-hidden': 'true' }),
            h('div', {
              key: 'text',
              className: 'dsh-pet-cfg__visText',
              children: [
                h('strong', { key: 'title', children: t('displayLabel') }),
                h('span', { key: 'state', children: t(shown ? 'visibilityOn' : 'visibilityOff') }),
              ],
            }),
            q(t('displayHint')),
          ],
        }),
        h('div', {
          key: 'seg',
          className: 'dsh-pet-cfg__visSeg',
          role: 'group',
          'aria-label': t('displayLabel'),
          children: PET_DISPLAYS.map((d) => {
            const visible = d === 'both';
            const active = visible === shown;
            return h('button', {
              key: d,
              type: 'button',
              className: 'dsh-pet-cfg__visBtn'
                + (active ? (visible ? ' is-on' : ' is-off') : ''),
              disabled: props.busy,
              'aria-pressed': active,
              onClick: () => {
                if (!active) props.onChange({ display: d });
              },
              children: t('display.' + d),
            });
          }),
        }),
      ],
    });
  };
}

/** 「设为展示」状态条的输入。 */
export interface PetActiveBarProps {
  /** 当前选中的宠物 id。 */
  readonly petId: string;
  /** 当前真正在桌面展示的宠物 id（main 顶层 activePetId）。 */
  readonly activePetId: string;
  /** 保存中或配置未就绪：按钮禁用。 */
  readonly busy: boolean;
  /** 把展示角色切到本宠物（改动后由外壳自动保存并实时重建桌面窗口）。 */
  readonly onSetActive: () => void;
}

/**
 * 造「设为展示」状态条：多角色一次只展示一只。
 * 当前展示者显示「正在展示」绿色灯条；其余角色显示一个「设为展示」按钮，点即切换。
 * 与「显示 / 隐藏」条并列：那条控制本宠物是否参与，这条控制多只里到底展示谁。
 *
 * @param rt - 注入的 react 能力与翻译。
 * @returns 设为展示状态条组件。
 */
export function makePetActiveBar(rt: SettingsRuntime) {
  const { h, t } = rt;
  return function PetActiveBar(props: PetActiveBarProps) {
    const isActive = props.petId === props.activePetId;
    return h('div', {
      className: 'dsh-pet-cfg__visibility' + (isActive ? ' is-shown' : ' is-hidden'),
      children: [
        h('div', {
          key: 'info',
          className: 'dsh-pet-cfg__visInfo',
          children: [
            h('span', { key: 'dot', className: 'dsh-pet-cfg__visDot', 'aria-hidden': 'true' }),
            h('div', {
              key: 'text',
              className: 'dsh-pet-cfg__visText',
              children: [
                h('strong', { key: 'title', children: t('activePetLabel') }),
                h('span', {
                  key: 'state',
                  children: isActive ? t('activePetOn') : t('activePetOff'),
                }),
              ],
            }),
          ],
        }),
        isActive
          ? null
          : h('button', {
              key: 'set',
              type: 'button',
              disabled: props.busy,
              className: 'dsh-pet-cfg__visBtn is-on',
              onClick: props.onSetActive,
              children: t('activePetSetBtn'),
            }),
      ],
    });
  };
}

/**
 * 造「名字 / 大小」两格；显示开关独立成上方状态条。
 *
 * @param rt - 注入的 react 能力与翻译。
 * @returns 身份字段组件。
 */
export function makePetIdentityFields(rt: SettingsRuntime) {
  const { h, t } = rt;
  const { field } = makeUiKit({ h, t });

  /** 大小滑杆：限制在 SIZE_MIN..SIZE_MAX，步长 SIZE_STEP，当前值直接显示在字段名后。 */
  const sizeSlider = (value: number, disabled: boolean, setter: (v: number) => void) =>
    h('input', {
      type: 'range',
      className: 'dsh-pet-cfg__range',
      min: String(SIZE_MIN),
      max: String(SIZE_MAX),
      step: String(SIZE_STEP),
      value: String(value),
      disabled,
      'aria-label': t('sizeLabel'),
      onChange: (e: ChangeEvent<HTMLInputElement>) => setter(Number(e.target.value)),
    });

  /** 三格各自成函数：都只读 props，拼在一起才是组件。 */
  const cells = (props: PetFieldsProps) => {
    const { pet, busy, onChange } = props;
    return [
      field(
        t('nameLabel'),
        h('input', {
          type: 'text',
          className: INPUT_CLASS,
          value: String(pet.name ?? ''),
          disabled: busy,
          maxLength: 50,
          onChange: (e: ChangeEvent<HTMLInputElement>) => onChange({ name: e.target.value }),
        }),
        t('nameHint'),
      ),
      field(
        t('sizeLabel') + '  ' + pet.size + 'px',
        sizeSlider(pet.size, busy, (v) => onChange({ size: v })),
        t('sizeHint'),
      ),
    ];
  };

  return function PetIdentityFields(props: PetFieldsProps) {
    return h('div', { className: 'dsh-pet-cfg__grid2', children: cells(props) });
  };
}
