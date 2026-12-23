#pragma once
#include "monitor_types.h"
#include "mouse_hook.h"
#include "shell_probe.h"
#include "uia_probe.h"

#include <atomic>
#include <deque>
#include <mutex>
#include <thread>
#include <vector>

namespace monitor {

// 监视控制器：内部起一条专用线程（STA + 消息循环），
//  - 安装 WH_MOUSE_LL 低级鼠标钩子捕获按键过程
//  - 80ms 定时器轮询光标位置、资源管理器窗口/选中项、UIA 命中项
//  - 维护拖拽状态机（Idle → PressedOnItem → Dragging → Idle）
// 界面线程通过 status() / drainEvents() 轮询结果，不直接触碰任何 COM 对象。
class MonitorController {
public:
  MonitorController();
  ~MonitorController();

  void start();
  void stop();

  StatusSnapshot status() const;
  std::vector<MonitorEvent> drainEvents();

  // 请求清除资源管理器文件列表的选中状态（供弹窗时调用）。
  // 线程安全：仅向监视线程投递消息，不触碰任何 COM 对象；清除在 STA 线程异步完成。
  void clearSelection();

private:
  void threadMain();
  void onMouse(WPARAM msg, const MSLLHOOKSTRUCT& ms);
  void onTick();
  void onClearSelection();
  void beginDrag();
  void finishDrag(POINT pt, bool cancelled);
  std::wstring describeDropTarget(POINT pt);
  const BrowserWindowInfo* findBrowser(HWND hwnd) const;
  void pushEvent(EventKind kind, const std::wstring& summary, const std::wstring& detail);

  // ---- 线程管理 ----
  std::thread thread_;
  std::atomic<bool> running_{false};
  std::atomic<DWORD> threadId_{0};
  HWND hwnd_ = nullptr;  // 监视线程的隐藏消息窗口

  // ---- 仅监视线程访问 ----
  MouseHook hook_;
  UiaProbe uia_;
  ShellProbe shell_;
  std::vector<BrowserWindowInfo> browsers_;
  StatusSnapshot snap_;

  // 最近一次发生选中变化的资源管理器窗口：清除选中要作用于当初那个窗口，
  // 而非弹窗时鼠标所在的窗口（那时鼠标已离开资源管理器）。
  HWND selectionBrowserHwnd_ = nullptr;

  DragState dragState_ = DragState::Idle;
  POINT pressPt_{};
  HWND pressedBrowserHwnd_ = nullptr;
  std::wstring pressedItem_;
  std::wstring pressedFolder_;
  std::vector<std::wstring> pressSelectionNames_;
  std::vector<std::wstring> pressSelectionPaths_;
  std::wstring dragSourceText_;
  std::vector<std::wstring> dragSourceNames_;
  bool dragEvidence_ = false;

  // ---- 与界面线程共享 ----
  mutable std::mutex mutex_;
  StatusSnapshot shared_;
  std::deque<MonitorEvent> events_;
};

} // namespace monitor