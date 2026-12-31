/**
 * 「桌宠配置」设置页（`settings.section` 插槽，id 为 pet-config）：编辑 main 条目的宠物列表与全局默认值。
 * 本文件是装配根：持有表单状态、串起加载与写盘、把卡片拼成一页；卡片、字典、样式与 HTTP 都在 `settings/` 里。
 * 只读成品配置里可编辑的 main 条目，不自行拼条目级字段；文件宠物永不回写。
 * 保存与同步都全量写用户层，再把宿主返回的成品交给容器重渲染——两条路都无需刷新页面。
 * @module dsh-pet/src/client/settings
 */
import { avatarUrl } from '../shared/avatar.ts';
import { DEFAULT_FONT } from '../shared/fonts.ts';
import { DEFAULT_PHYSICS } from '../shared/physics.ts';
import type { FontConfig, PhysicsParams, Weights } from '../shared/types.ts';
import type { FunctionComponent } from 'react';
import { requestNotificationPermission } from './notify.ts';
import { injectSettingsCss } from './settings/css.ts';
import { type Feedback, makeActions } from './settings/actions.ts';
import { petBridge } from './settings/bridge.ts';
import { isDefaultPet } from './settings/use-pet-list.ts';
import { clearCustomPos } from './pet/position-store.ts';
import { DEFAULT_POSITION } from '../shared/config.ts';
import { type MergedConfig, readConfigEntries, readMainConfig, resetPetPosition, type SaveFields } from './settings/config/index.ts';
import type { SaveOptions } from './settings/config/write-flow.ts';
import type { PetPatch } from './settings/pet-card-parts.ts';
import { type DialogState, makeDialog } from './settings/dialog.ts';
import { makeFontCard } from './settings/font-card.ts';
import { makeGlobalCard, type GlobalFlagKey, type GlobalFlags } from './settings/global-card.ts';
import { makeLoadStatus } from './settings/load-status.ts';
import { makeKindTabs } from './settings/kind-tabs.ts';
import { makePetCard } from './settings/pet-card.ts';
import { uploadPetAvatar } from './settings/avatar-upload.ts';
import { makePetTabs } from './settings/pet-tabs.ts';
import { createWriteFlow } from './settings/config/index.ts';
import { createDefaults } from './settings/defaults.ts';
import { attachTipLayer } from './settings/tip-layer.ts';
import type { SettingsRuntime } from './settings/runtime.ts';
import { useConfigLoad } from './settings/config/index.ts';
import { usePetList } from './settings/use-pet-list.ts';
import { useRemoteData } from './settings/use-remote-data.ts';
import { makeUiKit } from './settings/ui.ts';
import { DEFAULT_WEIGHTS } from '../shared/weights.ts';

// 自动保存防抖：滑杆连续拖动或快速切换只落盘一次，松手后再写。
const AUTO_SAVE_DELAY = 350;

// 字典与桥的真源都在 settings/ 里：宿主的 locale 注册、容器与测试夹具都经这里取，不各自深路径引用。
export { dicts, NS } from './settings/locales/index.ts';
export type { Key } from './settings/locales/index.ts';
export { petBridge };

/**
 * 制造「桌宠配置」设置页组件。
 * 浏览器半侧是 `__ModuleLoader__` 单文件形态，react 能力只能由宿主在运行时注入，
 * 因此以工厂接收依赖，造出组件后再注册进设置页插槽。
 * @param rt - 运行时注入的依赖：`h`、hooks 与翻译函数 `t`。
 * @returns 设置页组件；`close` 由设置页外壳提供，本页未使用。
 */
export function makePetConfigSection(rt: SettingsRuntime): FunctionComponent<{ close?: () => void }> {
  const { h, useState, useEffect, useRef, useCallback, t } = rt;

  // 样式注入幂等，重复渲染不会重复插入。
  injectSettingsCss();

  const { q } = makeUiKit({ h, t });

  // 卡片在 settings/ 里各自成文件，这里只造一次实例：组件类型必须跨渲染稳定。
  const PetTabs = makePetTabs({ h, t });
  const KindTabs = makeKindTabs({ h, t });
  const PetCard = makePetCard(rt);
  const GlobalCard = makeGlobalCard(rt);
  const FontCard = makeFontCard(rt);
  const Actions = makeActions(rt);
  const SettingsDialog = makeDialog(rt);
  const LoadStatus = makeLoadStatus({ h, t });
  // 「恢复默认」用的内置默认值：编译期没有第二份，装配时向宿主取一次。
  const useDefaults = createDefaults({ useState, useEffect });

  return function PetConfigSection() {
    const [saving, setBusy] = useState(false);
    const [msg, setMsg] = useState<Feedback>({ kind: '', text: '' });
    // 确认 / 提示弹窗：remove 删除宠物、lastOne 只剩一只删不了、corrupt 用户配置已损坏。
    const [dialog, setDialog] = useState<DialogState>(null);
    // 宠物列表的增删改与选中项都在 settings/use-pet-list.ts：列表覆盖全部条目（main + 文件宠物）。
    const {
      pets,
      mainPets,
      kinds,
      kind,
      visiblePets,
      selId,
      select,
      selectKind,
      update,
      add,
      requestRemove,
      remove,
      replace,
      packWrites,
    } = usePetList(rt, setDialog);
    // 一次性拉取的宿主数据：落盘位置（两张路径卡）。
    const { paths } = useRemoteData(rt);
    // 内置默认值：读不到就是 null，卡片据此禁用「恢复默认」。
    const defaults = useDefaults();

    // 说明气泡：挂 body 摆位（伪元素会被窗口边缘与滚动容器裁掉），随页面卸载一起拆。
    useEffect(() => attachTipLayer(), []);

    // 系统通知总开关：与其余全局开关同构，切换只改本地状态、改动后自动保存。
    // 不做即时写入：PUT /config 会重启桌面 Helper，全部桌面宠物窗口重建（拖拽落点清空、宠物跳回角落）。
    // 引擎重读放在保存成功后（persist 里调 reloadNotifications），保存后即时生效、无需刷新。
    const [notifyEnabled, setNotifyEnabled] = useState(true);
    // 前台聚焦时也提醒：默认关（维持「不打扰」），与通知开关相邻，改动后自动保存。
    const [notifyWhenFocused, setNotifyWhenFocused] = useState(false);
    // 点击音效开关：同通知开关，改动后自动保存；初值 true 是内置默认，加载效应会用成品值覆盖。
    const [clickSound, setClickSound] = useState(true);
    // 悬浮显示名字（全局）：缺键按显示处理，改动后自动保存；初值 true 是内置默认。
    const [nameTooltip, setNameTooltip] = useState(true);
    // 自动化任务静默（全局）：定时任务投递开启的轮次不写状态、不弹通知；手动轮不受影响。
    const [automationSilent, setAutomationSilent] = useState(false);
    // 一级右键菜单的选显与顺序（条目级）：空数组 = 默认，改动后自动保存。
    const [menu, setMenu] = useState<readonly string[]>([]);
    // 抛掷锁定开关（全局）：切换只改本地状态，改动后自动保存。
    const [confineScreen, setConfineScreen] = useState(false);
    // 系统托盘开关（全局）：改动后自动保存；宿主半侧据此决定建不建托盘、没桌面宠物时还值不值得常驻 Helper。
    const [trayEnabled, setTrayEnabled] = useState(true);
    // 当前展示的宠物 id（多角色单选）：一次只展示一只；改动即自动保存并实时重建桌面窗口。
    // 缺省 "main" = 大白；用户初次未设置时回落这一项。空串 = 回落 main 第一只实例。
    const [activePetId, setActivePetId] = useState('main');
    // 物理参数（全局）：只改本地状态，改动后自动保存；初值仅占位，成品加载成功后才允许编辑与保存。
    const [physics, setPhysics] = useState<PhysicsParams>({ ...DEFAULT_PHYSICS });
    // 字体（全局默认）：与 physics 同一套语义；初值仅占位，成品加载成功后才允许编辑与保存。
    const [font, setFont] = useState<FontConfig>({ ...DEFAULT_FONT });
    // 动作频率权重（main 条目）：三项合计 ≤ 100，随机动作是余量；改动后自动保存。
    const [weights, setWeights] = useState<Weights>({ ...DEFAULT_WEIGHTS });
    // 头像预览的破缓存版本号：上传成功后换一个，预览才会重新取图（同一 URL 会被浏览器记住）。
    const [avatarVersion, setAvatarVersion] = useState(Date.now());
    // 头像上传中：按钮禁用并换文案，与「保存」的 busy 分开——上传不写配置。
    const [avatarBusy, setAvatarBusy] = useState(false);

    // 首次读取与恢复默认必须更新同一组控件，避免下一次保存回写过期值。
    const applyConfig = useCallback(
      (merged: MergedConfig) => {
        // 条目列表与全局字段各取一份：前者给标签条与保存时的写回计划，后者给全局卡片。
        const entries = readConfigEntries(merged);
        const patch = readMainConfig(merged);
        if (entries === null || patch === null) throw new Error('Invalid config response');
        replace(entries);
        if (patch.notificationsEnabled !== undefined) setNotifyEnabled(patch.notificationsEnabled);
        if (patch.notifyWhenFocused !== undefined) setNotifyWhenFocused(patch.notifyWhenFocused);
        if (patch.clickSoundEnabled !== undefined) setClickSound(patch.clickSoundEnabled);
        if (patch.nameTooltipEnabled !== undefined) setNameTooltip(patch.nameTooltipEnabled);
        if (patch.automationSilent !== undefined) setAutomationSilent(patch.automationSilent);
        if (patch.menu !== undefined) setMenu(patch.menu);
        if (patch.confineToScreen !== undefined) setConfineScreen(patch.confineToScreen);
        if (patch.trayEnabled !== undefined) setTrayEnabled(patch.trayEnabled);
        if (patch.activePetId !== undefined) setActivePetId(patch.activePetId);
        if (patch.physics !== undefined) setPhysics(patch.physics);
        if (patch.font !== undefined) setFont(patch.font);
        if (patch.animationWeights !== undefined) setWeights(patch.animationWeights);
      },
      [replace],
    );

    // 配置没就绪（加载中 / 失败）时整页只读，避免在占位值上编辑再保存回去。
    // 自动保存期间不禁用控件：否则滑杆连续拖动、快速切换开关会被写盘打断。
    const { loadState, retry } = useConfigLoad(rt, applyConfig);
    const disabled = loadState !== 'ready';
    const busy = saving || disabled;

    // 自动保存：防抖写盘；上次写盘未结束时排队重试，避免重入保护丢掉最后一次改动。
    const saveRef = useRef<(options?: SaveOptions) => Promise<void>>(async () => {});
    const savingRef = useRef(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const queuedOverrideRef = useRef<Partial<SaveFields> | undefined>(undefined);
    savingRef.current = saving;

    const cancelAutoSave = (): void => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    /** 立即保存；写盘期间有新请求则排队，写完后补写。 */
    const saveNow = (override?: Partial<SaveFields>): void => {
      cancelAutoSave();
      if (savingRef.current) {
        if (override !== undefined) queuedOverrideRef.current = override;
        timerRef.current = setTimeout(() => saveNow(queuedOverrideRef.current), AUTO_SAVE_DELAY);
        return;
      }
      const pending = override ?? queuedOverrideRef.current;
      queuedOverrideRef.current = undefined;
      void saveRef.current(pending === undefined ? undefined : { override: pending });
    };

    /** 表单改动后的防抖保存。 */
    const scheduleAutoSave = (): void => {
      cancelAutoSave();
      timerRef.current = setTimeout(() => saveNow(), AUTO_SAVE_DELAY);
    };

    useEffect(() => () => cancelAutoSave(), []);

    // 切换系统通知：只改本地状态（开启时顺带借这次用户手势申请权限），配置在改动后自动保存。
    const toggleNotify = async (v: boolean) => {
      setNotifyEnabled(v);
      // 开启时借用户手势申请系统通知权限（无手势的自动申请可能被浏览器静默压制）。
      if (v) await requestNotificationPermission();
    };

    // 当前选中的宠物对象（表单数据源）；selId 由 add/remove/sync 同步维护，列表非空时恒有效
    const cur = pets.find((p) => p.id === selId) ?? null;
    // 头像只能属于 pet pack：main（含没有 assetRoot 的实例）用插件默认 logo，不给上传入口。
    const avatarEditable = cur !== null && cur.assetRoot !== undefined && cur.assetRoot !== 'main';

    /** 上传当前宠物的头像：直接落盘、不经过「保存」——头像不是配置字段，改完不必再点保存。
     *  归属看素材根（文件宠物是目录前缀，同一素材根的多只实例共用一张）。 */
    const uploadAvatar = (file: File): void => {
      if (cur === null) return;
      const assetRoot = cur.assetRoot ?? '';
      setAvatarBusy(true);
      void (async () => {
        try {
          const result = await uploadPetAvatar(assetRoot, file);
          if (!result.ok) {
            setMsg({ kind: 'err', text: result.message });
            return;
          }
          // 换版本号让预览立刻重取，否则浏览器还拿缓存里的旧图。
          setAvatarVersion(Date.now());
          setMsg({ kind: 'ok', text: t('avatarUploaded') });
        } catch (error) {
          setMsg({ kind: 'err', text: error instanceof Error ? error.message : String(error) });
        } finally {
          setAvatarBusy(false);
        }
      })();
    };

    // 文件宠物条目数：只用于标题提示「另 n 只来自 pet/ 目录」。
    const packCount = kinds.filter((item) => item.kind === 'pack').length;

    // 全局开关的当前值：卡片各认自己那几项，键名与成品配置字段同名。
    const globalFlags: GlobalFlags = {
      notificationsEnabled: notifyEnabled,
      notifyWhenFocused,
      clickSoundEnabled: clickSound,
      nameTooltipEnabled: nameTooltip,
      automationSilent,
      confineToScreen: confineScreen,
      trayEnabled,
    };

    // 通知开关要借用户手势申请权限，其余六个是纯 setState；统一成「键名 → setter」的查表，避免长 switch。
    // 键名到 setter 的映射只写一遍，卡片只管回传键名。
    const flagSetters: Record<GlobalFlagKey, (value: boolean) => void> = {
      notificationsEnabled: (value) => void toggleNotify(value),
      notifyWhenFocused: setNotifyWhenFocused,
      clickSoundEnabled: setClickSound,
      nameTooltipEnabled: setNameTooltip,
      automationSilent: setAutomationSilent,
      confineToScreen: setConfineScreen,
      trayEnabled: setTrayEnabled,
    };
    const setGlobalFlag = (key: GlobalFlagKey, value: boolean): void => flagSetters[key](value);

    /** 局部补丁写入：字体是「整段对象 + 改几个字段」。 */
    const patchFont = (patch: Partial<FontConfig>): void => setFont((current) => ({ ...current, ...patch }));

    // 写路径在 settings/write-flow.ts：自动保存与「确认」派发都走同一条校验与落盘。
    // 传的是回调而不是值——save 每次渲染重建，捕获状态会拿旧值存盘。
    const write = createWriteFlow({
      fields: () => ({
        // PUT /config 只写用户主配置：只能提交 main 层实例，pack 实例走 POST /pet-config。
        pets: mainPets,
        notificationsEnabled: notifyEnabled,
        notifyWhenFocused,
        clickSoundEnabled: clickSound,
        nameTooltipEnabled: nameTooltip,
        automationSilent,
        menu,
        confineToScreen: confineScreen,
        trayEnabled,
        activePetId,
        physics,
        font,
        animationWeights: weights,
      }),
      busy: () => busy,
      setBusy,
      setMsg,
      setDialog,
      dialog: () => dialog,
      applyConfig,
      packWrites,
      userFile: () => paths?.user ?? '',
      t,
      onRemove: () => {
        remove();
        scheduleAutoSave();
      },
    });

    // saveRef 每次渲染转发一次：定时器回调必须读到最新表单状态（write.save 捕获的是当次闭包）。
    useEffect(() => {
      saveRef.current = (options) => write.save(options);
    });

    // 「重置位置」：清掉拖拽记录 + 广播给其它浏览上下文，并把 main 宠物位置写回默认右下角。
    const resetPosition = (): void => {
      cancelAutoSave();
      clearCustomPos();
      void resetPetPosition();
      const resetPets = mainPets.map((pet) => ({ ...pet, position: { ...DEFAULT_POSITION } }));
      saveNow({ pets: resetPets });
    };

    // 每张卡的「恢复默认」共用一条路径：卡片只发默认值，先弹确认，确认后才填表并立即保存一次。
    // 补丁暂存在这里，弹窗只负责问与答。
    const pendingReset = useRef<(() => void) | null>(null);

    const resetCard = (apply: () => void, override: Partial<SaveFields>): void => {
      pendingReset.current = () => {
        apply();
        // setState 还没生效，新值只能靠 override 带进保存，否则写回磁盘的是旧值
        saveNow(override);
      };
      setDialog({ kind: 'reset' });
    };

    // 弹窗确认的派发：恢复默认在本页执行（它知道改哪几个字段）；其余场景交给写流程。
    const confirmDialog = (): void => {
      if (dialog?.kind !== 'reset') {
        write.confirmDialog();
        return;
      }
      const apply = pendingReset.current;
      pendingReset.current = null;
      setDialog(null);
      apply?.();
    };

    // 全局开关卡：七个开关与配置字段同名。
    const resetGlobal = (next: GlobalFlags): void => {
      resetCard(() => {
        setNotifyEnabled(next.notificationsEnabled);
        setNotifyWhenFocused(next.notifyWhenFocused);
        setClickSound(next.clickSoundEnabled);
        setNameTooltip(next.nameTooltipEnabled);
        setAutomationSilent(next.automationSilent);
        setConfineScreen(next.confineToScreen);
        setTrayEnabled(next.trayEnabled);
      }, next);
    };

    // 外观与字体卡
    const resetFont = (next: FontConfig): void => resetCard(() => setFont(next), { font: next });

    // 各卡的默认值切片：整份默认值没取到时为 null（按钮禁用）；某个字段缺了就回落到当前值，
    // 免得因为内置配置少写一个键就把整张卡的恢复按钮废掉。
    const defaultsGlobal: GlobalFlags | null =
      defaults === null
        ? null
        : {
            notificationsEnabled: defaults.notificationsEnabled ?? globalFlags.notificationsEnabled,
            notifyWhenFocused: defaults.notifyWhenFocused ?? globalFlags.notifyWhenFocused,
            clickSoundEnabled: defaults.clickSoundEnabled ?? globalFlags.clickSoundEnabled,
            nameTooltipEnabled: defaults.nameTooltipEnabled ?? globalFlags.nameTooltipEnabled,
            automationSilent: defaults.automationSilent ?? globalFlags.automationSilent,
            confineToScreen: defaults.confineToScreen ?? globalFlags.confineToScreen,
            trayEnabled: defaults.trayEnabled ?? globalFlags.trayEnabled,
          };

    // 所有会改配置的控件都接同一条防抖自动保存路径。
    const updatePet = (patch: PetPatch): void => { update(patch); scheduleAutoSave(); };
    const addPet = (): void => { add(); scheduleAutoSave(); };
    const setGlobalFlagAuto = (key: GlobalFlagKey, value: boolean): void => {
      setGlobalFlag(key, value);
      scheduleAutoSave();
    };
    const patchFontAuto = (patch: Partial<FontConfig>): void => { patchFont(patch); scheduleAutoSave(); };

    // 卡片顺序即阅读顺序：先编辑宠物，再改全局默认，最后是落盘位置与弹窗。
    return h('section', {
      className: 'dsh-pet-cfg',
      style: { maxWidth: '720px' },
      children: [
        // 标题：intro 与「额外宠物」说明都收进问号。
        h('h2', {
          className: 'dsh-pet-cfg__title',
          children: [
            t('nav'),
            q(packCount > 0 ? t('intro') + '\n' + t('extraPetsHint').replace('{n}', String(packCount)) : t('intro')),
          ],
        }),

        h(LoadStatus, { loadState, onRetry: retry }),

        // 只有内置一种时不显示「种类」条：无需切换，直接展示宠物列表。
        kinds.length > 1 ? h(KindTabs, { kinds, kind, busy: disabled, onSelect: selectKind }) : null,
        h(PetTabs, { pets: visiblePets, selId, busy: disabled, onSelect: select, onAdd: addPet }),
        h(PetCard, {
          pet: cur,
          busy: disabled,
          // 预览与聊天面板同一个地址：内置回默认全身立绘，所以无需区分「有没有头像」。
          avatarSrc: avatarUrl(cur?.assetRoot ?? '', avatarVersion),
          avatarBusy,
          // 内置条目没有这个能力：不传 onAvatar，卡片就只渲染预览。
          ...(avatarEditable ? { onAvatar: uploadAvatar } : {}),
          onChange: updatePet,
          // 设为展示：写 activePetId 并自动保存（宿主写后会重启 Helper 重建窗口，实时切换）。
          activePetId,
          onSetActive: (id: string) => {
            setActivePetId(id);
            scheduleAutoSave();
          },
          ...(cur !== null && !isDefaultPet(cur) ? { onRemove: requestRemove } : {}),
        }),
        h(GlobalCard, {
          busy: disabled,
          values: globalFlags,
          onChange: setGlobalFlagAuto,
          defaults: defaultsGlobal,
          onReset: resetGlobal,
        }),
        h(FontCard, {
          busy: disabled,
          font,
          onChange: patchFontAuto,
          defaults: defaults?.font ?? null,
          onReset: resetFont,
        }),
        h(Actions, {
          busy: disabled,
          msg,
          onResetPosition: resetPosition,
        }),

        dialog
          ? h(SettingsDialog, { dialog, selId, onDismiss: () => setDialog(null), onConfirm: confirmDialog })
          : null,
      ],
    });
  };
}
