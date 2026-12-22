"""
build-xiaoqiu-memes.py
把 03-表情包 的 9 宫格素材切成独立表情 PNG，存到 assets/memes/。

输入：华秋IP/03-表情包/表情包{1,2,3}.png（3 张 9 宫格）
输出：assets/memes/{表情编号}.png（27 张，每张按 alpha bbox 裁边后缩到 160×160）

用途：碎碎念气泡配图 / 对话时的表情帧。
"""

import os
import glob
from PIL import Image
import numpy as np

IP_ROOT = os.path.join(os.path.dirname(__file__), '..', '..', '..', '华秋IP')
IP_ROOT = os.path.normpath(IP_ROOT)
MEMES_SRC = os.path.join(IP_ROOT, '03-表情包')
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'memes')

CELL = 160  # 输出单表情尺寸


def auto_crop(img):
    """按 alpha>10 的 bbox 裁掉透明边。"""
    arr = np.array(img.split()[-1])
    coords = np.argwhere(arr > 10)
    if coords.size == 0:
        return img
    y0, x0 = coords.min(axis=0)
    y1, x1 = coords.max(axis=0) + 1
    return img.crop((x0, y0, x1, y1))


def to_cell(img):
    """源图 → 裁边 → 缩放到 160×160（短边贴满）。"""
    img = auto_crop(img)
    w, h = img.size
    scale = CELL / max(w, h)
    nw, nh = int(w * scale), int(h * scale)
    resized = img.resize((nw, nh), Image.LANCZOS)
    cell = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
    ox = (CELL - nw) // 2
    oy = (CELL - nh) // 2
    cell.paste(resized, (ox, oy), resized)
    return cell


def split_grid(img):
    """把 9 宫格切成 9 个 cell。按 alpha<5 的行列间隙切。"""
    arr = np.array(img.convert('RGBA'))
    alpha = arr[:, :, 3]
    row_alpha = alpha.mean(axis=1)
    col_alpha = alpha.mean(axis=0)
    # 找间隙（alpha < 5 的连续区间中心）
    row_gaps = np.where(row_alpha < 5)[0]
    col_gaps = np.where(col_alpha < 5)[0]
    # 切 3 列 3 行：找 2 个 row 间隙、2 个 col 间隙（取中间段）
    # 9 宫格：3 行 3 列 → 2 个 row gap + 2 个 col gap
    # 简化：等分切（2458/3 ≈ 819, 2414/3 ≈ 804）
    w, h = img.size
    cw, ch = w // 3, h // 3
    cells = []
    for r in range(3):
        for c in range(3):
            cell = img.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            cells.append(cell)
    return cells


def main():
    os.makedirs(OUT, exist_ok=True)
    # 清旧
    for old in glob.glob(os.path.join(OUT, '*.png')):
        os.remove(old)

    files = sorted(glob.glob(os.path.join(MEMES_SRC, '*.png')))
    print(f'输入: {len(files)} 张 9 宫格')
    idx = 0
    for f in files:
        img = Image.open(f)
        cells = split_grid(img)
        for cell in cells:
            out = to_cell(cell)
            name = f'{idx:02d}.png'
            out.save(os.path.join(OUT, name), 'PNG', optimize=True)
            print(f'  {name} ← {os.path.basename(f)} cell({idx % 9 // 3},{idx % 9 % 3})')
            idx += 1

    print(f'\n✓ 生成 {idx} 个表情到 {OUT}')
    size_kb = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) / 1024
    print(f'  总体积: {size_kb:.1f} KB')


if __name__ == '__main__':
    main()
