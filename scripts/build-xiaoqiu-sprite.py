"""
build-xiaoqiu-sprite.py
生成 dsh-xiaoqiu 的 xiaoqiu.png sprite sheet，用华秋IP小秋形象。

规格（与 config.jsonc 的 sprite 段保持一致）：
  image      = xiaoqiu.png
  columns    = 12          每行 12 帧
  rows       = 15          共 15 行（行号 0 起）
  frame      = 160 × 160   单帧像素
  输出尺寸   = 1920 × 2400 = 12*160 × 15*160

frames 语义槽位（行号映射）：
  0  idle      待机（必需）
  1-8          八方向张望（look=5, walk=5 共用行 5）
  9  work      工作状态
  10 wait      等待确认
  11 pat       点击回应
  12 jump      跳跃/撞击
  13 drag      被拖拽
  14 sleep     睡觉

姿势来源（华秋IP目录）：
  动作1 = 双手合十 → work/wait
  动作2 = 坐姿     → drag/sleep
  动作3 = 跑步     → walk（行 5）
  动作4 = 叉腰站立 → idle/八方向
  动作5 = 挥手     → pat
  动作6 = 欢呼     → jump
"""

import os, sys, glob, shutil
from PIL import Image
import numpy as np

# ── 路径 ────────────────────────────────────────────────────────────
IP_ROOT = os.path.join(os.path.dirname(__file__), '..', '..', '..', '华秋IP')
IP_ROOT = os.path.normpath(IP_ROOT)
ACTIONS = os.path.join(IP_ROOT, '04-动作')
FIGURES = os.path.join(IP_ROOT, '01-华秋IP形象')
VIEWS = os.path.join(IP_ROOT, '02-六视图')
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sprite', 'xiaoqiu.png')

# ── 常量 ────────────────────────────────────────────────────────────
FRAME_SIZE = 160
COLS = 12
ROWS = 15
BG_COLOR = (220, 220, 220)   # 华秋IP素材的背景灰
BG_TOL = 18                   # 灰度阈值

def load_pose(name):
    """从 04-动作 / 02-六视图 / 01-华秋IP形象 找图。"""
    for folder, pattern in [(VIEWS, f'*{name}*'), (ACTIONS, f'*{name}*'), (FIGURES, f'*{name}*')]:
        matches = glob.glob(os.path.join(folder, pattern))
        if matches:
            return matches[0]
    # fallback: 01 形象里找第一张
    matches = glob.glob(os.path.join(FIGURES, '*.png'))
    return sorted(matches)[0] if matches else None


def remove_bg(img):
    """用颜色阈值抠图：接近 BG_COLOR 的像素 alpha 置 0。"""
    arr = np.array(img.convert('RGBA'))
    rgb = arr[:, :, :3].astype(np.int16)
    dist = np.max(np.abs(rgb - np.array(BG_COLOR, dtype=np.int16)), axis=2)
    mask = dist <= BG_TOL
    arr[mask, 3] = 0
    return Image.fromarray(arr, 'RGBA')


def auto_crop(img):
    """按 alpha>0 的 bounding box 裁掉透明边。"""
    arr = np.array(img.split()[-1])  # alpha channel
    coords = np.argwhere(arr > 10)
    if coords.size == 0:
        return img
    y0, x0 = coords.min(axis=0)
    y1, x1 = coords.max(axis=0) + 1
    return img.crop((x0, y0, x1, y1))


def to_cell(img):
    """把源图塞进 160×160 cell：源图已透明底，按内容 bbox 裁边 → 贴满缩放。"""
    # 1. 按 alpha>10 的 bbox 裁掉透明边（源图已透明，不抠图）
    arr = np.array(img.convert('RGBA').split()[-1])
    coords = np.argwhere(arr > 10)
    if coords.size > 0:
        y0, x0 = coords.min(axis=0)
        y1, x1 = coords.max(axis=0) + 1
        img = img.crop((x0, y0, x1, y1))

    # 2. 按短边缩放到 160（不留 padding，贴满），脚底贴 cell 底部
    w, h = img.size
    scale = FRAME_SIZE / max(w, h)
    nw, nh = int(w * scale), int(h * scale)
    resized = img.resize((nw, nh), Image.LANCZOS)

    cell = Image.new('RGBA', (FRAME_SIZE, FRAME_SIZE), (0, 0, 0, 0))
    ox = (FRAME_SIZE - nw) // 2
    oy = FRAME_SIZE - nh
    cell.paste(resized, (ox, oy), resized)
    return cell


def make_row(cell, frames=COLS):
    """一张 cell 重复成 12 帧（静态动作，每帧一样）。"""
    row = Image.new('RGBA', (FRAME_SIZE * frames, FRAME_SIZE), (0, 0, 0, 0))
    for i in range(frames):
        row.paste(cell, (i * FRAME_SIZE, 0))
    return row


# ── 姿势 → 行号映射 ──────────────────────────────────────────────────
# 每个行号对应：姿势源 + (可选) 水平镜像
pose_map = {
    # 行 0: idle 待机
    0: ('动作4', False),
    # 行 1-8: 八方向张望。用六视图素材——不同角度真的不同方向
    1: ('正视图', False),    # 朝前
    2: ('右视图', False),    # 朝右
    3: ('左视图', False),    # 朝左
    4: ('后视图', False),    # 朝后
    5: ('动作3', False),     # look / walk 共用 → 跑步
    6: ('仰视图', False),    # 抬头
    7: ('俯视图', False),    # 低头
    8: ('立体图', False),    # 斜视角收尾
    # 行 9: work
    9: ('动作1', False),
    # 行 10: wait
    10: ('动作1', True),   # 镜像一下 vs work
    # 行 11: pat (点击回应/挥手)
    11: ('动作5', False),
    # 行 12: jump / cheer
    12: ('动作6', False),
    # 行 13: drag (坐姿悬空) — 没有更好 pose，用坐姿
    13: ('动作2', False),
    # 行 14: sleep — 同样用坐姿
    14: ('动作2', True),
}


def main():
    print(f'IP_ROOT = {IP_ROOT}')
    print(f'OUT     = {OUT}')
    print(f'rows × cols = {ROWS} × {COLS}, cell = {FRAME_SIZE}×{FRAME_SIZE}')
    print()

    sheet = Image.new('RGBA', (COLS * FRAME_SIZE, ROWS * FRAME_SIZE), (0, 0, 0, 0))

    for row_idx in range(ROWS):
        pose_name, flip = pose_map[row_idx]
        src_path = load_pose(pose_name)
        if src_path is None:
            print(f'  row {row_idx}: 找不到姿势「{pose_name}」，跳过')
            continue
        img = Image.open(src_path)
        if flip:
            img = img.transpose(Image.FLIP_LEFT_RIGHT)
        cell = to_cell(img)
        row = make_row(cell)
        sheet.paste(row, (0, row_idx * FRAME_SIZE))
        print(f'  row {row_idx:2d}: {pose_name}{" (flip)" if flip else ""} ← {os.path.basename(src_path)}')

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    sheet.save(OUT, 'PNG', optimize=True)
    size_kb = os.path.getsize(OUT) / 1024
    print(f'\n✓ 生成 {OUT}')
    print(f'  尺寸: {sheet.size[0]}×{sheet.size[1]}, 体积: {size_kb:.1f} KB')


if __name__ == '__main__':
    main()
