/**
 * 宠物配置卡（src/client/settings/pet-card.ts）的契约测试。
 *
 * 三条契约：
 *   1. 选中宠物为空时只显示「暂无宠物」提示，不渲染半张表单；
 *   2. 每个控件都改自己那个字段：显示状态条 / 名字 / 大小滑杆走顶层（位置不再在设置页出现）；
 *   3. 表单忙时全部控件禁用，保存结果就近显示在卡片右上角。
 * 设置页已精简：屏幕宽度上限、工作状态联动、宠物固定不再出现在卡片上。
 *
 * 用假的 `h` 记录节点树（不引 jsdom）；显示状态条是卡片顶部的分段按钮，不依赖自绘下拉。
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { jsx } from 'react/jsx-runtime';

import { makePetCard } from './pet-card.ts';
import type { PetPatch } from './pet-card-parts.ts';
import { PET_DISPLAYS } from '../../shared/config.ts';
import { SIZE_MAX, SIZE_MIN, SIZE_STEP } from '../../shared/pet-size.ts';
import { ROUTE_PATH } from '../../shared/constants.ts';
import type { Pet } from '../../shared/types.ts';

interface Node {
  tag: unknown;
  props: Record<string, unknown>;
}

const h = ((tag: unknown, props: Record<string, unknown>) => ({ tag, props })) as unknown as typeof jsx;
/** 假 runtime：hook 只在组件体内被调用，这里只需能返回初值、能装 ref。 */
const rt = {
  h,
  t: (key: string) => key,
  useState: <T>(init: T) => [init, () => {}] as [T, (next: T) => void],
  useEffect: () => {},
  useRef: <T>(init: T) => ({ current: init }),
};
const PetCard = makePetCard(rt as never);

/** 摊平整棵树；函数组件（头像格 / 字段组）在这里被调用一次，等价于 React 渲染那一层。 */
function flatten(node: unknown): Node[] {
  if (node === null || node === undefined || typeof node === 'string') return [];
  if (Array.isArray(node)) return node.flatMap(flatten);
  const element = node as Node;
  if (typeof element.tag === 'function') {
    // 既保留组件节点本身（自绘下拉的 options 就挂在它 props 上），也展开它渲染出来的内容。
    return [element, ...flatten((element.tag as (props: Record<string, unknown>) => unknown)(element.props))];
  }
  return [element, ...flatten(element.props?.children)];
}

const pet = {
  id: 'pet-1',
  name: '小桌宠',
  size: 260,
  display: 'both',
  workStatusEnabled: true,
  fixedEnabled: false,
  position: { corner: 'bottom-left', marginX: 40, marginY: 60 },
} as unknown as Pet;

/** 按标签 + 值找控件，避免依赖节点顺序。 */
function control(tree: unknown, tag: string, match: (props: Record<string, unknown>) => boolean): Node {
  const found = flatten(tree).find((node) => node.tag === tag && match(node.props));
  assert.ok(found, `没找到满足条件的 ${tag}`);
  return found;
}

/** 显示状态条里的「显示 / 隐藏」两个大按钮（排除 ActiveBar 的「设为展示」按钮）。 */
function visibilityButtons(tree: unknown): Node[] {
  return flatten(tree).filter((node) => node.tag === 'button'
    && String(node.props.className).includes('dsh-pet-cfg__visBtn')
    && node.props.children !== 'activePetSetBtn');
}

/** 找显示状态条本身，断言当前状态样式。 */
function visibilityBar(tree: unknown): Node {
  const found = flatten(tree).find((node) => String(node.props.className).includes('dsh-pet-cfg__visibility'));
  assert.ok(found, '应当渲染醒目的显示状态条');
  return found;
}

const render = (onChange: (patch: PetPatch) => void, extra: Record<string, unknown> = {}) =>
  PetCard({ pet, busy: false, onChange, ...extra } as never);

describe('PetCard —— 宠物配置卡', () => {
  test('不传 onRemove（默认小秋）→ 不渲染删除按钮', () => {
    const tree = render(() => {});
    assert.equal(
      flatten(tree).some((node) => node.tag === 'button' && String(node.props.className).includes('is-danger')),
      false,
      '默认宠物不能删除，删除按钮不应出现',
    );
  });

  test('改动自动保存：卡片上不再渲染保存按钮', () => {
    const tree = render(() => {});
    assert.equal(
      flatten(tree).some((node) => node.tag === 'button' && String(node.props.className).includes('is-primary')),
      false,
      '不应出现手动保存按钮',
    );
  });

  test('没有选中宠物：只给「暂无宠物」提示', () => {
    const tree = PetCard({
      pet: null,
      busy: false,
      onChange: () => {},
      onRemove: () => {},
    } as never);
    assert.equal(flatten(tree).length, 1);
    assert.equal(flatten(tree)[0].props.children, 'emptyPets');
  });

  test('名字与大小走顶层字段；大小是有上下限的滑杆', () => {
    const patches: PetPatch[] = [];
    const tree = render((patch) => patches.push(patch));
    const name = control(tree, 'input', (props) => props.value === '小桌宠');
    (name.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: '新名字' } });
    const size = control(tree, 'input', (props) => props.type === 'range');
    assert.equal(size.props.min, String(SIZE_MIN));
    assert.equal(size.props.max, String(SIZE_MAX));
    assert.equal(size.props.step, String(SIZE_STEP));
    assert.equal(size.props.value, '260');
    (size.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: '300' } });
    assert.deepEqual(patches, [{ name: '新名字' }, { size: 300 }]);
  });

  test('显示 / 隐藏：卡片顶部状态条给两个大按钮，点击改的是顶层 display', () => {
    const patches: PetPatch[] = [];
    const tree = render((patch) => patches.push(patch));
    assert.ok(String(visibilityBar(tree).props.className).includes('is-shown'));
    const buttons = visibilityButtons(tree);
    assert.deepEqual(
      buttons.map((button) => button.props.children),
      PET_DISPLAYS.map((d) => 'display.' + d),
      '按钮按 PET_DISPLAYS 顺序给「显示 / 隐藏」，文案由 t 提供',
    );
    assert.equal(buttons[0].props['aria-pressed'], true);
    assert.equal(buttons[1].props['aria-pressed'], false);
    (buttons[1].props.onClick as () => void)();
    assert.deepEqual(patches, [{ display: 'none' }], '点「隐藏」回传 display: none');

    const hidden = render((patch) => patches.push(patch), { pet: { ...pet, display: 'none' } });
    assert.ok(String(visibilityBar(hidden).props.className).includes('is-hidden'));
    const hiddenButtons = visibilityButtons(hidden);
    assert.equal(hiddenButtons[0].props['aria-pressed'], false);
    assert.equal(hiddenButtons[1].props['aria-pressed'], true);
    (hiddenButtons[0].props.onClick as () => void)();
    assert.deepEqual(patches[1], { display: 'both' }, '点「显示」回传 display: both');
  });

  test('位置项不出现在卡片上：默认右下角 + 拖拽记录', () => {
    const tree = render(() => {});
    assert.equal(
      flatten(tree).filter((node) => node.props.className === undefined ? false : String(node.props.className).includes('dsh-pet-cfg__grid3')).length,
      0,
      '角落 / 偏移三格不再渲染',
    );
    assert.equal(
      flatten(tree).some((node) => Array.isArray(node.props.options)
        && (node.props.options as { id: string }[]).some((option) => option.id === 'bottom-left')),
      false,
      '不该再出现角落下拉',
    );
  });

  test('忙时全部控件禁用', () => {
    const tree = PetCard({
      pet,
      busy: true,
      onChange: () => {},
      onRemove: () => {},
    } as never);
    const controls = flatten(tree).filter((node) => node.tag === 'input');
    assert.ok(controls.length > 0);
    for (const node of controls) assert.equal(node.props.disabled, true, `${node.tag} 应被禁用`);
    const buttons = visibilityButtons(tree);
    assert.equal(buttons.length, 2, '显示 / 隐藏两个按钮都在');
    for (const node of buttons) assert.equal(node.props.disabled, true, '显示状态条按钮应被禁用');
    assert.equal(
      flatten(tree).find((node) => node.tag === 'button' && String(node.props.className).includes('is-danger'))?.props.disabled,
      true,
      '删除按钮应被禁用',
    );
    // ActiveBar 的「设为展示」按钮忙时也要禁用。
    const setActiveBtn = flatten(tree).find((node) => node.tag === 'button' && node.props.children === 'activePetSetBtn');
    assert.equal(setActiveBtn?.props.disabled, true, '设为展示按钮忙时应被禁用');
  });
});

describe('PetCard —— 头像上传', () => {
  /** 头像文件选择框。 */
  const fileInput = (tree: unknown): Node => {
    const found = flatten(tree).find((node) => node.tag === 'input' && node.props.type === 'file');
    assert.ok(found, '应当渲染头像选择框');
    return found;
  };

  test('预览用传入的地址，选择框只收四种图片', () => {
    const tree = render(() => {}, { avatarSrc: ROUTE_PATH + '/logo?root=cat&v=1', onAvatar: () => {} });
    const img = flatten(tree).find((node) => node.tag === 'img' && String(node.props.className).includes('avatarImg'));
    assert.ok(img, '应当渲染头像预览图');
    assert.equal(img.props.src, ROUTE_PATH + '/logo?root=cat&v=1');
    const file = fileInput(tree);
    assert.equal(file.props.accept, 'image/png,image/jpeg,image/webp,image/gif');
    assert.equal(file.props.disabled, false);
  });

  test('不传 onAvatar（内置条目）→ 只有预览，没有上传入口', () => {
    const tree = render(() => {}, { avatarSrc: ROUTE_PATH + '/logo?root=main&v=1' });
    const img = flatten(tree).find((node) => node.tag === 'img' && String(node.props.className).includes('avatarImg'));
    assert.ok(img, '预览仍然要显示');
    assert.equal(
      flatten(tree).some((node) => node.tag === 'input' && node.props.type === 'file'),
      false,
      '内置条目不该出现文件选择框',
    );
  });

  test('选中文件后回传 onAvatar，并清空 input 以便重选同一张', () => {
    const picked: File[] = [];
    const tree = render(() => {}, { onAvatar: (file: File) => picked.push(file) });
    const file = fileInput(tree);
    const chosen = { name: 'a.png' } as File;
    const target = { files: [chosen], value: 'C:\\fakepath\\a.png' };
    (file.props.onChange as (e: { target: typeof target }) => void)({ target });
    assert.deepEqual(picked, [chosen]);
    assert.equal(target.value, '', '清空后同一个文件才能再次触发 change');
  });

  test('可换时：悬浮遮罩文案是「更换」，点击区域就是头像本身', () => {
    const tree = render(() => {}, { onAvatar: () => {} });
    const mask = flatten(tree).find((node) => String(node.props.className).includes('avatarMask'));
    assert.ok(mask, '应当渲染悬浮遮罩');
    assert.equal(mask.props.children, 'avatarChange');
    // 遮罩与文件框都在同一个可点容器里：没有独立的上传按钮
    const pick = flatten(tree).find((node) => String(node.props.className).includes('avatarPick'));
    assert.ok(pick, '头像本身应当是可点区域');
    assert.equal(
      flatten(tree).some((node) => node.tag === 'button' && String(node.props.children).includes('avatarUpload')),
      false,
      '不该再有独立的上传按钮',
    );
  });

  test('上传中：遮罩换文案且选择框禁用', () => {
    const tree = render(() => {}, { avatarBusy: true, onAvatar: () => {} });
    const mask = flatten(tree).find((node) => String(node.props.className).includes('avatarMask'));
    assert.ok(mask, '应当渲染悬浮遮罩');
    assert.equal(mask.props.children, 'avatarUploading');
    assert.equal(fileInput(tree).props.disabled, true);
  });

  test('悬浮说明走 data-tip，不用原生 title', () => {
    const tree = render(() => {}, { onAvatar: () => {} });
    const pick = flatten(tree).find((node) => String(node.props.className).includes('avatarPick'));
    assert.ok(pick, '头像应当是可点区域');
    // 页面统一用 data-tip + ./tip-layer 摆位；title 会另起一个不可控的浏览器浮框。
    assert.equal(pick.props['data-tip'], 'avatarHint');
    assert.equal(pick.props.title, undefined);
  });
});
