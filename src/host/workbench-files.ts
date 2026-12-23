/**
 * 工作台当前已打开的文件地址（`dsh-resource://file/absolute/...`）。
 *
 * 数据源是 Web 客户端从 `sidebarRight.tabsIn(sessionId)` 读出的真实 tab，经
 * `POST /workbench-files` 上报；桌面 Helper 在弹确认框前读 `/state` 顶层的
 * `workbenchFiles` 做「已打开」判定，口径与 Web 端 `multi.ts` 一致（同一份真实 tab，
 * 不靠记忆猜）。
 *
 * 按 clientId 分桶 + TTL：多个网页实例各自上报，任一实例开着的视为已打开；
 * 网页关闭后 TTL 到期自动清除，避免陈旧列表让 Helper 以后都不弹窗。
 * host 只接受 absolute scope 的 dsh-resource 文件地址，不信任任意路径。
 * @module dsh-pet/src/host/workbench-files
 */

const ABSOLUTE_PREFIX = 'dsh-resource://file/absolute/';

/** 上报间隔 3s，TTL 留 5 倍余量：短时卡顿不误清，关网页后 15s 内必失效。 */
const TTL_MS = 15_000;

interface Bucket {
  readonly files: Set<string>;
  seen: number;
}

export class WorkbenchFilesStore {
  // declare + 构造器赋值：避免降级出 @oxc-project/runtime 外部 helper（同 PollStateStore）。
  declare private readonly byClient: Map<string, Bucket>;

  constructor() {
    this.byClient = new Map();
  }

  /** 一个网页实例上报当前已打开的文件地址；非法/非 absolute 地址静默忽略。 */
  report(clientId: string, addresses: readonly unknown[]): void {
    if (typeof clientId !== 'string' || clientId === '') return;
    const files = new Set<string>();
    for (const address of addresses) {
      if (typeof address !== 'string' || !address.startsWith(ABSOLUTE_PREFIX)) continue;
      if (address.length > ABSOLUTE_PREFIX.length) files.add(address);
    }
    this.byClient.set(clientId, { files, seen: Date.now() });
    this.prune();
  }

  /** 所有实例当前已打开地址的并集（absolute scope）。 */
  read(): string[] {
    this.prune();
    const all = new Set<string>();
    for (const bucket of this.byClient.values()) {
      for (const file of bucket.files) all.add(file);
    }
    return [...all];
  }

  /** 某个 absolute scope 地址是否已在任一网页实例的工作台打开。
   *  Windows 路径大小写不敏感：资源管理器返回的盘符/目录大小写可能与工作台 tab 不同，
   *  统一转小写后比较，避免 `.kicad_pro` 与同名 `.kicad_sch` 因为大小写差异反复弹窗。 */
  has(address: string): boolean {
    const target = address.toLowerCase();
    for (const file of this.read()) {
      if (file.toLowerCase() === target) return true;
    }
    return false;
  }

  /** 网页卸载时主动清空该实例的上报。 */
  remove(clientId: string): void {
    this.byClient.delete(clientId);
  }

  private prune(): void {
    const now = Date.now();
    for (const [id, bucket] of this.byClient) {
      if (now - bucket.seen > TTL_MS) this.byClient.delete(id);
    }
  }
}
