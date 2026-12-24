/**
 * 右键菜单与悬浮提示的入口：贴在宠物上的浮层，共享同一套关闭与定位时机。
 * 浮层句柄只在本模块持有，卸载时统一关闭；提示位置直接写 style，不走 React 状态。
 * @module dsh-pet/src/client/pet/card/entry
 */
import { isProjectFile, ROUTE_PATH } from '../../../shared/constants.ts';
import { mountFilePrompt, type FilePromptMount } from '../../../shared/file-prompt/index.ts';
import { SLEEP_HOTKEY_HINT, isSleepHotkey } from '../../../shared/sleep-hotkey.ts';
import {
  applyMenuConfig,
  MENU_LABELS,
  mountContextMenu,
  visibilityToggle,
  type MenuNode,
} from '../../../shared/menu.ts';
import { postAction, type FilePromptCue } from '../../../shared/state.ts';
import { TOOLTIP_GAP_RATIO, tooltipPlacement } from '../../../shared/tooltip.ts';
import type { MenuMoreItem } from '../../../shared/menu.ts';
import type { CardLive } from './live.ts';
import type { CardMotion } from './motion.ts';
import type { CardStateApi } from './state.ts';
import type { Drag } from '../motion/drag.ts';
import type { MenuActions } from '../menu-actions.ts';
import type { RuntimePet } from '../types.ts';
import type * as ReactNS from 'react';

/** 注入的 react 能力。 */
export interface CardEntryRuntime {
  /** 副作用；卸载时关闭浮层。 */
  useEffect: (effect: ReactNS.EffectCallback, deps?: ReactNS.DependencyList) => void;
  /** 引用；浮层句柄与提示节点。 */
  useRef: <T>(initial: T) => ReactNS.MutableRefObject<T>;
}

/** 浮层入口的输入。 */
export interface CardEntryInput {
  /** 卡状态：提示显隐与写入口。 */
  card: CardStateApi;
  /** 成品配置的最新值。 */
  cfgRef: ReactNS.MutableRefObject<RuntimePet>;
  /** 装配根迟绑槽。 */
  live: ReactNS.MutableRefObject<CardLive>;
  /** 运动面：开菜单前要停飞与停走。 */
  motion: CardMotion;
  /** 拖拽驱动：拖拽中或刚拖完不弹菜单。 */
  drag: Drag;
  /** 第三方菜单项快照；只在右键那一刻读。 */
  menuItemsRef: ReactNS.MutableRefObject<MenuMoreItem[]>;
  /** 菜单动作派发。 */
  runMenuAction: MenuActions['run'];
  /** 悬浮提示节点：位置由本模块直接写 style。 */
  tipRef: ReactNS.MutableRefObject<HTMLDivElement | null>;
  /** 舞台节点。 */
  stage: () => HTMLDivElement | null;
}

/** 浮层入口对外的读写面。 */
export interface CardEntry {
  /** 把提示框摆到光标右下，放不下时翻边并夹回视口。 */
  placeTip: (clientX: number, clientY: number) => void;
  /** 打开右键菜单。 */
  handleContextMenu: (e: ReactNS.MouseEvent<HTMLDivElement>) => void;
  /** 文件监控确认弹窗：由 sections.filePrompt 叶子触发。 */
  openFilePrompt: (cue: FilePromptCue) => void;
  /** 指针进入：先摆位再显示。 */
  onPointerEnter: (e: ReactNS.PointerEvent<HTMLDivElement>) => void;
  /** 指针离开：收起提示。 */
  onPointerLeave: () => void;
}

/**
 * 造浮层入口的 hook。
 *
 * @param rt - 注入的 react 能力。
 * @returns 接收装配输入的 hook，返回菜单与提示的入口。
 */
export function createCardEntry(rt: CardEntryRuntime) {
  const { useEffect, useRef } = rt;

  return function useCardEntry(input: CardEntryInput): CardEntry {
    const {
      card,
      cfgRef,
      drag,
      live,
      motion,
      runMenuAction,
      tipRef,
      stage,
    } = input;
    const menuRef = useRef<{ close: () => void } | null>(null);
    const filePromptRef = useRef<FilePromptMount | null>(null);

    /** 把提示框摆到光标右下，放不下时翻边并夹回视口。 */
    const placeTip = (clientX: number, clientY: number): void => {
      const tipEl = tipRef.current;
      if (!tipEl) return;
      const viewport = document.documentElement;
      const p = tooltipPlacement(
        { x: clientX, y: clientY },
        { w: tipEl.offsetWidth, h: tipEl.offsetHeight },
        { x: 0, y: 0, w: viewport.clientWidth, h: viewport.clientHeight },
        motion.metrics().size * TOOLTIP_GAP_RATIO,
      );
      tipEl.style.left = p.x + 'px';
      tipEl.style.top = p.y + 'px';
    };

    // 卸载时关闭可能开着的右键菜单与文件弹窗。
    useEffect(
      () => () => {
        if (menuRef.current) {
          menuRef.current.close();
          menuRef.current = null;
        }
        if (filePromptRef.current) {
          filePromptRef.current.close();
          filePromptRef.current = null;
        }
      },
      [],
    );

    /** 文件监控确认弹窗：贴在命中区右上角。 */
    const openFilePrompt = (cue: FilePromptCue): void => {
      if (filePromptRef.current) filePromptRef.current.close();
      const hitRect = stage()?.querySelector('.dsh-pet-hit')?.getBoundingClientRect();
      filePromptRef.current = mountFilePrompt({
        cue,
        x: hitRect ? hitRect.right + 6 : window.innerWidth - 300,
        y: hitRect ? hitRect.top + 6 : 8,
        clamp: { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight },
        onClose: () => {
          filePromptRef.current = null;
        },
      });
    };

    const hoverRef = useRef(false);
    const toggleSleepRef = useRef<() => void>(() => {});
    toggleSleepRef.current = () => {
      const asleep = live.current.flow?.sleeping() ?? false;
      runMenuAction(asleep ? { label: '起来', action: 'wake' } : { label: '睡觉', action: 'sleep' });
    };

    // 悬停快捷键监听（Z 切换睡/醒）与工程文件拖拽到宠物身上直接识别
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent): void => {
        if (!hoverRef.current) return;
        if (isSleepHotkey(e)) {
          e.preventDefault();
          toggleSleepRef.current();
        }
      };
      const onDragOver = (e: DragEvent): void => {
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'copy';
      };
      const onDrop = (e: DragEvent): void => {
        const files = e.dataTransfer?.files;
        if (!files || files.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        for (const file of Array.from(files)) {
          if (isProjectFile(file.name)) {
            void postAction(ROUTE_PATH + '/file-prompt/drop', {
              filePath: (file as File & { path?: string }).path ?? '',
              fileName: file.name,
            });
            break;
          }
        }
      };

      const stageEl = stage();
      document.addEventListener('keydown', onKeyDown, true);
      stageEl?.addEventListener('dragover', onDragOver);
      stageEl?.addEventListener('drop', onDrop);
      return () => {
        document.removeEventListener('keydown', onKeyDown, true);
        stageEl?.removeEventListener('dragover', onDragOver);
        stageEl?.removeEventListener('drop', onDrop);
      };
    }, [stage]);

    live.current.placeTip = placeTip;
    live.current.tipOn = () => card.state.tipOn;

    /** 打开右键菜单。 */
    const openMenu = (clientX: number, clientY: number): void => {
      const asleep = live.current.flow?.sleeping() ?? false;
      const canSleep = (cfgRef.current.animations.sleep ?? []).length > 0;
      const sleepItem: MenuNode = asleep
        ? { label: '起来', action: 'wake', hint: SLEEP_HOTKEY_HINT }
        : { label: '睡觉', action: 'sleep', hint: SLEEP_HOTKEY_HINT };

      const tools: MenuNode[] = [
        ...(canSleep ? [sleepItem] : []),
      ];
      const tail: MenuNode[] = [
        visibilityToggle(cfgRef.current.display !== 'none'),
        { label: MENU_LABELS.home, action: 'home' },
      ];

      const tree = applyMenuConfig([...tools, ...tail], cfgRef.current.menu);
      if (!tree.length) return;
      motion.flight.stop();
      motion.stopMove();
      if (menuRef.current) menuRef.current.close();
      menuRef.current = mountContextMenu({
        tree,
        x: clientX,
        y: clientY,
        onAction: runMenuAction,
        onClose: () => {
          if (menuRef.current) menuRef.current = null;
        },
      });
    };

    /** 右键入口。 */
    const handleContextMenu = (e: ReactNS.MouseEvent<HTMLDivElement>): void => {
      e.preventDefault();
      e.stopPropagation();
      if (drag.isActive() || drag.justDragged()) return;
      openMenu(e.clientX, e.clientY);
    };

    return {
      handleContextMenu,
      onPointerEnter: (e) => {
        hoverRef.current = true;
        placeTip(e.clientX, e.clientY);
        card.actions.setTipOn(true);
      },
      onPointerLeave: () => {
        hoverRef.current = false;
        card.actions.setTipOn(false);
      },
      openFilePrompt,
      placeTip,
    };
  };
}
