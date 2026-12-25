/**
 * 桌面 Helper 自测用的 mock 宿主，只实现 /dsh-pet-7340 前缀下的四条只读端点：
 * 成品配置、按 petId 取动画、余额、余额触发计数。开发自测工具，不入 npm 包。
 * 不模拟用户层与文件宠物（配置只回内置默认一条），也不提供写操作、鉴权与系统通知
 * （系统通知是浏览器半侧的独立能力，走 DSH 网页自身事件流，与桌面模式无关）。
 * 形象素材从包内 assets/sprite 读（默认条目为精灵图集模式，不再请求 webm）。
 * 必须始终：thumb 解析出的路径要留在素材根内，越界即 400。
 * 端口取第一个参数，默认 8231；入口是 npm run dev:mock。
 * @module dsh-pet/scripts/dev/mock-server
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync, readFileSync } from 'node:fs';
import { join, resolve, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.argv[2] || 8231);
const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PACKAGE_ROOT = resolve(here, '..', '..');
const SPRITE_ROOT = join(PACKAGE_ROOT, 'assets', 'sprite');
const SOUND_ROOT = join(PACKAGE_ROOT, 'assets', 'sound');
const FONT_ROOT = join(PACKAGE_ROOT, 'assets', 'fonts');
const CONFIG_FILE = join(PACKAGE_ROOT, 'assets', 'config.jsonc');

/** 剥除 JSONC 注释（与真实宿主 readAllConfig 的 stripJsonc 同规则），返回纯 JSON。 */
const stripJsonc = (src) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^\\:])\/\/.*$/gm, '$1')
    .trim();

const sendJson = (res, status, body) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
  });
  res.end(payload);
};

/** 静态文件应答：从某个根目录取文件，越界即 400。 */
const sendFileFrom = (res, root, rel, contentType) => {
  const candidate = normalize(join(root, rel));
  const rootWithSep = root.endsWith(sep) ? root : root + sep;
  if (candidate !== root && !candidate.startsWith(rootWithSep)) {
    res.writeHead(400);
    res.end('bad path');
    return;
  }
  if (!existsSync(candidate)) {
    res.writeHead(404);
    res.end('asset not found');
    return;
  }
  const { size } = statSync(candidate);
  res.writeHead(200, {
    'content-type': contentType,
    'content-length': size,
    // 开发用 mock：图集/素材会反复重建，禁用缓存避免 Electron 命中旧文件。
    'cache-control': 'no-cache',
  });
  createReadStream(candidate).pipe(res);
};

/** /state 的 mock：返回空 sections（counter=0/data=null）+ 空 pets，与真实宿主首拍同形。 */
const MOCK_STATE = {
  counter: 0,
  sections: {
    config: { counter: 0, data: null },
    workStatus: { counter: 0, data: null },
    notify: { counter: 0, data: null },
    menu: { counter: 0, data: null },
    focusSession: { counter: 0, data: null },
    desktop: { counter: 0, data: null },
  },
  pets: {},
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const pathname = decodeURIComponent(url.pathname);

  // 成品配置：mock 环境无用户层与文件宠物，故只有 main 条目（等于内置默认，字段原样保留），
  // 消费端按成品配置的结构读取，不校验。
  if (pathname === '/dsh-pet-7340/config') {
    if (!existsSync(CONFIG_FILE)) {
      res.writeHead(404);
      res.end('no config.jsonc');
      return;
    }
    sendJson(res, 200, { main: JSON.parse(stripJsonc(readFileSync(CONFIG_FILE, 'utf8'))) });
    return;
  }

  // 轮询状态：mock 空态——桌面 Helper 首拍拿到 counter=0 的空 sections，宠物照常渲染。
  if (pathname === '/dsh-pet-7340/state') {
    sendJson(res, 200, MOCK_STATE);
    return;
  }

  // 静态形象：/dsh-pet-7340/sprite/<name>，与宿主路由同一形态，直接从包内 assets/sprite 读。
  // 必须确认目标仍在 SPRITE_ROOT 内才放行。
  if (pathname.startsWith('/dsh-pet-7340/sprite/')) {
    sendFileFrom(res, SPRITE_ROOT, pathname.slice('/dsh-pet-7340/sprite/'.length), 'image/png');
    return;
  }

  // 点击音效：/dsh-pet-7340/sound/<file>，从包内 assets/sound 读。
  if (pathname.startsWith('/dsh-pet-7340/sound/')) {
    sendFileFrom(res, SOUND_ROOT, pathname.slice('/dsh-pet-7340/sound/'.length), 'audio/wav');
    return;
  }

  // 字体：/dsh-pet-7340/font/<file>，从包内 assets/fonts 读。
  if (pathname.startsWith('/dsh-pet-7340/font/')) {
    sendFileFrom(res, FONT_ROOT, pathname.slice('/dsh-pet-7340/font/'.length), 'font/ttf');
    return;
  }

  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end(`mock: not found ${pathname}`);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[mock-server] listening on http://127.0.0.1:${PORT}/dsh-pet-7340/`);
  console.log(`[mock-server] config:  http://127.0.0.1:${PORT}/dsh-pet-7340/config`);
  console.log(`[mock-server] assets:  ${SPRITE_ROOT}`);
});
