// addon.cc -- Node-API surface for monitor_core.
//
// Design rules:
//   * monitor_core stays a pure Win32/COM static library. It is compiled into
//     this addon by binding.gyp (same /MD CRT as Node/Electron), never linked
//     as a prebuilt /MT .lib -- mixing CRTs would corrupt STL objects crossing
//     the addon boundary.
//   * Every exported function is synchronous and short: monitor_core already
//     owns its own STA thread and guards the shared snapshot/event queue with a
//     mutex, so the JS thread only does a brief lock + copy, never COM.
//   * HWND crosses the boundary as a hexadecimal string, never a JS number.
//   * Wide strings (UTF-16) are converted to UTF-8 for JS.

#include <node_api.h>

#include <windows.h>

#include <cstdio>
#include <memory>
#include <string>
#include <vector>

#include "monitor_core.h"

namespace {

// ---- one controller per addon instance ------------------------------------
std::unique_ptr<monitor::MonitorController> g_controller;

monitor::MonitorController* Controller() {
  if (!g_controller) {
    g_controller = std::make_unique<monitor::MonitorController>();
  }
  return g_controller.get();
}

// ---- N-API helpers --------------------------------------------------------
napi_value Undefined(napi_env env) {
  napi_value value = nullptr;
  napi_get_undefined(env, &value);
  return value;
}

napi_value Throw(napi_env env, const std::string& message) {
  napi_throw_error(env, nullptr, message.c_str());
  return nullptr;
}

napi_value Bool(napi_env env, bool value) {
  napi_value out = nullptr;
  napi_get_boolean(env, value, &out);
  return out;
}

napi_value Int(napi_env env, int32_t value) {
  napi_value out = nullptr;
  napi_create_int32(env, value, &out);
  return out;
}

napi_value NewObject(napi_env env) {
  napi_value out = nullptr;
  napi_create_object(env, &out);
  return out;
}

napi_value NewArray(napi_env env) {
  napi_value out = nullptr;
  napi_create_array(env, &out);
  return out;
}

void SetProp(napi_env env, napi_value object, const char* key, napi_value value) {
  napi_set_named_property(env, object, key, value);
}

void SetStringUtf8(napi_env env, napi_value object, const char* key,
                   const std::string& value) {
  napi_value v = nullptr;
  napi_create_string_utf8(env, value.data(), value.size(), &v);
  SetProp(env, object, key, v);
}

void SetBool(napi_env env, napi_value object, const char* key, bool value) {
  SetProp(env, object, key, Bool(env, value));
}

void SetInt(napi_env env, napi_value object, const char* key, int32_t value) {
  SetProp(env, object, key, Int(env, value));
}

void SetNull(napi_env env, napi_value object, const char* key) {
  napi_value v = nullptr;
  napi_get_null(env, &v);
  SetProp(env, object, key, v);
}

// UTF-16 -> UTF-8. Returns empty string on failure (never throws).
std::string ToUtf8(const std::wstring& wide) {
  if (wide.empty()) return std::string();
  const int size = ::WideCharToMultiByte(CP_UTF8, 0, wide.c_str(),
                                         static_cast<int>(wide.size()), nullptr, 0,
                                         nullptr, nullptr);
  if (size <= 0) return std::string();
  std::string out(static_cast<size_t>(size), '\0');
  ::WideCharToMultiByte(CP_UTF8, 0, wide.c_str(), static_cast<int>(wide.size()),
                        &out[0], size, nullptr, nullptr);
  return out;
}

// HWND as "0x…" string, like the reference win32-host addon.
std::string FormatHwnd(HWND hwnd) {
  char buf[32] = {0};
  std::snprintf(buf, sizeof(buf), "0x%llX",
                static_cast<unsigned long long>(reinterpret_cast<uintptr_t>(hwnd)));
  return std::string(buf);
}

napi_value BuildStatus(napi_env env, const monitor::StatusSnapshot& s) {
  napi_value out = NewObject(env);

  napi_value cursor = NewObject(env);
  SetInt(env, cursor, "x", static_cast<int32_t>(s.cursor.x));
  SetInt(env, cursor, "y", static_cast<int32_t>(s.cursor.y));
  SetProp(env, out, "cursor", cursor);

  SetStringUtf8(env, out, "rootClass", ToUtf8(s.rootClass));
  SetBool(env, out, "inBrowser", s.inBrowser);
  if (s.browserHwnd) {
    SetStringUtf8(env, out, "browserHwnd", FormatHwnd(s.browserHwnd));
  } else {
    SetNull(env, out, "browserHwnd");
  }
  SetStringUtf8(env, out, "folderPath", ToUtf8(s.folderPath));
  SetBool(env, out, "overItem", s.overItem);
  SetStringUtf8(env, out, "hoverItemName", ToUtf8(s.hoverItemName));
  SetBool(env, out, "hoverItemSelected", s.hoverItemSelected);

  napi_value selected = NewArray(env);
  for (size_t i = 0; i < s.selectedItems.size(); ++i) {
    const std::string item = ToUtf8(s.selectedItems[i]);
    napi_value v = nullptr;
    napi_create_string_utf8(env, item.data(), item.size(), &v);
    napi_set_element(env, selected, static_cast<uint32_t>(i), v);
  }
  SetProp(env, out, "selectedItems", selected);

  SetStringUtf8(env, out, "dragState", ToUtf8(monitor::DragStateName(s.dragState)));
  SetInt(env, out, "dragStateCode", static_cast<int32_t>(s.dragState));
  SetStringUtf8(env, out, "dragSource", ToUtf8(s.dragSource));
  SetStringUtf8(env, out, "dragTarget", ToUtf8(s.dragTarget));
  SetBool(env, out, "dragEvidence", s.dragEvidence);
  SetBool(env, out, "monitoring", s.monitoring);
  return out;
}

napi_value BuildEvent(napi_env env, const monitor::MonitorEvent& ev) {
  napi_value out = NewObject(env);
  SetStringUtf8(env, out, "kind", ToUtf8(monitor::EventKindName(ev.kind)));
  SetInt(env, out, "kindCode", static_cast<int32_t>(ev.kind));
  SetStringUtf8(env, out, "timestamp", ToUtf8(ev.timestamp));
  SetStringUtf8(env, out, "summary", ToUtf8(ev.summary));
  SetStringUtf8(env, out, "detail", ToUtf8(ev.detail));
  return out;
}

// ---- exported functions ---------------------------------------------------
napi_value Start(napi_env env, napi_callback_info info) {
  Controller()->start();
  return Bool(env, true);
}

napi_value Stop(napi_env env, napi_callback_info info) {
  if (g_controller) g_controller->stop();
  return Bool(env, true);
}

napi_value IsRunning(napi_env env, napi_callback_info info) {
  const bool running = g_controller && g_controller->status().monitoring;
  return Bool(env, running);
}

napi_value Status(napi_env env, napi_callback_info info) {
  if (!g_controller) {
    // Not started yet: return a neutral snapshot rather than throwing.
    monitor::StatusSnapshot empty;
    empty.monitoring = false;
    return BuildStatus(env, empty);
  }
  return BuildStatus(env, g_controller->status());
}

napi_value DrainEvents(napi_env env, napi_callback_info info) {
  napi_value out = NewArray(env);
  if (!g_controller) return out;
  std::vector<monitor::MonitorEvent> events = g_controller->drainEvents();
  for (size_t i = 0; i < events.size(); ++i) {
    napi_set_element(env, out, static_cast<uint32_t>(i), BuildEvent(env, events[i]));
  }
  return out;
}

// 请求清除资源管理器文件列表的选中状态。异步投递到监视线程 STA 执行，
// 立即返回；未启动监控时也是无操作。清除失败不影响调用方。
napi_value ClearSelection(napi_env env, napi_callback_info info) {
  if (g_controller) g_controller->clearSelection();
  return Bool(env, true);
}

// Stop the monitor thread when the JS environment is torn down (Electron
// reload / process exit), so a WH_MOUSE_LL hook never outlives its owner.
void CleanupHook(void* /*arg*/) {
  if (g_controller) {
    g_controller->stop();
    g_controller.reset();
  }
}

napi_value Init(napi_env env, napi_value exports) {
  napi_add_env_cleanup_hook(env, CleanupHook, nullptr);

  napi_property_descriptor descriptors[] = {
      {"start", nullptr, Start, nullptr, nullptr, nullptr, napi_default, nullptr},
      {"stop", nullptr, Stop, nullptr, nullptr, nullptr, napi_default, nullptr},
      {"isRunning", nullptr, IsRunning, nullptr, nullptr, nullptr, napi_default, nullptr},
      {"status", nullptr, Status, nullptr, nullptr, nullptr, napi_default, nullptr},
      {"drainEvents", nullptr, DrainEvents, nullptr, nullptr, nullptr, napi_default, nullptr},
      {"clearSelection", nullptr, ClearSelection, nullptr, nullptr, nullptr, napi_default, nullptr},
  };
  napi_define_properties(env, exports,
                         sizeof(descriptors) / sizeof(descriptors[0]),
                         descriptors);
  return exports;
}

}  // namespace

NAPI_MODULE_INIT() { return Init(env, exports); }
