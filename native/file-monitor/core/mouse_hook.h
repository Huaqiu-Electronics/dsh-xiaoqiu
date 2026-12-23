#pragma once
#include <windows.h>

namespace monitor {

// 全局低级鼠标钩子（WH_MOUSE_LL）。
// 钩子回调运行在安装它的线程上（必须是有消息循环的线程）。
// 回调里只做一件事：把关心的鼠标事件拷贝一份 PostMessage 给同一线程的隐藏窗口，
// 真正的处理在消息循环里进行，避免在钩子回调里做耗时操作触发系统超时。
class MouseHook {
public:
  bool install(HWND notifyWnd, UINT notifyMsg);
  void uninstall();

private:
  static LRESULT CALLBACK HookProc(int nCode, WPARAM wParam, LPARAM lParam);
  HHOOK hook_ = nullptr;
};

} // namespace monitor