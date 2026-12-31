/**
 * 选中宠物的配置卡：顶部醒目「显示 / 隐藏」状态条 + 头像、名字 / 大小滑杆。
 * 位置不在此设置，默认右下角、拖拽即记录。
 * 只保留常用项；屏幕宽度上限、工作状态联动、宠物固定等沿用配置默认值。
 * 只编辑 main 条目的实例字段：条目级字段由成品配置回落，卡里不出现也不回写；文件宠物永不进这张卡。
 * 纯展示 + 回调，状态全在设置页外壳；`onChange` 的补丁形状即提交形状的预览。
 * 头像格与两组字段在 ./pet-card-parts，本文件只做编排。
 * @module dsh-pet/src/client/settings/pet-card
 */
import type { FunctionComponent } from 'react';
import type { Pet } from '../../shared/types.ts';
import type { SettingsRuntime } from './runtime.ts';
import { makeUiKit } from './ui.ts';
import { makePetAvatarCell, makePetIdentityFields, makePetVisibilityBar, makePetActiveBar, type PetPatch } from './pet-card-parts.ts';

/** 宠物卡的全部输入。 */
export interface PetCardProps {
  /** 当前选中的宠物；`null` 表示列表为空。 */
  pet: Pet | null;
  /** 表单是否禁用（配置还没加载好）。 */
  busy: boolean;
  /** 当前真正在桌面展示的宠物 id（main 顶层 activePetId）；缺省 "main"。 */
  activePetId: string;
  /** 把展示角色切到本宠物（改动后由外壳自动保存并实时重建桌面窗口）。 */
  onSetActive: (id: string) => void;
  /** 头像预览地址（已带破缓存版本号）；没上传过时宿主回的是小秋全身立绘。 */
  avatarSrc: string;
  /** 头像正在上传：遮罩常显且文件框禁用。 */
  avatarBusy: boolean;
  /** 选中一张新头像；内置条目没有这个能力，传 undefined 时只显示预览、不可点。 */
  onAvatar?: (file: File) => void;
  /** 改选中宠物的字段（改动后由外壳自动保存）。 */
  onChange: (patch: PetPatch) => void;
  /** 删除当前宠物（先弹确认）；不传表示默认宠物不可删除。 */
  onRemove?: () => void;
}

/**
 * 造宠物配置卡。
 *
 * @param rt - 注入的 react 能力与翻译函数。
 * @returns 卡片组件。
 */
export function makePetCard(rt: SettingsRuntime): FunctionComponent<PetCardProps> {
  const { h, t } = rt;
  const { q } = makeUiKit({ h, t });
  // 部件工厂在装配时各调一次：组件类型跨渲染稳定，卡片重渲染不会重建它们。
  const AvatarCell = makePetAvatarCell(rt);
  const VisibilityBar = makePetVisibilityBar(rt);
  const ActiveBar = makePetActiveBar(rt);
  const IdentityFields = makePetIdentityFields(rt);

  return function PetCard(props: PetCardProps) {
    const { pet, busy } = props;
    if (pet === null) return h('p', { className: 'dsh-pet-cfg__note', children: t('emptyPets') });
    return h('div', {
      className: 'dsh-pet-cfg__card',
      children: [
        h('div', {
          className: 'dsh-pet-cfg__cardHead',
          children: [
            h('span', { key: 't', className: 'dsh-pet-cfg__cardTitle', children: t('petCardTitle') }),
            q(t('petCardHint')),
            // 删除按钮（默认小秋不传 onRemove，不显示）；自动保存反馈统一在页面底部显示一次。
            props.onRemove === undefined
              ? null
              : h('div', {
                  key: 'acts',
                  style: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px' },
                  children: h('button', {
                    type: 'button',
                    onClick: props.onRemove,
                    disabled: busy,
                    className: 'dsh-pet-cfg__btn is-danger is-sm',
                    children: t('remove'),
                  }),
                }),
          ],
        }),

        // 显示 / 隐藏单独成醒目一条，放在卡片最上面，一眼可见、一键切换。
        h(VisibilityBar, { pet, busy, onChange: props.onChange }),

        // 设为展示：多角色一次只展示一只；当前展示者亮绿灯，其余给「设为展示」按钮。
        h(ActiveBar, {
          petId: pet.id,
          activePetId: props.activePetId,
          busy,
          onSetActive: () => props.onSetActive(pet.id),
        }),

        // 顶部一行：头像作左列，右侧是名字 / 大小两格。
        h('div', {
          className: 'dsh-pet-cfg__topRow',
          children: [
            h(AvatarCell, {
              avatarSrc: props.avatarSrc,
              avatarBusy: props.avatarBusy,
              busy,
              onAvatar: props.onAvatar,
            }),
            h(IdentityFields, { pet, busy, onChange: props.onChange }),
          ],
        }),
      ],
    });
  };
}
