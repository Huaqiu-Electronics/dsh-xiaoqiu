/**
 * AD 文件确认弹窗：两端共用的命令式浮层。
 *
 * 只负责展示与把 `{ id, accept }` 送回宿主；真实路径从不由客户端回传，
 * 因此即使页面被篡改也只能回答「同不同意」，不能指定打开任意文件。
 * 确认后在 DSH 工作台里开新 tab 渲染（不拉起本机 Altium）。
 * 定位与夹取复用对话弹窗的纯布局函数，桌面端同样传 clamp / onPlace。
 *
 * @module dsh-pet/src/shared/file-prompt
 */
import { ROUTE_PATH } from '../constants.ts';
import { postAction, type FilePromptCue } from '../state.ts';
import { chatDialogBounds, chatDialogPosition, type ChatAnchor, type ChatClampRect } from '../chat/layout.ts';
import { injectFilePromptCss } from './styles.ts';

export type { FilePromptCue } from '../state.ts';

/** 确认弹窗无操作自动关闭的时长（毫秒）：超时等同「先不了」，静默拒绝并焚候选。 */
export const FILE_PROMPT_TIMEOUT_MS = 5000;

/**
 * 启动一次自动关闭计时，返回取消函数。抽成不依赖 DOM 的纯函数，便于无浏览器环境直接钉住行为。
 * @param onTimeout - 到点回调（调用方负责 close + 静默回传）。
 * @param delayMs - 超时时长，缺省 {@link FILE_PROMPT_TIMEOUT_MS}。
 */
export function scheduleAutoDismiss(onTimeout: () => void, delayMs: number = FILE_PROMPT_TIMEOUT_MS): () => void {
  const timer = setTimeout(onTimeout, delayMs);
  return () => clearTimeout(timer);
}

/** 挂载句柄。 */
export interface FilePromptMount {
  el: HTMLElement;
  close(): void;
  refreshLayout(): void;
}

/** 挂载参数。 */
export interface FilePromptOptions {
  cue: FilePromptCue;
  /** 回答端点；缺省为同前缀下的 /file-prompt/answer。 */
  baseUrl?: string;
  x?: number;
  y?: number;
  getAnchor?: () => ChatAnchor;
  clamp?: ChatClampRect | (() => ChatClampRect | null);
  /** 重摆完成后通知桌面端更新可交互区域。 */
  onPlace?: () => void;
  onClose?: () => void;
}

/** 点窗外或按 Esc 关闭；返回解绑函数。 */
function bindDismiss(root: HTMLElement, isClosed: () => boolean, onDismiss: () => void): () => void {
  const onPointerDown = (e: MouseEvent): void => {
    if (isClosed() || root.contains(e.target as Node)) return;
    onDismiss();
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') onDismiss();
  };
  document.addEventListener('mousedown', onPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  return () => {
    document.removeEventListener('mousedown', onPointerDown, true);
    document.removeEventListener('keydown', onKeyDown, true);
  };
}

/** 挂载一个确认弹窗；按钮点击后回写一次，随后关闭。 */
export function mountFilePrompt(opts: FilePromptOptions): FilePromptMount {
  injectFilePromptCss();
  const { cue, x = 4, y = 4, clamp } = opts;
  const url = opts.baseUrl ?? ROUTE_PATH + '/file-prompt/answer';
  const root = document.createElement('div');
  root.className = 'dsh-pet-file-prompt';
  root.setAttribute('role', 'dialog');

  const title = document.createElement('div');
  title.className = 'dsh-pet-file-prompt-title';
  title.textContent = '要在工作台中查看这个文件吗？';
  const body = document.createElement('div');
  body.className = 'dsh-pet-file-prompt-body';
  const kind = document.createElement('div');
  kind.className = 'dsh-pet-file-prompt-kind';
  kind.textContent = cue.kindLabel;
  const name = document.createElement('div');
  name.className = 'dsh-pet-file-prompt-name';
  name.textContent = cue.fileName;
  const path = document.createElement('div');
  path.className = 'dsh-pet-file-prompt-path';
  path.textContent = cue.filePath;
  path.title = cue.filePath;
  body.append(kind, name, path);

  const actions = document.createElement('div');
  actions.className = 'dsh-pet-file-prompt-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'dsh-pet-file-prompt-btn';
  cancel.textContent = '先不了';
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'dsh-pet-file-prompt-btn dsh-pet-file-prompt-btn-primary';
  ok.textContent = '在工作台中查看';
  actions.append(cancel, ok);
  root.append(title, body, actions);
  document.body.appendChild(root);

  let bounds: ChatClampRect;
  const place = (): void => {
    const anchor = opts.getAnchor?.() ?? { x, y };
    const { width, height } = root.getBoundingClientRect();
    const pos = chatDialogPosition(bounds, anchor, width, height);
    root.style.left = pos.x + 'px';
    root.style.top = pos.y + 'px';
    opts.onPlace?.();
  };
  const refreshLayout = (): void => {
    bounds = chatDialogBounds(typeof clamp === 'function' ? clamp() : clamp, window.innerWidth, window.innerHeight);
    root.style.maxWidth = `min(82vw, ${bounds.w}px)`;
    root.style.maxHeight = bounds.h + 'px';
    place();
  };

  let closed = false;
  let answered = false;
  let unbindDismiss = (): void => {};
  let observer: ResizeObserver | null = null;
  let cancelAutoDismiss = (): void => {};
  const close = (): void => {
    if (closed) return;
    closed = true;
    cancelAutoDismiss();
    observer?.disconnect();
    window.removeEventListener('resize', refreshLayout);
    unbindDismiss();
    root.remove();
    if (opts.onClose) opts.onClose();
  };

  /** 静默拒绝：先关窗，再回传，让宿主清掉候选与 id 占用。silent 只压掉「好嘞」气泡，不影响清理。
   *  点窗外 / Esc / 超时共用这条路径；answered 保证与按钮确认互斥，只回传一次。 */
  const rejectSilently = (): void => {
    if (answered) return;
    answered = true;
    close();
    void postAction(url, { id: cue.id, accept: false, silent: true });
  };

  const answer = (accept: boolean): void => {
    if (answered) return;
    answered = true;
    cancelAutoDismiss(); // 用户已表态：立即停表，避免慢网络下 fetch 未完成时超时又静默拒绝一次
    cancel.disabled = true;
    ok.disabled = true;
    void postAction(url, { id: cue.id, accept }).finally(() => {
      close();
    });
  };
  cancel.addEventListener('click', () => answer(false));
  ok.addEventListener('click', () => answer(true));
  unbindDismiss = bindDismiss(root, () => closed, rejectSilently);

  observer = new ResizeObserver(place);
  refreshLayout();
  observer.observe(root);
  window.addEventListener('resize', refreshLayout);
  // 从挂载（弹窗出现）起计时：5 秒无操作按「先不了」处理。任何 close 路径都会取消计时。
  cancelAutoDismiss = scheduleAutoDismiss(rejectSilently);
  cancel.focus();
  return { el: root, close, refreshLayout };
}
