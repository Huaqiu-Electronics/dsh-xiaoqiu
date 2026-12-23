/**
 * 文件监控服务：持有 150ms 轮询与事件缓冲。
 *
 * 原生 addon 是同步的，JS 侧定时 drainEvents() 把事件搬进有上限的缓冲，
 * 业务侧再按拍取走。addon 缺失时不抛在 import 期，而是在 start()/status() 抛，
 * 由上层工厂降级为日志告警。
 *
 * @module dsh-pet/src/host/file-monitor/service
 */
import { loadMonitorAddon, type MonitorAddon, type MonitorEvent, type MonitorStatus } from './addon.ts';

/** 轮询间隔（毫秒）。 */
export const POLL_MS = 150;

/** 缓冲上限：慢消费者不能让事件无限堆积。 */
export const MAX_BUFFERED_EVENTS = 500;

export interface FileMonitorService {
  start(): void;
  stop(): void;
  isRunning(): boolean;
  status(): MonitorStatus | null;
  drainEvents(): MonitorEvent[];
  /** 请求清除资源管理器选中；异步执行，失败静默。 */
  clearSelection(): void;
  dispose(): void;
}

export interface CreateServiceOptions {
  /** 测试注入的假 addon；缺省用真实预编译模块。 */
  addonOverride?: MonitorAddon;
  pollMs?: number;
}

function assertAddon(addon: MonitorAddon | null, error: string | null): asserts addon is MonitorAddon {
  if (addon === null) throw new Error(error ?? '文件监控 addon 不可用');
}

/** 创建服务；不因原生模块缺失而抛错，调用 start() 时才暴露原因。 */
export function createFileMonitorService(options: CreateServiceOptions = {}): FileMonitorService {
  const loaded =
    options.addonOverride === undefined ? loadMonitorAddon() : { addon: options.addonOverride, error: null };
  const native = loaded.addon;
  const pollMs = options.pollMs ?? POLL_MS;
  let buffer: MonitorEvent[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;
  let stopped = true;

  function poll(): void {
    if (native === null || stopped) return;
    try {
      const events = native.drainEvents();
      if (events.length === 0) return;
      const merged = buffer.concat(events);
      buffer = merged.length > MAX_BUFFERED_EVENTS ? merged.slice(merged.length - MAX_BUFFERED_EVENTS) : merged;
    } catch {
      // 原生 drain 是尽力而为：一次瞬时失败不能杀掉轮询循环。
    }
  }

  function startPolling(): void {
    if (timer !== null) return;
    timer = setInterval(poll, pollMs);
    timer.unref?.();
  }

  function stopPolling(): void {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
  }

  return {
    start(): void {
      assertAddon(native, loaded.error);
      native.start();
      stopped = false;
      startPolling();
    },
    stop(): void {
      if (native === null) return;
      native.stop();
      stopPolling();
      stopped = true;
    },
    isRunning(): boolean {
      if (native === null) return false;
      try {
        return native.isRunning();
      } catch {
        return false;
      }
    },
    status(): MonitorStatus | null {
      assertAddon(native, loaded.error);
      return native.status();
    },
    drainEvents(): MonitorEvent[] {
      const taken = buffer;
      buffer = [];
      return taken;
    },
    clearSelection(): void {
      if (native === null || typeof native.clearSelection !== 'function') return;
      try {
        native.clearSelection();
      } catch {
        // 清除选中是尽力而为：失败不影响弹窗主流程。
      }
    },
    dispose(): void {
      stopPolling();
      if (native !== null && !stopped) {
        try {
          native.stop();
        } catch {
          // 卸载时尽力而为。
        }
      }
      buffer = [];
      stopped = true;
    },
  };
}
