#pragma once
#include <windows.h>
#include <objbase.h>
#include <ole2.h>
#include <UIAutomation.h>
#include <string>

namespace monitor {

struct UiaHit {
  bool haveElement = false;   // ElementFromPoint 是否成功
  bool isItem = false;        // 光标下是否是文件列表里的一个项
  bool isSelected = false;    // 该项是否被选中
  std::wstring itemName;      // 项的显示名
  std::wstring leafType;      // 最深元素的控件类型（调试用）
  HWND windowHwnd = nullptr;  // 祖先 Window 元素的 NativeWindowHandle
};

// UI Automation 探测：命中测试 + 向上回溯控件树，判断是否落在“列表中的项”上。
// 只在已初始化 COM（STA）的线程上使用。
class UiaProbe {
public:
  bool init();
  void shutdown();
  UiaHit hitTest(POINT pt);

  // 清除指定资源管理器窗口文件列表的选中状态，成功返回 true。
  // 必须在已 init 的 STA 线程上调用；内部尽力而为，失败静默返回 false，
  // 不抛异常、不影响调用方主流程。
  bool clearSelection(HWND hwnd);

private:
  IUIAutomation* uia_ = nullptr;
  IUIAutomationTreeWalker* walker_ = nullptr;
};

} // namespace monitor