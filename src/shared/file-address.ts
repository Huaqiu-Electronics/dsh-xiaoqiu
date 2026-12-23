/**
 * 本地绝对路径 ↔ DSH 资源地址（与 harness 的 workspace-path 同口径）。
 *
 * AD 工程常在会话工作区之外：host 侧用 absolute scope 构造地址写进 openFile section，
 * 客户端读到后用当前 on-screen sessionId 转成 session scope，再交给
 * sidebarRight.openResource——工作台里唯一认领 `file:` 地址的 text tab 的 canOpen
 * 只接受 session scope，absolute 会在 claim 阶段被拒。
 * 逐段 encodeURIComponent 但保留盘符冒号字面量，Windows 路径的 `\` 归一为 `/`。
 *
 * @module dsh-pet/src/shared/file-address
 */

const FILE_ADDRESS_PREFIX = 'dsh-resource://file/';
const ABSOLUTE_PREFIX = FILE_ADDRESS_PREFIX + 'absolute/';
const SESSION_PREFIX = FILE_ADDRESS_PREFIX + 'session/';

/** 逐段编码一个 id / 路径段，盘符冒号（C:）保留字面量。 */
function encodeSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/%3A/gi, ':');
}

/**
 * 由绝对路径构造 `dsh-resource://file/absolute/<path>`。
 * 反斜杠归一为 `/`；去前导 `/`，UNC（`\\server\share`）保留一个空首段。
 */
export function absoluteFileAddress(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  const unc = normalized.startsWith('//');
  const absolute = normalized.replace(/^\/+/, '');
  const encoded = absolute.split('/').map(encodeSegment).join('/');
  return `${ABSOLUTE_PREFIX}${unc ? '/' : ''}${encoded}`;
}

/**
 * absolute scope 地址 → session scope 地址（client 端在 openResource 前调用）。
 *
 * 两段的路径编码口径完全一致（逐段 encode、保留盘符冒号），只需换 scope 段并补回
 * absolute 丢掉的前导 `/`：盘符路径不加；UNC 与 POSIX 绝对路径补一个，才能得到与
 * harness `sessionFileAddress` / `fileAddressFor` 相同的地址形态。
 *
 * @param address - host 写进 openFile section 的 absolute scope 地址。
 * @param sessionId - 当前 on-screen session id。
 * @returns session scope 地址；地址不是 absolute scope 或 sessionId 为空时返回 undefined。
 */
export function toSessionFileAddress(address: string, sessionId: string): string | undefined {
  if (!address.startsWith(ABSOLUTE_PREFIX) || sessionId === '') return undefined;
  const encodedPath = address.slice(ABSOLUTE_PREFIX.length);
  if (encodedPath === '') return undefined;
  const first = encodedPath.split('/')[0];
  const isDrive = /^[A-Za-z]:$/.test(first);
  const sessionPath = isDrive ? encodedPath : '/' + encodedPath;
  return `${SESSION_PREFIX}${encodeSegment(sessionId)}/${sessionPath}`;
}

/**
 * session scope 地址 → absolute scope 地址（与 toSessionFileAddress 互为逆运算）。
 *
 * Web 客户端上报工作台真实 tab 的 `contentId` 时调用：只接受当前 sessionId 下的
 * `dsh-resource://file/session/...` 地址，其他 tab 类型返回 undefined。盘符路径不加
 * 前导 `/`，UNC / POSIX 绝对路径补一个，与 absoluteFileAddress 的输出严格同口径。
 */
export function fromSessionFileAddress(address: string, sessionId: string): string | undefined {
  if (sessionId === '') return undefined;
  const prefix = `${SESSION_PREFIX}${encodeSegment(sessionId)}/`;
  if (!address.startsWith(prefix)) return undefined;
  const rest = address.slice(prefix.length);
  if (rest === '') return undefined;
  const first = rest.split('/')[0];
  const isDrive = /^[A-Za-z]:$/.test(first);
  return `${ABSOLUTE_PREFIX}${isDrive ? rest : '/' + rest.replace(/^\/+/, '')}`;
}
