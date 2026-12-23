"""
从表情包合集大图裁切 27 张表情，并用 flood fill 从四角抠掉红色圆角方块背景。
关键：只抠"与边缘连通的连续红色背景块"，形象内部的红色（眼睛、H标志、描边）
不与边缘连通，因此保留原样。
"""
from collections import deque
from pathlib import Path
from PIL import Image

SRC_DIR = Path(r"C:\Users\ws\Desktop\华秋IP\03-表情包")
OUT_DIR = Path(r"E:\dsh-xiaoqiu\assets\memes")

SOURCES = [
    ("表情包.png", 0),
    ("表情包2.png", 9),
    ("表情包3.png", 18),
]

def is_red(r: int, g: int, b: int) -> bool:
    """宽松的红色判定：用于 flood fill 的种子。"""
    return r > 180 and g < 120 and b < 120

def is_edge_white(r: int, g: int, b: int) -> bool:
    """圆角方块边缘的白色描边像素：近白但带一点红偏色。"""
    return r > 240 and g > 230 and b > 230 and (r - g) > 5

def flood_fill_bg(img: Image.Image) -> Image.Image:
    """从四边向内扫描，找到第一个红色像素作为种子，flood fill 抠掉连通的红色背景块。"""
    img = img.convert("RGBA")
    px = img.load()
    w, h = img.size
    visited = [[False] * h for _ in range(w)]
    queue = deque()

    # 从四边向内扫描，找到红色就入队
    found = []
    for ring in range(min(w, h) // 2):
        for x in range(ring, w - ring):
            for y in [ring, h - 1 - ring]:
                r, g, b, a = px[x, y]
                if a > 0 and is_red(r, g, b):
                    found.append((x, y))
        for y in range(ring, h - ring):
            for x in [ring, w - 1 - ring]:
                r, g, b, a = px[x, y]
                if a > 0 and is_red(r, g, b):
                    found.append((x, y))
        if found:
            break

    for seed in found:
        queue.append(seed)

    while queue:
        x, y = queue.popleft()
        if x < 0 or x >= w or y < 0 or y >= h:
            continue
        if visited[x][y]:
            continue
        visited[x][y] = True
        r, g, b, a = px[x, y]
        if a == 0 or not is_red(r, g, b):
            continue
        px[x, y] = (r, g, b, 0)
        queue.append((x - 1, y))
        queue.append((x + 1, y))
        queue.append((x, y - 1))
        queue.append((x, y + 1))

    # 第二轮：清理圆角边缘残留的红色过渡像素和白色描边
    # 只处理离图边 30px 以内的像素，避免误伤形象内部的红色（眼睛、H标志、描边）
    EDGE_BAND = 30
    for y in range(h):
        for x in range(w):
            near_edge = x < EDGE_BAND or x >= w - EDGE_BAND or y < EDGE_BAND or y >= h - EDGE_BAND
            if not near_edge:
                continue
            r, g, b, a = px[x, y]
            if a > 0 and (is_red(r, g, b) or is_edge_white(r, g, b)):
                px[x, y] = (r, g, b, 0)

    return img

def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for old in OUT_DIR.glob("*.png"):
        old.unlink()

    for filename, start_idx in SOURCES:
        src = Image.open(SRC_DIR / filename)
        w, h = src.size
        cell_w = w // 3
        cell_h = h // 3
        for row in range(3):
            for col in range(3):
                idx = start_idx + row * 3 + col
                left = col * cell_w
                top = row * cell_h
                cell = src.crop((left, top, left + cell_w, top + cell_h))
                cell = flood_fill_bg(cell)
                out_path = OUT_DIR / f"{idx:02d}.png"
                cell.save(out_path, "PNG")
                print(f"  {out_path.name}")

    print(f"\n完成：{len(list(OUT_DIR.glob('*.png')))} 张")

if __name__ == "__main__":
    main()
