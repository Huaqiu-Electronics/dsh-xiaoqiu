{
  "targets": [
    {
      "target_name": "monitor_addon",
      "sources": [
        "addon.cc",
        "core/monitor_types.cpp",
        "core/mouse_hook.cpp",
        "core/uia_probe.cpp",
        "core/shell_probe.cpp",
        "core/monitor_core.cpp"
      ],
      "include_dirs": [
        "core"
      ],
      "defines": [
        "NAPI_VERSION=8",
        "WIN32_LEAN_AND_MEAN",
        "NOMINMAX",
        "UNICODE",
        "_UNICODE",
        "WINVER=0x0A00",
        "_WIN32_WINNT=0x0A00"
      ],
      "libraries": [
        "-l ole32.lib",
        "-l oleaut32.lib",
        "-l uuid.lib",
        "-l user32.lib",
        "-l shell32.lib",
        "-l shlwapi.lib",
        "-l advapi32.lib"
      ],
      "msvs_settings": {
        "VCCLCompilerTool": {
          "AdditionalOptions": [
            "/std:c++17",
            "/permissive-",
            "/utf-8",
            "/W4"
          ],
          "ExceptionHandling": 1,
          "WarningLevel": 3,
          "DisableSpecificWarnings": [
            "4100",
            "4127",
            "4201"
          ],
          "RuntimeLibrary": 2
        }
      },
    "configurations": {
      "Debug": {
        "msvs_settings": {
          "VCCLCompilerTool": {
            "RuntimeLibrary": 3
          }
        }
      },
      "Release": {
        "msvs_settings": {
          "VCCLCompilerTool": {
            "RuntimeLibrary": 2
          }
        }
      }
    }
    }
  ]
}
