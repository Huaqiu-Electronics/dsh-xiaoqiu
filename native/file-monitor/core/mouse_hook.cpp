#include "mouse_hook.h"

namespace monitor {
namespace {
HWND g_notifyWnd = nullptr;
UINT g_notifyMsg = 0;
bool g_leftDown = false;
}

bool MouseHook::install(HWND notifyWnd, UINT notifyMsg) {
  if (hook_) return true;
  g_notifyWnd = notifyWnd;
  g_notifyMsg = notifyMsg;
  g_leftDown = false;
  hook_ = SetWindowsHookExW(WH_MOUSE_LL, &MouseHook::HookProc, GetModuleHandleW(nullptr), 0);
  return hook_ != nullptr;
}

void MouseHook::uninstall() {
  if (hook_) {
    UnhookWindowsHookEx(hook_);
    hook_ = nullptr;
  }
}

LRESULT CALLBACK MouseHook::HookProc(int nCode, WPARAM wParam, LPARAM lParam) {
  if (nCode == HC_ACTION && lParam && g_notifyWnd) {
    const auto* ms = reinterpret_cast<const MSLLHOOKSTRUCT*>(lParam);
    bool forward = false;
    if (wParam == WM_LBUTTONDOWN) {
      g_leftDown = true;
      forward = true;
    } else if (wParam == WM_LBUTTONUP) {
      g_leftDown = false;
      forward = true;
    } else if (wParam == WM_MOUSEMOVE && g_leftDown) {
      // 只在按住左键期间转发移动事件，其余移动由轮询定时器处理
      forward = true;
    }
    if (forward) {
      auto* copy = new MSLLHOOKSTRUCT(*ms);
      if (!PostMessageW(g_notifyWnd, g_notifyMsg, wParam, reinterpret_cast<LPARAM>(copy))) {
        delete copy;
      }
    }
  }
  return CallNextHookEx(nullptr, nCode, wParam, lParam);
}

} // namespace monitor