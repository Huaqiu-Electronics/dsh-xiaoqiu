/**
 * AD 文件确认弹窗样式：两端注入同一份 CSS，风格对齐对话弹窗。
 * @module dsh-pet/src/shared/file-prompt/styles
 */
export const FILE_PROMPT_CSS = [
  '.dsh-pet-file-prompt{position:fixed;z-index:2147483002;width:300px;max-width:82vw;',
  'background:rgba(255,255,255,.98);border:1px solid rgba(0,0,0,.12);border-radius:10px;',
  'box-shadow:0 10px 32px rgba(0,0,0,.22);color:#2b2b2b;font-size:14px;line-height:1.5;',
  "font-family:var(--dsh-pet-font-family,'ShangshouSoftCandy','Yuanti SC','YouYuan','幼圆','Comic Sans MS','PingFang SC','Microsoft YaHei',sans-serif);",
  'box-sizing:border-box;user-select:none;overflow:hidden}',
  '.dsh-pet-file-prompt *{box-sizing:border-box}',
  '.dsh-pet-file-prompt-title{padding:10px 12px 4px;font-size:15px;font-weight:600}',
  '.dsh-pet-file-prompt-body{padding:0 12px 8px}',
  '.dsh-pet-file-prompt-kind{display:inline-block;margin-bottom:4px;padding:1px 7px;border-radius:999px;',
  'background:rgba(43,99,255,.1);color:#2b63ff;font-size:12px}',
  '.dsh-pet-file-prompt-name{font-weight:600;overflow-wrap:anywhere}',
  '.dsh-pet-file-prompt-path{margin-top:2px;color:rgba(43,43,43,.55);font-size:12px;',
  'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;direction:ltr}',
  '.dsh-pet-file-prompt-actions{display:flex;justify-content:flex-end;gap:8px;padding:8px 12px 10px;',
  'border-top:1px solid rgba(0,0,0,.07)}',
  '.dsh-pet-file-prompt-btn{border:1px solid rgba(0,0,0,.12);border-radius:7px;background:#fff;',
  'color:#2b2b2b;padding:5px 14px;font-size:13px;line-height:1.4;cursor:pointer;font-family:inherit}',
  '.dsh-pet-file-prompt-btn:hover{background:rgba(0,0,0,.05)}',
  '.dsh-pet-file-prompt-btn-primary{background:#2b63ff;border-color:#2b63ff;color:#fff}',
  '.dsh-pet-file-prompt-btn-primary:hover{background:#1f52e0}',
  '.dsh-pet-file-prompt-btn:disabled{opacity:.5;cursor:default}',
].join('');

let injected = false;

/** 注入样式一次；重复挂载不重复插标签。 */
export function injectFilePromptCss(): void {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  const tag = document.createElement('style');
  tag.dataset.plugin = 'dsh-pet';
  tag.dataset.pluginCss = 'dsh-pet/file-prompt';
  tag.textContent = FILE_PROMPT_CSS;
  document.head.appendChild(tag);
}
