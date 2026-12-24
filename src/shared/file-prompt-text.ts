/**
 * 文件确认气泡的文案：宿主在 file-monitor/register() 里写进 `pets.<id>.say`，
 * 网页端在已打开文件时据此识别并抑制同一条气泡（见 client/pet/multi.ts）。
 *
 * 两端共用这一个纯函数，避免文案改动后一端漂移导致抑制失效。
 * 无 DOM / Node 依赖，宿主与浏览器都能直接 import。
 *
 * @module dsh-pet/src/shared/file-prompt-text
 */

/** 发现 AD 文件时那句气泡的文案。 */
export function filePromptBubbleText(label: string, fileName: string): string {
  return `发现${label}「${fileName}」，点确定我在工作台里打开～`;
}
