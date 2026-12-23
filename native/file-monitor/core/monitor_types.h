#pragma once
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <string>
#include <vector>

namespace monitor {

enum class DragState {
  Idle,           // 空闲
  PressedOnItem,  // 左键按在文件项上，尚未超过拖动阈值
  Dragging        // 已判定为正在拖拽
};

const wchar_t* DragStateName(DragState s);

// 供界面轮询显示的实时状态快照
struct StatusSnapshot {
  POINT cursor{};
  std::wstring rootClass;                 // 光标下顶层窗口类名
  bool inBrowser = false;                 // 光标是否位于文件浏览器窗口内
  HWND browserHwnd = nullptr;
  std::wstring folderPath;                // 浏览器当前目录
  bool overItem = false;                  // 光标是否悬停在文件项上
  std::wstring hoverItemName;             // 悬停项的显示名
  bool hoverItemSelected = false;         // 悬停项是否被选中
  std::vector<std::wstring> selectedItems;// 浏览器当前选中的显示名列表
  DragState dragState = DragState::Idle;
  std::wstring dragSource;                // 拖拽源文件（全路径或显示名，'; ' 分隔）
  std::wstring dragTarget;                // 拖拽当前指向/落下目标
  bool dragEvidence = false;              // OLE 剪贴板 CF_HDROP 旁证是否命中
  bool monitoring = false;
};

enum class EventKind {
  BrowserEnter,     // 鼠标进入文件浏览器
  BrowserLeave,     // 鼠标离开文件浏览器
  SelectionChanged, // 选中项变化
  ItemPressed,      // 左键按下在文件项上
  DragStart,        // 拖拽开始
  DragEnd,          // 拖拽松手（投放）
  DragCancel        // 拖拽取消
};

const wchar_t* EventKindName(EventKind kind);

struct MonitorEvent {
  EventKind kind;
  std::wstring timestamp;  // HH:MM:SS.mmm
  std::wstring summary;    // 事件名
  std::wstring detail;     // 详情
};

std::wstring JoinStrings(const std::vector<std::wstring>& items, const wchar_t* sep);
std::wstring FormatTimeNow();

} // namespace monitor