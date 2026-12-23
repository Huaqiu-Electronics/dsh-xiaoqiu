/**
 * 文件监控 → 桌宠确认弹窗的宿主装配。
 *
 * 只做三件事：轮询原生 addon 的事件（选中命中工程文件或 DragEnd 都触发弹窗，选中带冷却）、
 * 按扩展名挑出 AD / KiCad 文件写 `sections.filePrompt`、在用户确认后从内存候选里取真实路径、
 * 构造 dsh-resource 地址写进 `sections.openFile`，由网页端在 DSH 工作台里打开新 tab 渲染。
 * 不再拉起本机 Altium：用户机器没装 AD 也能看。
 * 客户端传来的路径一律不信；候选 id 是唯一凭证，确认/明确拒绝后焚毁，
 * 多实例跳过（silent='skip'）时保留给仍显示弹窗的实例确认。
 *
 * @module dsh-pet/src/host/file-monitor/index
 */
import { existsSync, statSync } from 'node:fs';
import { basename, isAbsolute } from 'node:path';
import { absoluteFileAddress } from '../../shared/file-address.ts';
import { filePromptBubbleText } from '../../shared/file-prompt-text.ts';
import { rootSchematicPath } from '../../shared/kicad-project.ts';
import { readAllConfig } from '../config.ts';
import type { ConfigPaths } from '../config.ts';
import type { PollStateStore } from '../state.ts';
import type { WorkbenchFilesStore } from '../workbench-files.ts';
import type { FileLogger } from '../log-file.ts';
import { DRAG_END_CODE, SELECTION_CHANGED_CODE } from './addon.ts';
import {
  classifyAdFile,
  dragSourcePathsFrom,
  firstAdFile,
  normalizeExtensions,
  selectedPathsFrom,
} from './classify.ts';
import { createFileMonitorService, POLL_MS } from './service.ts';

/** 配置项（main.fileMonitor，整段替换；缺字段按这里兜底）。 */
export interface FileMonitorConfig {
  enabled: boolean;
  extensions: string[];
  promptEnabled: boolean;
  bubbleHint: boolean;
}

/** 写入 `sections.filePrompt` 的载荷。 */
export interface FilePromptCue {
  id: string;
  petId: string;
  kind: string;
  kindLabel: string;
  fileName: string;
  filePath: string;
  /** 实际会打开的路径（.kicad_pro 已转同名根图）；客户端去重用它，与 openFile 同口径。 */
  openFilePath: string;
  ts: number;
}

/** 一次回答的结论。 */
export type AnswerResult =
  { ok: true; opened: boolean } | { ok: false; reason: 'bad-request' | 'unsupported' | 'not-found'; message: string };

export interface FileMonitorDeps {
  readonly configPaths: ConfigPaths;
  readonly state: PollStateStore;
  readonly log: FileLogger;
  /** 当前交互桌宠：弹窗给它、气泡也只给它。 */
  readonly resolveActivePetId: () => string;
  /** 工作台真实已打开的文件地址（Web 客户端上报）：宿主登记前先查它，避免已打开的 tab 再弹窗。 */
  readonly workbenchFiles?: WorkbenchFilesStore;
  /** 总开关：只有作为 DSH 工作台插件加载时才为 true；独立启动时不挂原生钩子、不弹窗。 */
  readonly enabled?: boolean;
  /** 测试注入：假 addon 与更快的轮询。 */
  readonly addonOverride?: NonNullable<Parameters<typeof createFileMonitorService>[0]>['addonOverride'];
  readonly pollMs?: number;
  /** 测试注入：选中即弹的冷却窗口（默认 5s）。 */
  readonly selectionCooldownMs?: number;
}

export interface FileMonitorBridge {
  start(): void;
  stop(): void;
  /** 拖拽落点上报：完整路径优先，只有文件名时按最近一次资源管理器选中还原。 */
  drop(filePath: unknown, fileName?: unknown): AnswerResult;
  /**
   * silent=true：用户点窗外/Esc 关闭了弹窗，属于明确拒绝——清理候选、不回「先不打开」。
   * silent='skip'：另一个网页实例判定文件已打开而静默跳过（自己没看到弹窗），
   *   此时保留候选 id 与 activeByPath 占位，让仍显示弹窗的实例能凭同一 id 确认打开；
   *   不写任何 say/气泡，避免多实例互相干扰。counter 不变，也不会触发重复分发。
   */
  answer(id: unknown, accept: unknown, silent?: unknown): AnswerResult;
  dispose(): void;
}

/** 读取配置段：整段替换，缺字段/非法字段各自兜底。 */
function readConfig(configPaths: ConfigPaths): FileMonitorConfig {
  const raw = readAllConfig(configPaths).main?.fileMonitor;
  const block = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enabled: block.enabled !== false,
    extensions: normalizeExtensions(block.extensions),
    promptEnabled: block.promptEnabled !== false,
    bubbleHint: block.bubbleHint !== false,
  };
}

/**
 * KiCad 工程文件按 B1 转成同名根原理图地址：工作台没有 `.kicad_pro` 的 document preview，
 * 但根图会由 `EcadProjectBody` 自动升级回工程视图。根图不存在时原样返回（至少能打开 JSON 文本）。
 * 只在宿主侧做存在性检查：候选 filePath 仍是原始工程路径，去重 key 与日志口径不变。
 */
function rootSchematicOf(filePath: string): string {
  const schematic = rootSchematicPath(filePath);
  return schematic === filePath || existsSync(schematic) ? schematic : filePath;
}

/**
 * 创建文件监控桥。start() 幂等；配置 enabled=false 时不启动原生钩子，
 * 运行中改成 false 会在下一拍自动停掉。
 */
export function createFileMonitor(deps: FileMonitorDeps): FileMonitorBridge {
  const { configPaths, state, log, resolveActivePetId, workbenchFiles } = deps;
  const enabled = deps.enabled !== false;
  const service = createFileMonitorService({ addonOverride: deps.addonOverride, pollMs: deps.pollMs });
  const candidates = new Map<
    string,
    { filePath: string; openFilePath: string; petId: string; kind: string; label: string; ts: number }
  >();
  let timer: ReturnType<typeof setInterval> | null = null;
  let seq = 0;
  let warned = false;
  let starting = false;
  let lastStartAttempt = 0;
  /** 已弹过但还没回答的候选：按「实际会打开的路径」归一键，同一目标复用同一个 id。
   *  `.kicad_pro` 与同名 `.kicad_sch` 的 openFilePath 相同，因此共用候选，不会互相重复弹。 */
  const activeByPath = new Map<string, string>();
  /** 最近一次资源管理器选中：浏览器拿不到完整路径时按文件名还原（只认 60 秒内的）。 */
  const recentPaths = new Map<string, { path: string; ts: number }>();
  /** 选中即弹的冷却：连续点选不同工程文件时避免弹窗轰炸；拖拽是强意图，不走冷却。 */
  const SELECTION_COOLDOWN_MS = deps.selectionCooldownMs ?? 5000;
  let lastSelectionPromptAt = 0;

  /** 候选最长保留 5 分钟：网络失败导致「点窗外」没回传时也能自行回收。 */
  const CANDIDATE_TTL_MS = 5 * 60_000;

  function pruneCandidates(): void {
    const now = Date.now();
    for (const [id, item] of candidates) {
      if (now - item.ts < CANDIDATE_TTL_MS) continue;
      candidates.delete(id);
      const key = item.openFilePath.toLowerCase();
      if (activeByPath.get(key) === id) activeByPath.delete(key);
    }
  }

  /** 原生模块不可用只告警一次，不打断插件其余功能。 */
  function warnUnavailable(error: string): void {
    if (warned) return;
    warned = true;
    log.warn('[dsh-pet] 文件监控不可用：' + error);
  }

  function stopNative(): void {
    if (service.isRunning()) service.stop();
  }

  /**
   * 登记一次提示。选中命中与拖拽松手都走这里：
   * 选中走冷却（由调用方在 tick 里判），拖拽是强意图直接登记；
   * 同一文件仍复用 id，避免重复弹窗堆积。
   * 成功登记即刷新选中冷却：拖拽也刷新，避免「刚拖完又点选」紧接着再弹一次。
   */
  function register(hit: { filePath: string; kind: string; label: string }, conf: FileMonitorConfig): AnswerResult {
    const now = Date.now();
    // 预计算「实际会打开的路径」：.kicad_pro 转成同名根图（根图不存在则回退工程文件本身）。
    // 候选 filePath 保留原始工程路径用于展示与存在性校验；去重键、cue.openFilePath 与
    // openFile 全部统一到 openFilePath——包括根图不存在的回退场景，以及 `.kicad_pro`
    // 与同名 `.kicad_sch` 指向同一个打开目标的情形。
    const openFilePath = rootSchematicOf(hit.filePath);
    // 宿主侧前置拦截：工作台真实 tab 已开着这个目标，就不发 filePrompt 与发现气泡，
    // 也不刷冷却；关掉 tab 后上报列表更新，下次点击仍能正常弹窗（不做永久记忆）。
    if (workbenchFiles?.has(absoluteFileAddress(openFilePath))) {
      return { ok: true, opened: false };
    }
    const key = openFilePath.toLowerCase();
    const petId = resolveActivePetId();
    if (petId === '') {
      return { ok: false, reason: 'unsupported', message: '当前没有可提示的桌宠' };
    }
    const id = activeByPath.get(key) ?? `fp-${now}-${++seq}`;
    activeByPath.set(key, id);
    candidates.set(id, { ...hit, petId, ts: now, openFilePath });
    if (conf.promptEnabled) {
      const cue: FilePromptCue = {
        id,
        petId,
        kind: hit.kind,
        kindLabel: hit.label,
        fileName: basename(hit.filePath),
        filePath: hit.filePath,
        openFilePath,
        ts: now,
      };
      state.writeSection('filePrompt', cue);
    }
    if (conf.bubbleHint) {
      state.writePet(petId, 'say', {
        text: filePromptBubbleText(hit.label, basename(hit.filePath)),
        anim: false,
        duration: 5000, // 与确认弹窗超时一致：5 秒无操作一起消失
      });
    }
    // 弹窗出现即清除资源管理器里的选中状态：从源头消除「鼠标离开点弹窗 → 回来快照被清空 →
    // 幽灵 SelectionChanged → 冷却一过又弹」的循环，也让关 tab 后再点同一文件能真正触发新选中。
    // 异步投递、清除失败静默，都不影响弹窗主流程。
    service.clearSelection();
    // 拖拽与选中都刷新冷却：避免「刚拖完又点选同一批文件」紧接着再弹一次。
    lastSelectionPromptAt = now;
    log.info(`[dsh-pet] 文件监控发现工程文件 pet=${petId} ${hit.filePath}`);
    return { ok: true, opened: false };
  }

  function tick(): void {
    let conf: FileMonitorConfig;
    try {
      conf = readConfig(configPaths);
    } catch {
      return; // 配置短暂不可读时跳过这一拍，不拆掉监控。
    }
    pruneCandidates();
    if (!conf.enabled) {
      stopNative();
      return;
    }
    if (!service.isRunning()) {
      // 原生模块首次加载失败时每 5s 再试一次，日志文件只记一条。
      const now = Date.now();
      if (starting || now - lastStartAttempt < 5000) return;
      lastStartAttempt = now;
      starting = true;
      try {
        service.start();
      } catch (e) {
        warnUnavailable(e instanceof Error ? e.message : String(e));
      } finally {
        starting = false;
      }
      return;
    }
    const status = service.status();
    if (status === null) return;
    for (const event of service.drainEvents()) {
      if (event.kindCode === SELECTION_CHANGED_CODE) {
        // 选中：既记路径（网页端拖拽按文件名还原用），也命中工程文件时弹窗。
        // 冷却门控避免连续点选时弹窗轰炸；拖拽是强意图、不走冷却。
        const paths = selectedPathsFrom(event.detail, status);
        const now = Date.now();
        for (const path of paths) {
          recentPaths.set(basename(path).toLowerCase(), { path, ts: now });
        }
        if (recentPaths.size > 200) {
          const oldest = recentPaths.keys().next().value;
          if (oldest !== undefined) recentPaths.delete(oldest);
        }
        if (now - lastSelectionPromptAt < SELECTION_COOLDOWN_MS) continue;
        const hit = firstAdFile(paths, conf.extensions);
        if (!hit) continue;
        // 同一文件在弹窗未回答前不重复登记（activeByPath 复用同一 id）。
        if (activeByPath.has(rootSchematicOf(hit.filePath).toLowerCase())) continue;
        register(hit, conf);
        continue;
      }
      if (event.kindCode === DRAG_END_CODE) {
        // 拖拽松手才弹窗：从 detail 的「源: ...」里还原被拖的工程文件。
        const paths = dragSourcePathsFrom(event.detail, status);
        const hit = firstAdFile(paths, conf.extensions);
        if (!hit) continue;
        // 拖到宠物身上时 DOM drop 已弹过同一文件：跳过 DragEnd 这次，避免重复提示。
        if (activeByPath.has(rootSchematicOf(hit.filePath).toLowerCase())) continue;
        register(hit, conf);
      }
    }
  }

  function stop(): void {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    stopNative();
  }

  return {
    start(): void {
      if (!enabled) return;
      if (timer !== null) return;
      timer = setInterval(tick, deps.pollMs ?? POLL_MS);
      timer.unref?.();
      tick();
    },
    stop,
    drop(filePath, fileName): AnswerResult {
      if (!enabled) return { ok: false, reason: 'unsupported', message: '文件监控仅在工作台加载时启用' };
      let path = typeof filePath === 'string' && filePath.trim() !== '' ? filePath.trim() : '';
      // 浏览器受安全限制拿不到完整路径：按文件名回退到最近一次资源管理器选中（60 秒内有效）。
      if (path === '' && typeof fileName === 'string' && fileName.trim() !== '') {
        const remembered = recentPaths.get(fileName.trim().toLowerCase());
        if (remembered && Date.now() - remembered.ts < 60000) path = remembered.path;
      }
      if (path === '') {
        return { ok: false, reason: 'bad-request', message: '没拿到拖拽文件的完整路径，请先在资源管理器里选中它' };
      }
      if (!isAbsolute(path)) {
        return { ok: false, reason: 'bad-request', message: '拖拽文件的路径必须是绝对路径' };
      }
      let conf: FileMonitorConfig;
      try {
        conf = readConfig(configPaths);
      } catch {
        return { ok: false, reason: 'unsupported', message: '配置暂不可用' };
      }
      const hit = classifyAdFile(path, conf.extensions);
      if (hit === null) return { ok: false, reason: 'unsupported', message: '这类文件暂时不支持打开' };
      try {
        if (!statSync(path).isFile()) return { ok: false, reason: 'bad-request', message: '文件已不存在' };
      } catch {
        return { ok: false, reason: 'bad-request', message: '文件已不存在或无法读取' };
      }
      return register({ filePath: path, ...hit }, conf);
    },
    answer(id, accept, silent): AnswerResult {
      if (typeof id !== 'string' || id === '' || typeof accept !== 'boolean') {
        return { ok: false, reason: 'bad-request', message: 'id 必须是非空字符串，accept 必须是布尔值' };
      }
      const hit = candidates.get(id);
      if (hit === undefined) return { ok: false, reason: 'not-found', message: '这条提示已失效，请重新选择文件' };
      // silent='skip'：另一个网页实例认定文件已打开而静默跳过，它自己没看到弹窗。
      // 这里绝不能焚候选——否则仍显示弹窗的实例点「在工作台查看」时会拿到 not-found，
      // 不写 openFile、开不出 tab。保留候选与 activeByPath 占位，本实例零副作用直接返回：
      // 不写 say/气泡（counter 不变，其余实例也不会被重复分发），由真正确认的那次统一消费。
      if (silent === 'skip') return { ok: true, opened: false };
      candidates.delete(id); // 答过即焚：同一 id 不能重复打开。
      const key = hit.openFilePath.toLowerCase();
      if (activeByPath.get(key) === id) activeByPath.delete(key);
      if (!accept) {
        if (silent !== true) {
          state.writePet(hit.petId, 'say', { text: '好嘞，那先不打开。', anim: false, duration: 4000 });
        }
        return { ok: true, opened: false };
      }
      try {
        const stat = statSync(hit.filePath);
        if (!stat.isFile() || classifyAdFile(hit.filePath, readConfig(configPaths).extensions) === null) {
          return { ok: false, reason: 'bad-request', message: '文件已不存在或不是可打开的工程文件' };
        }
      } catch {
        return { ok: false, reason: 'bad-request', message: '文件已不存在或无法读取' };
      }
      // 不再拉起本机 Altium：宿主构造好 absolute scope 的 dsh-resource 地址，
      // 写进一次性 openFile section，网页端读到即 openResource 在 DSH 工作台渲染。
      // 页面被篡改也只能打开宿主发的这个文件，路径不回传、不信任客户端。
      // `.kicad_pro` 的同名根图已在 register() 预计算进候选：宿主写 openFile 与客户端去重
      // 共用同一个 openFilePath，口径天然一致，不会再用 .kicad_pro 去比对 .kicad_sch 的 tab。
      const openPath = hit.openFilePath;
      state.writeSection('openFile', {
        id,
        address: absoluteFileAddress(openPath),
        fileName: basename(openPath),
        ts: Date.now(),
      });
      // 气泡只说「这就去打开」：host 无法知道网页端是否真的开出了 tab，
      // 不写「已经打开」这种确定语气，避免打开失败时误导用户。
      state.writePet(hit.petId, 'say', {
        text: '这就去工作台里打开，稍等一下～',
        anim: false,
        duration: 4000,
      });
      return { ok: true, opened: true };
    },
    dispose(): void {
      stop();
      service.dispose();
      candidates.clear();
      activeByPath.clear();
      recentPaths.clear();
    },
  };
}
