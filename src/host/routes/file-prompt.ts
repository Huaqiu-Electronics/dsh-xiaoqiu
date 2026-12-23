/**
 * 工程文件确认：`POST /file-prompt/answer` 与拖拽入口 `POST /file-prompt/drop`。
 *
 * answer 的 body 只带 `{ id, accept }`：真实路径不进请求，宿主按 id 从内存候选里取。
 * drop 带 `{ filePath?, fileName? }`：桌面端从拖拽拿到完整路径，网页端只能给文件名，
 * 宿主按最近一次资源管理器选中还原。两者都只登记提示，真正打开仍走 answer。
 * 业务失败一律 200；方法/JSON/体超限是协议错误，保留真实状态码。
 * @module dsh-pet/src/host/routes/file-prompt
 */
import type { RouteResult } from '../http.ts';
import type { PetRouteDeps, RouteInput } from './types.ts';
import { failResult, invalidJson, methodNotAllowed, okResult, payloadTooLarge } from './result.ts';

/** 请求体上限：answer 只有 id 与布尔值；drop 带路径，Windows 长路径上限 32 KiB 留足余量。 */
const ANSWER_BODY_MAX_BYTES = 2048;
const DROP_BODY_MAX_BYTES = 32768;

function parseObjectBody(body: string | undefined): Record<string, unknown> | null {
  if (body === undefined) return null;
  try {
    const parsed = JSON.parse(body) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** 文件确认领域：未命中返回 undefined，命中返回应答。 */
export async function handleFilePromptRoutes(deps: PetRouteDeps, input: RouteInput): Promise<RouteResult | undefined> {
  if (input.rest === 'file-prompt/drop' || input.rest === 'file-prompt/answer') {
    if (input.method !== 'POST') return methodNotAllowed();
    const isDrop = input.rest === 'file-prompt/drop';
    const limit = isDrop ? DROP_BODY_MAX_BYTES : ANSWER_BODY_MAX_BYTES;
    if (Buffer.byteLength(input.body ?? '', 'utf8') > limit) return payloadTooLarge();
    const raw = parseObjectBody(input.body);
    if (raw === null) return invalidJson();
    const result = isDrop
      ? deps.filePrompt.drop(raw.filePath, raw.fileName)
      : deps.filePrompt.answer(raw.id, raw.accept, raw.silent);
    if (!result.ok) return failResult(result.reason, result.message);
    return okResult({ ok: true, opened: result.opened });
  }
  return undefined;
}
