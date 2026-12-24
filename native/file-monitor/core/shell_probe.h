#pragma once
#include <windows.h>
#include <objbase.h>
#include <ole2.h>
#include <exdisp.h>
#include <shlobj.h>
#include <shobjidl.h>
#include <shlguid.h>
#include <string>
#include <vector>

namespace monitor {

struct BrowserWindowInfo {
  HWND hwnd = nullptr;
  std::wstring folderPath;                    // 当前目录（非文件系统路径时为空）
  std::vector<std::wstring> selectedNames;    // 选中项的显示名
  std::vector<std::wstring> selectedPaths;    // 选中项的全路径（与 selectedNames 对齐，可能缺失）
};

// Shell COM 探测：通过 IShellWindows 枚举文件资源管理器窗口，
// 读取每个窗口的 HWND、当前目录、选中项。
// 只在已初始化 OLE（STA）的线程上使用。
class ShellProbe {
public:
  bool init();
  void shutdown();

  // 枚举所有打开的“文件夹窗口”（仅 CabinetWClass）
  std::vector<BrowserWindowInfo> enumerate();

  // 查询指定 HWND 对应的文件夹窗口，找不到返回 false
  bool queryWindow(HWND hwnd, BrowserWindowInfo& out);

  // 拖拽旁证：拖拽期间 OLE 内部剪贴板里可能挂着带 CF_HDROP 的数据对象。
  // 命中则填充 files 并返回 true；未确认返回 false（不阻塞判定，仅作旁证）。
  static bool OleClipboardFiles(std::vector<std::wstring>& files);

private:
  IShellWindows* shellWindows_ = nullptr;
};

} // namespace monitor