#include "shell_probe.h"

#include <ole2.h>
#include <shellapi.h>
#include <shlwapi.h>

namespace monitor {
namespace {

// 从 IShellWindows 提供的一个 IDispatch 读取窗口信息。
// 只接受类名为 CabinetWClass 的顶层窗口（即文件资源管理器文件夹窗口）。
bool FillFromDispatch(IDispatch* disp, BrowserWindowInfo& info) {
  IServiceProvider* sp = nullptr;
  if (FAILED(disp->QueryInterface(IID_PPV_ARGS(&sp))) || !sp) return false;

  bool ok = false;
  IShellBrowser* browser = nullptr;
  if (SUCCEEDED(sp->QueryService(SID_STopLevelBrowser, IID_PPV_ARGS(&browser))) && browser) {
    HWND hwnd = nullptr;
    if (SUCCEEDED(browser->GetWindow(&hwnd)) && hwnd) {
      // Win10/11 上 GetWindow 可能返回内层的 ShellTabWindowClass，需要向上取顶层窗口
      HWND root = GetAncestor(hwnd, GA_ROOT);
      if (root) hwnd = root;
      wchar_t cls[64] = L"";
      GetClassNameW(hwnd, cls, ARRAYSIZE(cls));
      if (wcscmp(cls, L"CabinetWClass") == 0 || wcscmp(cls, L"ExploreWClass") == 0) {
        info.hwnd = hwnd;

        IShellView* view = nullptr;
        if (SUCCEEDED(browser->QueryActiveShellView(&view)) && view) {
          IFolderView* fv = nullptr;
          if (SUCCEEDED(view->QueryInterface(IID_PPV_ARGS(&fv))) && fv) {
            // 当前目录
            PIDLIST_ABSOLUTE folderPidl = nullptr;
            IPersistFolder2* pf = nullptr;
            if (SUCCEEDED(fv->GetFolder(IID_PPV_ARGS(&pf))) && pf) {
              pf->GetCurFolder(&folderPidl);
              pf->Release();
            }
            if (folderPidl) {
              wchar_t buf[MAX_PATH * 2] = L"";
              if (SHGetPathFromIDListW(folderPidl, buf)) info.folderPath = buf;
            }

            // 选中项（相对当前目录的 PIDL）
            IEnumIDList* en = nullptr;
            if (SUCCEEDED(fv->Items(SVGIO_SELECTION, IID_PPV_ARGS(&en))) && en) {
              IShellFolder* parent = nullptr;
              if (SUCCEEDED(fv->GetFolder(IID_PPV_ARGS(&parent))) && parent) {
                PITEMID_CHILD child = nullptr;
                ULONG fetched = 0;
                while (en->Next(1, &child, &fetched) == S_OK && child && fetched == 1) {
                  STRRET sr{};
                  if (SUCCEEDED(parent->GetDisplayNameOf(child, SHGDN_NORMAL, &sr))) {
                    wchar_t nb[1024] = L"";
                    if (SUCCEEDED(StrRetToBufW(&sr, child, nb, ARRAYSIZE(nb)))) {
                      info.selectedNames.push_back(nb);
                    }
                  }
                  if (folderPidl) {
                    PIDLIST_ABSOLUTE abs = ILCombine(folderPidl, child);
                    if (abs) {
                      wchar_t pb[MAX_PATH * 2] = L"";
                      if (SHGetPathFromIDListW(abs, pb)) info.selectedPaths.push_back(pb);
                      CoTaskMemFree(abs);
                    }
                  }
                  CoTaskMemFree(child);
                  child = nullptr;
                  fetched = 0;
                }
                parent->Release();
              }
              en->Release();
            }

            if (folderPidl) CoTaskMemFree(folderPidl);
            fv->Release();
            ok = true;
          }
          view->Release();
        }
      }
    }
    browser->Release();
  }
  sp->Release();
  return ok;
}

} // namespace

bool ShellProbe::init() {
  if (shellWindows_) return true;
  HRESULT hr = CoCreateInstance(CLSID_ShellWindows, nullptr, CLSCTX_LOCAL_SERVER,
                                IID_PPV_ARGS(&shellWindows_));
  return SUCCEEDED(hr) && shellWindows_ != nullptr;
}

void ShellProbe::shutdown() {
  if (shellWindows_) {
    shellWindows_->Release();
    shellWindows_ = nullptr;
  }
}

std::vector<BrowserWindowInfo> ShellProbe::enumerate() {
  std::vector<BrowserWindowInfo> result;
  if (!shellWindows_) return result;

  long count = 0;
  if (FAILED(shellWindows_->get_Count(&count))) return result;

  for (long i = 0; i < count; ++i) {
    VARIANT v;
    VariantInit(&v);
    v.vt = VT_I4;
    v.lVal = i;
    IDispatch* disp = nullptr;
    if (FAILED(shellWindows_->Item(v, &disp)) || !disp) continue;
    BrowserWindowInfo info;
    if (FillFromDispatch(disp, info) && info.hwnd) {
      result.push_back(std::move(info));
    }
    disp->Release();
  }
  return result;
}

bool ShellProbe::queryWindow(HWND hwnd, BrowserWindowInfo& out) {
  if (!hwnd) return false;
  for (auto& w : enumerate()) {
    if (w.hwnd == hwnd) {
      out = std::move(w);
      return true;
    }
  }
  return false;
}

bool ShellProbe::OleClipboardFiles(std::vector<std::wstring>& files) {
  IDataObject* data = nullptr;
  if (FAILED(OleGetClipboard(&data)) || !data) return false;

  bool ok = false;
  FORMATETC fmt{};
  fmt.cfFormat = CF_HDROP;
  fmt.dwAspect = DVASPECT_CONTENT;
  fmt.lindex = -1;
  fmt.tymed = TYMED_HGLOBAL;
  STGMEDIUM stg{};
  if (SUCCEEDED(data->GetData(&fmt, &stg))) {
    HDROP drop = static_cast<HDROP>(GlobalLock(stg.hGlobal));
    if (drop) {
      UINT n = DragQueryFileW(drop, 0xFFFFFFFF, nullptr, 0);
      for (UINT i = 0; i < n; ++i) {
        wchar_t buf[MAX_PATH * 2] = L"";
        if (DragQueryFileW(drop, i, buf, ARRAYSIZE(buf))) files.push_back(buf);
      }
      GlobalUnlock(stg.hGlobal);
      ok = n > 0;
    }
    ReleaseStgMedium(&stg);
  }
  data->Release();
  return ok;
}

} // namespace monitor