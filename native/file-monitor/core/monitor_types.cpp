#include "monitor_types.h"

#include <cstdio>

namespace monitor {

const wchar_t* DragStateName(DragState s) {
  switch (s) {
    case DragState::Idle: return L"空闲";
    case DragState::PressedOnItem: return L"按在文件项上";
    case DragState::Dragging: return L"拖拽中";
  }
  return L"未知";
}

const wchar_t* EventKindName(EventKind kind) {
  switch (kind) {
    case EventKind::BrowserEnter: return L"进入文件浏览器";
    case EventKind::BrowserLeave: return L"离开文件浏览器";
    case EventKind::SelectionChanged: return L"选中变化";
    case EventKind::ItemPressed: return L"左键按下文件项";
    case EventKind::DragStart: return L"拖拽开始";
    case EventKind::DragEnd: return L"拖拽结束(投放)";
    case EventKind::DragCancel: return L"拖拽取消";
  }
  return L"未知事件";
}

std::wstring JoinStrings(const std::vector<std::wstring>& items, const wchar_t* sep) {
  std::wstring out;
  for (size_t i = 0; i < items.size(); ++i) {
    if (i) out += sep;
    out += items[i];
  }
  return out;
}

std::wstring FormatTimeNow() {
  SYSTEMTIME st{};
  GetLocalTime(&st);
  wchar_t buf[32];
  swprintf_s(buf, L"%02u:%02u:%02u.%03u", st.wHour, st.wMinute, st.wSecond, st.wMilliseconds);
  return buf;
}

} // namespace monitor