#include "monitor_core.h"

#include <ole2.h>
#include <shlwapi.h>
#include <algorithm>
#include <cmath>

namespace monitor {
namespace {

constexpr UINT WM_APP_MOUSE = WM_APP + 1;
constexpr UINT WM_APP_STOP = WM_APP + 2;
constexpr UINT WM_APP_CLEAR_SELECTION = WM_APP + 3;
constexpr UINT_PTR kPollTimerId = 1;
constexpr UINT kPollIntervalMs = 80;

HWND RootWindowAt(POINT pt) {
  HWND h = WindowFromPoint(pt);
  if (!h) return nullptr;
  HWND root = GetAncestor(h, GA_ROOT);
  return root ? root : h;
}

std::wstring ProcessExeNameForWindow(HWND hwnd) {
  DWORD pid = 0;
  GetWindowThreadProcessId(hwnd, &pid);
  if (!pid) return L"";
  HANDLE h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
  if (!h) return L"";
  wchar_t buf[MAX_PATH * 2] = L"";
  DWORD size = ARRAYSIZE(buf);
  std::wstring name;
  if (QueryFullProcessImageNameW(h, 0, buf, &size)) {
    const wchar_t* base = wcsrchr(buf, L'\\');
    name = base ? (base + 1) : buf;
  }
  CloseHandle(h);
  return name;
}

} // namespace

MonitorController::MonitorController() {
  snap_.monitoring = true;
  shared_.monitoring = true;
}

MonitorController::~MonitorController() {
  stop();
}

void MonitorController::start() {
  if (running_.exchange(true)) return;
  threadId_.store(0);
  thread_ = std::thread(&MonitorController::threadMain, this);
}

void MonitorController::stop() {
  if (!running_.load()) return;
  // 等待监视线程的记录线程 ID 就绪（此时其消息队列已创建）
  for (int i = 0; i < 400 && threadId_.load() == 0; ++i) Sleep(5);
  DWORD tid = threadId_.load();
  if (tid != 0) PostThreadMessageW(tid, WM_APP_STOP, 0, 0);
  if (thread_.joinable()) thread_.join();
  running_ = false;
  {
    std::lock_guard<std::mutex> lock(mutex_);
    snap_.monitoring = false;
    shared_.monitoring = false;
  }
}

void MonitorController::threadMain() {
  // 先强制创建本线程的消息队列，再公布线程 ID，保证 stop() 的 PostThreadMessage 不会丢
  MSG peekMsg{};
  PeekMessageW(&peekMsg, nullptr, WM_USER, WM_USER, PM_NOREMOVE);
  threadId_.store(GetCurrentThreadId());

  // 本线程使用单线程套间（OLE STA）：UIA 客户端、Shell COM、OleGetClipboard 都在本线程调用
  OleInitialize(nullptr);
  uia_.init();
  shell_.init();

  WNDCLASSW wc{};
  wc.lpfnWndProc = DefWindowProcW;
  wc.hInstance = GetModuleHandleW(nullptr);
  wc.lpszClassName = L"FileMonitorHiddenWnd";
  RegisterClassW(&wc);

  hwnd_ = CreateWindowExW(0, L"FileMonitorHiddenWnd", L"", 0, 0, 0, 0, 0,
                          HWND_MESSAGE, nullptr, wc.hInstance, nullptr);
  if (hwnd_) {
    hook_.install(hwnd_, WM_APP_MOUSE);
    SetTimer(hwnd_, kPollTimerId, kPollIntervalMs, nullptr);
  }

  MSG msg{};
  while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
    if (msg.message == WM_APP_MOUSE) {
      auto* ms = reinterpret_cast<MSLLHOOKSTRUCT*>(msg.lParam);
      if (ms) {
        onMouse(msg.wParam, *ms);
        delete ms;
      }
    } else if (msg.message == WM_TIMER && msg.hwnd == hwnd_) {
      onTick();
    } else if (msg.message == WM_APP_CLEAR_SELECTION) {
      onClearSelection();
    } else if (msg.message == WM_APP_STOP) {
      break;
    } else {
      TranslateMessage(&msg);
      DispatchMessageW(&msg);
    }
  }

  if (hwnd_) {
    KillTimer(hwnd_, kPollTimerId);
    hook_.uninstall();
    DestroyWindow(hwnd_);
    hwnd_ = nullptr;
  }
  UnregisterClassW(L"FileMonitorHiddenWnd", wc.hInstance);
  uia_.shutdown();
  shell_.shutdown();
  OleUninitialize();
}

const BrowserWindowInfo* MonitorController::findBrowser(HWND hwnd) const {
  if (!hwnd) return nullptr;
  for (const auto& w : browsers_) {
    if (w.hwnd == hwnd) return &w;
  }
  return nullptr;
}

void MonitorController::pushEvent(EventKind kind, const std::wstring& summary,
                                  const std::wstring& detail) {
  MonitorEvent ev;
  ev.kind = kind;
  ev.timestamp = FormatTimeNow();
  ev.summary = summary;
  ev.detail = detail;
  std::lock_guard<std::mutex> lock(mutex_);
  events_.push_back(std::move(ev));
  if (events_.size() > 5000) events_.pop_front();
}

void MonitorController::onMouse(WPARAM msg, const MSLLHOOKSTRUCT& ms) {
  const POINT pt = ms.pt;

  if (msg == WM_LBUTTONDOWN) {
    // 左键按下：刷新资源管理器窗口列表，确认光标在某个文件夹窗口上且正悬停在文件项
    browsers_ = shell_.enumerate();
    HWND root = RootWindowAt(pt);
    const BrowserWindowInfo* b = findBrowser(root);
    if (!b) return;

    UiaHit hit = uia_.hitTest(pt);
    if (!hit.isItem) return;

    dragState_ = DragState::PressedOnItem;
    pressPt_ = pt;
    pressedBrowserHwnd_ = b->hwnd;
    selectionBrowserHwnd_ = b->hwnd;  // 记下选中/拖拽来源窗口，供弹窗时清除选中
    pressedItem_ = hit.itemName;
    pressedFolder_ = b->folderPath;
    pressSelectionNames_ = b->selectedNames;
    pressSelectionPaths_ = b->selectedPaths;

    std::wstring detail = L"项: " + hit.itemName +
                          (hit.isSelected ? L"  [已选中]" : L"  [未选中]") +
                          L"    目录: " + b->folderPath;
    pushEvent(EventKind::ItemPressed, L"左键按下文件项", detail);
    return;
  }

  if (msg == WM_MOUSEMOVE) {
    if (dragState_ == DragState::PressedOnItem) {
      int dx = std::abs(pt.x - pressPt_.x);
      int dy = std::abs(pt.y - pressPt_.y);
      if (dx > GetSystemMetrics(SM_CXDRAG) || dy > GetSystemMetrics(SM_CYDRAG)) {
        beginDrag();
      }
    }
    return;
  }

  if (msg == WM_LBUTTONUP) {
    if (dragState_ == DragState::PressedOnItem) {
      dragState_ = DragState::Idle;  // 普通点击，不构成拖拽
    } else if (dragState_ == DragState::Dragging) {
      finishDrag(pt, false);
    }
  }
}

void MonitorController::beginDrag() {
  dragState_ = DragState::Dragging;

  // 以“越过拖动阈值时”的选中集为准；若按下项不在其中（按下的是未选中项），退回按下项本身
  std::vector<std::wstring> names;
  std::vector<std::wstring> paths;
  BrowserWindowInfo fresh;
  if (shell_.queryWindow(pressedBrowserHwnd_, fresh)) {
    bool contains = false;
    for (const auto& n : fresh.selectedNames) {
      if (n == pressedItem_) {
        contains = true;
        break;
      }
    }
    if (contains) {
      names = fresh.selectedNames;
      paths = fresh.selectedPaths;
    }
  }
  if (names.empty()) {
    names.push_back(pressedItem_);
  }

  dragSourceNames_ = names;
  dragSourceText_ = JoinStrings(paths.empty() ? names : paths, L"; ");

  // 旁证：OLE 内部剪贴板是否携带 CF_HDROP（拖拽期间由源进程提供）
  std::vector<std::wstring> evFiles;
  dragEvidence_ = ShellProbe::OleClipboardFiles(evFiles);

  std::wstring detail = L"源: " + dragSourceText_;
  if (dragEvidence_ && !evFiles.empty()) {
    detail += L"    [旁证: OLE剪贴板含 " + std::to_wstring(evFiles.size()) + L" 个文件: " +
              JoinStrings(evFiles, L"; ") + L"]";
  } else {
    detail += L"    [旁证: 未确认，按行为推断]";
  }
  pushEvent(EventKind::DragStart, L"拖拽开始", detail);
}

void MonitorController::finishDrag(POINT pt, bool cancelled) {
  const bool wasDragging = (dragState_ == DragState::Dragging);
  dragState_ = DragState::Idle;
  if (!wasDragging) return;

  if (cancelled) {
    pushEvent(EventKind::DragCancel, L"拖拽取消",
              L"源: " + dragSourceText_ + L"    (检测到 Esc / 拖拽中断)");
    snap_.dragTarget.clear();
  } else {
    std::wstring target = describeDropTarget(pt);
    pushEvent(EventKind::DragEnd, L"拖拽结束(投放)",
              L"源: " + dragSourceText_ + L"    -> 目标: " + target);
    snap_.dragTarget = target;
  }
  snap_.dragSource.clear();
  dragSourceText_.clear();
  dragSourceNames_.clear();
  dragEvidence_ = false;
}

std::wstring MonitorController::describeDropTarget(POINT pt) {
  HWND root = RootWindowAt(pt);
  if (!root) return L"(无窗口)";
  wchar_t cls[128] = L"";
  GetClassNameW(root, cls, ARRAYSIZE(cls));

  // 1) 本 Demo 自己的窗口
  if (wcscmp(cls, L"FileMonitorMainWnd") == 0) {
    return L"本程序窗口 [FileMonitor]";
  }
  // 2) 桌面
  if (wcscmp(cls, L"Progman") == 0 || wcscmp(cls, L"WorkerW") == 0) {
    return L"桌面";
  }
  // 3) 资源管理器文件夹窗口
  if (wcscmp(cls, L"CabinetWClass") == 0) {
    BrowserWindowInfo info;
    if (shell_.queryWindow(root, info)) {
      std::wstring t = info.folderPath.empty() ? L"(非文件系统目录)" : info.folderPath;
      UiaHit hit = uia_.hitTest(pt);
      if (hit.isItem && !hit.itemName.empty()) {
        t += L"\\" + hit.itemName + L" (窗口内项)";
      }
      return L"资源管理器: " + t;
    }
  }
  // 4) 其他窗口
  wchar_t title[256] = L"";
  GetWindowTextW(root, title, ARRAYSIZE(title));
  std::wstring exe = ProcessExeNameForWindow(root);
  std::wstring desc = L"其他窗口: ";
  desc += cls;
  if (title[0]) {
    desc += L" \"" + std::wstring(title) + L"\"";
  }
  if (!exe.empty()) {
    desc += L" (" + exe + L")";
  }
  return desc;
}

void MonitorController::onTick() {
  POINT pt{};
  GetCursorPos(&pt);
  HWND root = RootWindowAt(pt);
  wchar_t cls[128] = L"";
  if (root) GetClassNameW(root, cls, ARRAYSIZE(cls));

  // 每次 tick 重新枚举 shell 窗口，拿最新的目录与选中集
  browsers_ = shell_.enumerate();
  const BrowserWindowInfo* b = nullptr;
  if (root && wcscmp(cls, L"CabinetWClass") == 0) {
    b = findBrowser(root);
  }
  const bool inBrowser = (b != nullptr);

  snap_.cursor = pt;
  snap_.rootClass = cls;

  if (inBrowser && !snap_.inBrowser) {
    pushEvent(EventKind::BrowserEnter, L"进入文件浏览器", L"目录: " + b->folderPath);
  } else if (!inBrowser && snap_.inBrowser) {
    pushEvent(EventKind::BrowserLeave, L"离开文件浏览器", L"原目录: " + snap_.folderPath);
  }
  snap_.inBrowser = inBrowser;
  snap_.browserHwnd = inBrowser ? b->hwnd : nullptr;

  if (inBrowser) {
    snap_.folderPath = b->folderPath;
    if (!b->selectedNames.empty()) selectionBrowserHwnd_ = b->hwnd;
    if (b->selectedNames != snap_.selectedItems) {
      snap_.selectedItems = b->selectedNames;
      if (snap_.selectedItems.empty()) {
        pushEvent(EventKind::SelectionChanged, L"选中变化", L"(无选中项)    目录: " + b->folderPath);
      } else {
        const std::wstring detail = (b->selectedPaths.size() == b->selectedNames.size())
                                        ? JoinStrings(b->selectedPaths, L"; ")
                                        : JoinStrings(b->selectedNames, L"; ");
        pushEvent(EventKind::SelectionChanged, L"选中变化", detail);
      }
    }

    UiaHit hit = uia_.hitTest(pt);
    snap_.overItem = hit.isItem;
    snap_.hoverItemName = hit.isItem ? hit.itemName : L"";
    snap_.hoverItemSelected = hit.isItem && hit.isSelected;
  } else {
    snap_.folderPath.clear();
    snap_.selectedItems.clear();
    snap_.overItem = false;
    snap_.hoverItemName.clear();
    snap_.hoverItemSelected = false;
  }

  // 拖拽终止判定：Esc 取消，或左键已非按下状态（兜底漏掉的 up 事件）
  if (dragState_ == DragState::Dragging) {
    if (GetAsyncKeyState(VK_ESCAPE) & 0x8000) {
      finishDrag(pt, true);
    } else if (!(GetAsyncKeyState(VK_LBUTTON) & 0x8000)) {
      finishDrag(pt, false);
    }
  }

  snap_.dragState = dragState_;
  snap_.dragEvidence = dragEvidence_;
  if (dragState_ == DragState::Dragging) {
    snap_.dragSource = dragSourceText_;
    snap_.dragTarget = describeDropTarget(pt);
  } else if (dragState_ == DragState::PressedOnItem) {
    snap_.dragSource = pressedItem_;
    snap_.dragTarget.clear();
  }

  {
    std::lock_guard<std::mutex> lock(mutex_);
    shared_ = snap_;
  }
}

void MonitorController::clearSelection() {
  // 界面线程：只投递消息，绝不触碰 COM / UIA（那些必须在监视线程 STA 内）。
  const DWORD tid = threadId_.load();
  if (tid != 0) PostThreadMessageW(tid, WM_APP_CLEAR_SELECTION, 0, 0);
}

void MonitorController::onClearSelection() {
  // 监视线程 STA：对当初发生选中的那个窗口清除文件列表选中状态。
  // 清除失败静默降级——绝不影响弹窗主流程，也不改 snap_（下一次 tick 会自然反映真实选中）。
  if (!selectionBrowserHwnd_) return;
  uia_.clearSelection(selectionBrowserHwnd_);
}

StatusSnapshot MonitorController::status() const {
  std::lock_guard<std::mutex> lock(mutex_);
  return shared_;
}

std::vector<MonitorEvent> MonitorController::drainEvents() {
  std::vector<MonitorEvent> out;
  std::lock_guard<std::mutex> lock(mutex_);
  out.reserve(events_.size());
  while (!events_.empty()) {
    out.push_back(std::move(events_.front()));
    events_.pop_front();
  }
  return out;
}

} // namespace monitor