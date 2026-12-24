// tsdown 配置（仿官方 DSH 客户端插件的构建方式：src → lib 产物）
// 说明：DSH 浏览器插件生产出的 lib/client.js 必须是
//       window.__ModuleLoader__.load({ id, factory }) 单文件形态；
//       react / react/jsx-runtime / @deepseek-ai/* 保持外部 require（不打包）。
//
// 两份配置：
//   1) 浏览器半侧（client → lib/client.js）—— 与 DSH 内运行一致，@deepseek-ai/* 全部
//      外部化（那些包由 DSH 宿主提供）；产物额外包一层 IIFE，理由见该份配置里的注释。
//   2) 宿主半侧（index → lib/index.js）—— 保持 ESM，由 DSH 的 Loader import。
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'tsdown';

/** 本配置文件所在目录（= 包根） */
const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)));

/** 两份配置共用的编译口径 */
const shared = {
  format: ['esm'],
  platform: 'node',
  target: 'es2020',
  dts: false,
  outDir: 'lib',
  clean: false,
};

/**
 * 产物文件名：tsdown 0.22 在 ESM 下默认输出 `.mjs`，而运行期（runtime/bootstrap、
 * DSH 的模块服务）都按 `lib/index.js`、`lib/client.js` 取文件，因此这里统一钉成 `.js`。
 */
const outputNames = { entryFileNames: '[name].js', chunkFileNames: '[name]-[hash].js' };

export default defineConfig([
  {
    ...shared,
    entry: {
      client: 'src/client/index.ts',
    },
    // 浏览器半侧必须能被**重复执行**：DSH 把 lib/client.js 当经典脚本加载，而 bundle
    // 重建后（HMR 换 rev）或 combo 请求重试时，同一个文件会在同一页面里再执行一次。
    // 经典脚本的顶层 const/let/function 落在页面的全局词法作用域，第二次解析直接
    // SyntaxError（Identifier 'PET_DISPLAYS' has already been declared），entry 激活
    // 失败 → 桌宠 overlay 与设置页插槽都不注册，只能刷新才恢复。因此产物用 iife 包一层，
    // 让所有模块体声明留在函数作用域内（esm 形态会追加 `export {}`，经典脚本解析即失败）。
    // 本入口没有静态 import：react 与平台模块都经 factory 的 require 取得。
    format: ['iife'],
    platform: 'browser',
    deps: { neverBundle: [/^@deepseek-ai\//, /^@electron\//, /^node:/] },
    outputOptions: outputNames,
  },
  {
    ...shared,
    // 宿主半侧保持 ESM（由 DSH 的 Loader import），绝不能包 IIFE。
    entry: {
      index: 'src/host/index.ts',
    },
    deps: { neverBundle: [/^@deepseek-ai\//, /^@electron\//, /^node:/] },
    outputOptions: outputNames,
  },
]);
