#include "uia_probe.h"

#include <objbase.h>

namespace monitor {
namespace {

std::wstring ControlTypeText(CONTROLTYPEID id) {
  switch (id) {
    case UIA_ListItemControlTypeId: return L"ListItem";
    case UIA_TreeItemControlTypeId: return L"TreeItem";
    case UIA_DataItemControlTypeId: return L"DataItem";
    case UIA_ListControlTypeId: return L"List";
    case UIA_TreeControlTypeId: return L"Tree";
    case UIA_DataGridControlTypeId: return L"DataGrid";
    case UIA_TableControlTypeId: return L"Table";
    case UIA_WindowControlTypeId: return L"Window";
    case UIA_PaneControlTypeId: return L"Pane";
    case UIA_GroupControlTypeId: return L"Group";
    case UIA_TextControlTypeId: return L"Text";
    case UIA_ImageControlTypeId: return L"Image";
    default: return L"Type#" + std::to_wstring(id);
  }
}

bool IsItemType(CONTROLTYPEID id) {
  return id == UIA_ListItemControlTypeId || id == UIA_TreeItemControlTypeId ||
         id == UIA_DataItemControlTypeId;
}

} // namespace

bool UiaProbe::init() {
  if (uia_) return true;
  HRESULT hr = CoCreateInstance(__uuidof(CUIAutomation), nullptr, CLSCTX_INPROC_SERVER,
                                IID_PPV_ARGS(&uia_));
  if (FAILED(hr) || !uia_) return false;
  uia_->get_ControlViewWalker(&walker_);
  return true;
}

void UiaProbe::shutdown() {
  if (walker_) {
    walker_->Release();
    walker_ = nullptr;
  }
  if (uia_) {
    uia_->Release();
    uia_ = nullptr;
  }
}

UiaHit UiaProbe::hitTest(POINT pt) {
  UiaHit hit;
  if (!uia_) return hit;

  IUIAutomationElement* el = nullptr;
  HRESULT hr = uia_->ElementFromPoint(pt, &el);
  if (FAILED(hr) || !el) return hit;
  hit.haveElement = true;

  // 候选“项”：遇到 ListItem/TreeItem/DataItem 时记录最近的一个，
  // 随后继续向上走，直到确认它属于 List/DataGrid（有效）还是 Tree（导航树，不算文件项）。
  bool hasCandidate = false;
  std::wstring candName;
  bool candSelected = false;

  // 从命中元素开始向上回溯
  IUIAutomationElement* cur = el;
  cur->AddRef();
  for (int depth = 0; depth < 20 && cur; ++depth) {
    CONTROLTYPEID ct = 0;
    cur->get_CurrentControlType(&ct);
    if (depth == 0) hit.leafType = ControlTypeText(ct);

    if (ct == UIA_WindowControlTypeId) {
      UIA_HWND h = nullptr;
      cur->get_CurrentNativeWindowHandle(&h);
      hit.windowHwnd = reinterpret_cast<HWND>(h);
      break;
    }

    if (IsItemType(ct) && !hasCandidate) {
      hasCandidate = true;
      BSTR name = nullptr;
      if (SUCCEEDED(cur->get_CurrentName(&name)) && name) {
        candName = name;
        SysFreeString(name);
      }
      IUIAutomationSelectionItemPattern* pat = nullptr;
      if (SUCCEEDED(cur->GetCurrentPatternAs(UIA_SelectionItemPatternId, IID_PPV_ARGS(&pat))) && pat) {
        BOOL sel = FALSE;
        pat->get_CurrentIsSelected(&sel);
        candSelected = (sel != FALSE);
        pat->Release();
      }
    } else if (ct == UIA_ListControlTypeId || ct == UIA_DataGridControlTypeId) {
      if (hasCandidate) {
        hit.isItem = true;
        hit.itemName = candName;
        hit.isSelected = candSelected;
      }
      // 继续向上只为拿到 Window 句柄
      hasCandidate = false;
    } else if (ct == UIA_TreeControlTypeId) {
      // 位于树控件（如资源管理器左侧导航栏）内，不算文件项
      hasCandidate = false;
    }

    IUIAutomationElement* parent = nullptr;
    if (walker_) walker_->GetParentElement(cur, &parent);
    cur->Release();
    cur = parent;
  }

  if (cur) cur->Release();
  el->Release();
  return hit;
}

bool UiaProbe::clearSelection(HWND hwnd) {
  if (!uia_ || !hwnd || !::IsWindow(hwnd)) return false;

  IUIAutomationElement* root = nullptr;
  if (FAILED(uia_->ElementFromHandle(hwnd, &root)) || !root) return false;

  bool cleared = false;
  IUIAutomationElementArray* items = nullptr;
  IUIAutomationCondition* condList = nullptr;
  IUIAutomationCondition* condData = nullptr;
  IUIAutomationCondition* condTree = nullptr;
  IUIAutomationCondition* condListOrData = nullptr;
  IUIAutomationCondition* condAll = nullptr;
  VARIANT var{};
  VariantInit(&var);
  var.vt = VT_I4;

  do {
    // 文件项在资源管理器里是 ListItem（大图标/列表）或 DataItem（详细信息），
    // 左侧导航树是 TreeItem。三者都可能持有 SelectionItemPattern，全部覆盖。
    var.lVal = UIA_ListItemControlTypeId;
    if (FAILED(uia_->CreatePropertyCondition(UIA_ControlTypePropertyId, var, &condList))) break;
    var.lVal = UIA_DataItemControlTypeId;
    if (FAILED(uia_->CreatePropertyCondition(UIA_ControlTypePropertyId, var, &condData))) break;
    var.lVal = UIA_TreeItemControlTypeId;
    if (FAILED(uia_->CreatePropertyCondition(UIA_ControlTypePropertyId, var, &condTree))) break;
    if (FAILED(uia_->CreateOrCondition(condList, condData, &condListOrData))) break;
    if (FAILED(uia_->CreateOrCondition(condListOrData, condTree, &condAll))) break;

    // FindAll 属于 IUIAutomationElement，在窗口根元素上查找全部后代项。
    if (FAILED(root->FindAll(TreeScope_Descendants, condAll, &items)) || !items) break;

    int count = 0;
    items->get_Length(&count);
    for (int i = 0; i < count; ++i) {
      IUIAutomationElement* item = nullptr;
      if (FAILED(items->GetElement(i, &item)) || !item) continue;
      IUIAutomationSelectionItemPattern* pattern = nullptr;
      if (SUCCEEDED(item->GetCurrentPatternAs(UIA_SelectionItemPatternId,
                                               IID_PPV_ARGS(&pattern))) &&
          pattern) {
        BOOL selected = FALSE;
        pattern->get_CurrentIsSelected(&selected);
        if (selected && SUCCEEDED(pattern->RemoveFromSelection())) cleared = true;
        pattern->Release();
      }
      item->Release();
    }
  } while (false);

  if (items) items->Release();
  if (condAll) condAll->Release();
  if (condListOrData) condListOrData->Release();
  if (condTree) condTree->Release();
  if (condData) condData->Release();
  if (condList) condList->Release();
  root->Release();
  return cleared;
}

} // namespace monitor