"""
build-brand-assets.py
生成 dsh-xiaoqiu 品牌图：logo.png + main-character.png。
源：华秋IP/02-六视图/立体图.png（已透明背景）
"""
import os
from PIL import Image
import numpy as np

SRC = r"E:\dsh-pcb-eda-normal\华秋IP\02-六视图\立体图.png"
OUT_DIR = r"E:\dsh-pcb-eda-normal\packages\dsh-xiaoqiu\assets"


def load_cropped(src):
    """读源图 + 按 alpha>0 裁掉透明边。"""
    img = Image.open(src).convert('RGBA')
    arr = np.array(img.split()[-1])
    coords = np.argwhere(arr > 10)
    y0, x0 = coords.min(axis=0)
    y1, x1 = coords.max(axis=0) + 1
    return img.crop((x0, y0, x1, y1))


def make_logo(cropped, size=56):
    """
    56×56 托盘图标：裁头像（角色顶部约 40% 区域）→ 正方形居中 → 缩放到 56×56。
    56px 在 Windows 任务栏上很小，必须让头像占满画面。
    """
    w, h = cropped.size
    # 角色 bbox 里，头部大约占 top 45%，脸居中
    head_top = 0
    head_bottom = int(h * 0.50)
    head_crop = cropped.crop((0, head_top, w, head_bottom))

    # 正方化：按宽度裁高度（头像本来就是宽<高的，直接裁上下）
    hw, hh = head_crop.size
    side = min(hw, hh)
    left = (hw - side) // 2
    top = (hh - side) // 2
    square = head_crop.crop((left, top, left + side, top + side))

    # 缩放到目标尺寸
    return square.resize((size, size), Image.LANCZOS)


def make_character(cropped, size=160):
    """
    160×160 立绘：角色全身 → 保持比例缩放到框内 → 贴底。
    （桌面宠物 sprite cell 是脚底贴底）
    """
    w, h = cropped.size
    inner = int(size * 0.90)  # 留边
    scale = min(inner / w, inner / h)
    nw, nh = int(w * scale), int(h * scale)
    resized = cropped.resize((nw, nh), Image.LANCZOS)

    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ox = (size - nw) // 2
    oy = size - nh  # 脚底贴底
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def main():
    print(f'Source: {SRC}')
    print(f'Output: {OUT_DIR}')
    os.makedirs(OUT_DIR, exist_ok=True)

    cropped = load_cropped(SRC)
    print(f'Cropped character: {cropped.size}')

    # 1. logo.png (56×56, 托盘图标)
    logo = make_logo(cropped, 56)
    logo_path = os.path.join(OUT_DIR, 'logo.png')
    logo.save(logo_path, 'PNG')
    print(f'  ✓ logo.png: {logo.size}, {os.path.getsize(logo_path)} bytes')

    # 2. main-character.png (160×160, 立绘)
    char = make_character(cropped, 160)
    char_path = os.path.join(OUT_DIR, 'main-character.png')
    char.save(char_path, 'PNG')
    print(f'  ✓ main-character.png: {char.size}, {os.path.getsize(char_path)} bytes')


if __name__ == '__main__':
    main()
