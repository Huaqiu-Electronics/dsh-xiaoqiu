#!/usr/bin/env node
/**
 * 维护随仓库提交的 Windows 预编译 `monitor_addon.node`。
 *
 * 两种模式：
 *
 *   node scripts/copy-prebuild.mjs copy
 *     在 Windows 上 `npm run build:native` 之后，把编译产物拷进
 *     native/file-monitor/prebuilds/win32-x64/，并写 BUILD_INFO.json。
 *     info 记录所有原生源码的 SHA-256 指纹，用来判断提交的二进制是否已过期。
 *
 *     一般不用直接调这个：用 `npm run rebuild:addon` 一次完成编译 + 拷贝。
 *     build:native 单独留着，是为了让 CI 只编译验证、不覆盖提交产物。
 *
 *   node scripts/copy-prebuild.mjs check
 *     校验随包发布的 .node 存在、且指纹与当前源码一致。供 CI 与发布门使用。
 *
 * .node 本身的字节哈希不作为同步信号：MSVC 会写入时间戳与 PDB 路径，
 * 同一份源码两次编译出来的二进制也不同；源码指纹跨机器才是稳定的。
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const nativeDir = join(packageRoot, 'native', 'file-monitor');
const built = join(nativeDir, 'build', 'Release', 'monitor_addon.node');
const prebuildDir = join(nativeDir, 'prebuilds', 'win32-x64');
const shipped = join(prebuildDir, 'monitor_addon.node');
const infoFile = join(prebuildDir, 'BUILD_INFO.json');

/** native/file-monitor 下所有 C/C++ 源码与 gyp 配方，相对路径、已排序。 */
function nativeSources() {
  return readdirSync(nativeDir, { recursive: true })
    .filter((rel) => /\.(cc|cpp|h|hpp|gyp)$/i.test(rel))
    .filter((rel) => {
      const parts = rel.split(/[\\/]/);
      return !parts.includes('build') && !parts.includes('prebuilds');
    })
    .sort();
}

/** 所有原生源码的稳定指纹（统一 LF，避免 Windows CRLF 检出造成误报）。 */
function sourceFingerprint() {
  const hash = createHash('sha256');
  for (const rel of nativeSources()) {
    hash.update(rel.replaceAll('\\', '/'));
    const source = readFileSync(join(nativeDir, rel), 'utf8').replace(/\r\n/g, '\n');
    hash.update(source, 'utf8');
  }
  return hash.digest('hex');
}

const mode = process.argv[2] ?? 'check';

if (mode === 'copy') {
  if (!existsSync(built)) {
    console.error(`copy-prebuild: 找不到编译产物：${built}`);
    console.error("copy-prebuild: 先在 Windows 上跑 'npm run rebuild:addon'（或 'npm run build:native' 只编译）");
    process.exit(1);
  }

  mkdirSync(prebuildDir, { recursive: true });
  copyFileSync(built, shipped);

  const nodeHash = createHash('sha256').update(readFileSync(shipped)).digest('hex');
  const info = {
    platform: 'win32',
    arch: 'x64',
    napiVersion: 8,
    sourceFingerprint: sourceFingerprint(),
    sourceFiles: nativeSources().map((rel) => rel.replaceAll('\\', '/')),
    binarySha256: nodeHash,
    builtAt: new Date().toISOString(),
  };
  writeFileSync(infoFile, `${JSON.stringify(info, null, 2)}\n`, 'utf8');

  console.log(`copy-prebuild: 已发布 ${shipped}`);
  console.log(`copy-prebuild: 已写入 ${infoFile}`);
  console.log(`copy-prebuild: 源码指纹 ${info.sourceFingerprint.slice(0, 16)}`);
} else if (mode === 'check') {
  let failed = false;
  if (!existsSync(shipped)) {
    console.error(`copy-prebuild: FAIL: 缺少预编译二进制 ${shipped}`);
    failed = true;
  }
  if (!existsSync(infoFile)) {
    console.error(`copy-prebuild: FAIL: 缺少 BUILD_INFO.json ${infoFile}`);
    failed = true;
  }
  if (!failed) {
    const info = JSON.parse(readFileSync(infoFile, 'utf8'));
    const current = sourceFingerprint();
    if (info.sourceFingerprint !== current) {
      console.error('copy-prebuild: FAIL: 原生源码已变更，当前预编译二进制已过期。');
      console.error(`  recorded: ${info.sourceFingerprint}`);
      console.error(`  current:  ${current}`);
      console.error('  在 Windows 上跑 npm run rebuild:addon 重新生成。');
      failed = true;
    } else {
      console.log(`copy-prebuild: ok: 预编译与源码同步 (${current.slice(0, 16)})`);
    }
  }
  if (failed) process.exit(1);
} else {
  console.error(`copy-prebuild: 未知模式 '${mode}'（只支持 'copy' 或 'check'）`);
  process.exit(1);
}
