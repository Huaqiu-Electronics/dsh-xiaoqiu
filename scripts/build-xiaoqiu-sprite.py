"""
build-xiaoqiu-sprite.py
生成 dsh-xiaoqiu 的 xiaoqiu.png sprite sheet，用华秋IP小秋形象。

规格（与 config.jsonc 的 sprite 段保持一致）：
  image      = xiaoqiu.png
  columns    = 12          每行 12 帧
  rows       = 15          共 15 行（行号 0 起）
  frame      = 160 × 160   单帧像素
  输出尺寸   = 1920 × 2400 = 12*160 × 15*160

帧语义（行号映射）：
  0  idle      待机呼吸
  1  look      转向张望（左右轻摆）
  2-4          预留（透明）
  5  walk      走位（跑步弹跳）
  6-8          预留（透明）
  9  work      工作状态（合十轻晃）
  10 wait      等待确认（叉腰左右踱步）
  11 pat       点击回应（挥手）
  12 jump      跳跃/撞击（下蹲起跳落地）
  13 drag      被拖拽（悬空晃荡）
  14 sleep     睡觉（坐姿呼吸）

姿势来源（华秋IP目录 04-动作，全部为静态姿势图）：
  动作1 = 双手合十 → work
  动作2 = 坐姿     → drag / sleep
  动作3 = 跑步     → walk
  动作4 = 叉腰站立 → idle / look / wait
  动作5 = 挥手     → pat
  动作6 = 欢呼     → jump

连贯性处理：
  · 所有姿势统一比例（以动作4的身高为 118px 基准），脚底对齐同一条基线、水平对齐画布中心，
    切换动作时人物不会忽大忽小或跳位；
  · 每个动作由静态姿势按 12 帧正弦/关键帧位移生成（呼吸、挤压拉伸、摆动、起跳弧线），
    首尾帧同一相位，循环无缝；
  · 4× 超采样渲染后 LANCZOS 缩小，边缘平滑。
"""

import os
import math
import glob
from PIL import Image
import numpy as np


# ── 路径 ────────────────────────────────────────────────────────────
def resolve_ip_root():
    candidates = [
        os.environ.get('HUQIU_IP_ROOT'),
        os.path.join(os.path.expanduser('~'), 'Desktop', '华秋IP'),
        os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '华秋IP')),
    ]
    for path in candidates:
        if path and os.path.isdir(path):
            return path
    raise SystemExit('找不到华秋IP素材目录，可用环境变量 HUQIU_IP_ROOT 指定')


IP_ROOT = resolve_ip_root()
ACTIONS = os.path.join(IP_ROOT, '04-动作')
FIGURES = os.path.join(IP_ROOT, '01-华秋IP形象')
VIEWS = os.path.join(IP_ROOT, '02-六视图')
SPRITE_DIR = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', 'assets', 'sprite'))
OUT = os.path.join(SPRITE_DIR, 'xiaoqiu.png')

# ── 常量 ────────────────────────────────────────────────────────────
FRAME_SIZE = 160
COLS = 12
ROWS = 15
TARGET_H = 118       # 动作4（参考姿势）在帧内的高度：四周留出旋转/起跳余量，避免触边裁切
GROUND_Y = 144       # 脚底基线（帧内 y 坐标，底部留 16px 给旋转下探与落地缓冲）
SUPERSAMPLE = 4      # 超采样倍数，先放大渲染再缩小，抗锯齿更干净


def load_pose(name):
    """按 04-动作 → 02-六视图 → 01-华秋IP形象 的顺序找姿势图。"""
    for folder in (ACTIONS, VIEWS, FIGURES):
        matches = sorted(glob.glob(os.path.join(folder, f'*{name}*')))
        if matches:
            return matches[0]
    raise SystemExit(f'找不到姿势素材：{name}')


def alpha_bbox(img):
    """返回 alpha>10 的包围盒 (x0, y0, x1, y1)。"""
    alpha = np.array(img.convert('RGBA').split()[-1])
    ys, xs = np.where(alpha > 10)
    if len(xs) == 0:
        raise SystemExit('姿势素材为空（没有不透明像素）')
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


# ── 动作参数：每行 12 帧 ─────────────────────────────────────────────
def p_dict(sx=1.0, sy=1.0, rot=0.0, dx=0.0, dy=0.0):
    return {'sx': sx, 'sy': sy, 'rot': rot, 'dx': dx, 'dy': dy}


def motion_idle():
    """待机呼吸：轻微纵向缩放 + 极小摆动。"""
    frames = []
    for i in range(COLS):
        p = i / COLS
        s = math.sin(2 * math.pi * p)
        frames.append(p_dict(sx=1 - 0.018 * s, sy=1 + 0.035 * s, rot=1.8 * s, dy=-1.5 * s))
    return frames


def motion_look():
    """东张西望：叉腰站姿左右倾身探看。"""
    frames = []
    for i in range(COLS):
        p = i / COLS
        s = math.sin(2 * math.pi * p)
        s4 = math.sin(4 * math.pi * p)
        frames.append(p_dict(
            sx=1 - 0.005 * s4,
            sy=1 + 0.006 * s4,
            rot=7.5 * s,
            dx=3.5 * s,
        ))
    return frames


def motion_walk():
    """走位：跑步姿势原地弹跳，每轮两次起落 + 左右交替前倾。"""
    frames = []
    for i in range(COLS):
        p = i / COLS
        bounce = (1 - math.cos(4 * math.pi * p)) / 2       # 0→1→0→1→0
        c4 = math.cos(4 * math.pi * p)
        frames.append(p_dict(
            sx=1 + 0.016 * c4,                           # 落地挤压、腾空拉伸
            sy=1 - 0.020 * c4,
            rot=5.5 * math.sin(2 * math.pi * p),
            dx=2.5 * math.sin(2 * math.pi * p),
            dy=-8.0 * bounce,
        ))
    return frames


def motion_work():
    """工作状态：合十姿势轻幅点头呼吸。"""
    frames = []
    for i in range(COLS):
        p = i / COLS
        c2 = math.cos(2 * math.pi * p)
        frames.append(p_dict(
            sx=1 - 0.016 * c2,
            sy=1 + 0.032 * c2,
            rot=2.5 * math.sin(2 * math.pi * p),
            dy=-2.0 * (1 - c2) / 2,
        ))
    return frames


def motion_wait():
    """等待确认：叉腰站姿左右踱步、略带不耐的小跳。"""
    frames = []
    for i in range(COLS):
        p = i / COLS
        s = math.sin(2 * math.pi * p)
        frames.append(p_dict(
            sx=1 - 0.006 * math.cos(4 * math.pi * p),
            sy=1 + 0.010 * math.cos(4 * math.pi * p),
            rot=7.5 * s,
            dx=4.0 * s,
            dy=-3.0 * abs(s),
        ))
    return frames


def motion_pat():
    """点击回应：挥手姿势，每轮两次轻晃 + 弹跳。"""
    frames = []
    for i in range(COLS):
        p = i / COLS
        s4 = math.sin(4 * math.pi * p)
        c4 = math.cos(4 * math.pi * p)
        frames.append(p_dict(
            sx=1 - 0.006 * c4,
            sy=1 + 0.012 * c4,
            rot=7.0 * s4,
            dx=3.0 * s4,
            dy=-4.0 * (1 - c4) / 2,
        ))
    return frames


def motion_jump():
    """欢呼/撞击：下蹲 → 蹬地 → 腾空 → 下落 → 落地缓冲 → 回弹。"""
    keys = [
        # sx     sy     rot   dx  dy
        (1.00, 1.000,  0.0, 0,   0.0),   # 0 准备
        (1.05, 0.920,  0.0, 0,   0.0),   # 1 下蹲蓄力
        (0.97, 1.040,  1.0, 0,  -6.0),   # 2 蹬地
        (0.98, 1.030,  1.5, 0, -12.0),   # 3 上升
        (0.99, 1.020,  0.5, 0, -17.0),   # 4 接近顶点
        (1.00, 1.000,  0.0, 0, -20.0),   # 5 顶点
        (0.99, 1.010,  0.0, 0, -18.0),   # 6 开始下落
        (0.98, 1.020, -0.5, 0, -13.0),   # 7 下落
        (0.97, 1.040, -1.0, 0,  -7.0),   # 8 落地前
        (1.05, 0.920, -0.5, 0,   0.0),   # 9 落地缓冲
        (0.99, 1.025,  0.5, 0,  -1.0),   # 10 回弹
        (1.00, 1.010,  0.0, 0,   0.0),   # 11 收势
    ]
    return [p_dict(sx=sx, sy=sy, rot=rot, dx=dx, dy=dy) for sx, sy, rot, dx, dy in keys]


def motion_drag():
    """被拖拽：坐姿悬空左右晃荡。"""
    frames = []
    for i in range(COLS):
        p = i / COLS
        s = math.sin(2 * math.pi * p)
        s4 = math.sin(4 * math.pi * p)
        frames.append(p_dict(
            sx=1 - 0.006 * s,
            sy=1 + 0.010 * s4,
            rot=8.5 * s,
            dx=3.5 * s,
            dy=2.0 * s4,
        ))
    return frames


def motion_sleep():
    """睡觉：坐姿缓慢深呼吸。"""
    frames = []
    for i in range(COLS):
        p = i / COLS
        s = math.sin(2 * math.pi * p)
        frames.append(p_dict(
            sx=1 - 0.020 * s,
            sy=1 + 0.040 * s,
            rot=2.5 * s,
        ))
    return frames


# ── 局部肢体关节摆动（单张静态姿势图做不出真跑/真挥手，靠分区绕关节摆动补）─
# joint = 关节（肩膀/髋部）在源图坐标，tip = 肢体末端（手/脚），r = 肢体粗细半径
LIMBS = {
    '动作3': [   # 跑步姿势：左臂、右臂、前抬腿（r 要盖住整条肢体，边界落在透明区才不留残影）
        {'name': '左臂', 'joint': (345, 475), 'tip': (250, 590), 'r': 150},
        {'name': '右臂', 'joint': (890, 470), 'tip': (1055, 625), 'r': 165},
        {'name': '前腿', 'joint': (635, 740), 'tip': (640, 950), 'r': 150},
    ],
    '动作5': [   # 挥手姿势：举起的手臂（绕肩肘摆）
        {'name': '挥手', 'joint': (390, 465), 'tip': (235, 345), 'r': 150},
    ],
}

def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def limb_weight_grid(X, Y, limb):
    """胶囊形软权重：关节处 0 → 肢体主体 1；边界柔化让弯折连续（不做贴图重贴，避免重影）。"""
    jx, jy = limb['joint']
    tx, ty = limb['tip']
    dx, dy = tx - jx, ty - jy
    l2 = dx * dx + dy * dy
    t = ((X - jx) * dx + (Y - jy) * dy) / l2
    tc = np.clip(t, 0.0, 1.0)
    dist = np.hypot(X - (jx + tc * dx), Y - (jy + tc * dy))
    w_along = smoothstep(0.0, 0.30, t)
    w_rad = 1.0 - smoothstep(limb['r'] * 0.86, limb['r'] * 1.12, dist)
    return (w_along * w_rad).astype(np.float32)


def bilinear_sample(arr, x, y):
    """RGBA 浮点图的双线性采样；越界取透明。"""
    h, w = arr.shape[:2]
    inside = (x >= 0.0) & (x <= w - 1.0) & (y >= 0.0) & (y <= h - 1.0)
    xs = np.clip(x, 0.0, w - 1.0)
    ys = np.clip(y, 0.0, h - 1.0)
    x0 = np.floor(xs).astype(np.int32)
    y0 = np.floor(ys).astype(np.int32)
    x1 = np.minimum(x0 + 1, w - 1)
    y1 = np.minimum(y0 + 1, h - 1)
    fx = (xs - x0)[..., None]
    fy = (ys - y0)[..., None]
    out = (
        arr[y0, x0] * (1 - fx) * (1 - fy)
        + arr[y0, x1] * fx * (1 - fy)
        + arr[y1, x0] * (1 - fx) * fy
        + arr[y1, x1] * fx * fy
    )
    out[~inside] = 0.0
    return out


def articulate(pose_img, pose_name, angles):
    """按各肢体角度弯折姿势图（连续位移场）：关节处不动、末端摆幅最大，无重影无割裂。"""
    limbs = LIMBS.get(pose_name) or []
    if not limbs:
        return pose_img
    active = [(l, angles.get(l['name'], 0.0)) for l in limbs]
    if all(abs(a) < 0.05 for _, a in active):
        return pose_img
    arr = np.array(pose_img).astype(np.float32)
    h, w = arr.shape[:2]
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = np.zeros_like(X)
    dy = np.zeros_like(X)
    for limb, ang in active:
        if abs(ang) < 0.05:
            continue
        wgt = limb_weight_grid(X, Y, limb)
        rad = -math.radians(ang)                     # 逆变换：p = j + R(-θ)(q - j)
        c, s = math.cos(rad), math.sin(rad)
        vx = X - limb['joint'][0]
        vy = Y - limb['joint'][1]
        rx = c * vx - s * vy
        ry = s * vx + c * vy
        dx += wgt * (rx - vx)
        dy += wgt * (ry - vy)
    out = bilinear_sample(arr, X + dx, Y + dy)
    return Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), 'RGBA')


def artic_run(col):
    """跑步：前抬腿与前伸手臂同相、另一条手臂反相，每轮 2 步。"""
    p = col / COLS
    c = math.cos(4 * math.pi * p)
    return {'左臂': 24 * c, '右臂': -24 * c, '前腿': -17 * c}


def artic_wave(col):
    """挥手：举起的手臂左右摆 2 轮。"""
    p = col / COLS
    s = math.sin(4 * math.pi * p)
    return {'挥手': 26 * s}


# 行号 → (姿势名, 动作帧参数生成器)；None = 预留空行
ROW_SPEC = {
    0: ('动作4', motion_idle, None),
    1: ('动作4', motion_look, None),
    5: ('动作3', motion_walk, artic_run),
    9: ('动作1', motion_work, None),
    10: ('动作4', motion_wait, None),
    11: ('动作5', motion_pat, artic_wave),
    12: ('动作6', motion_jump, None),
    13: ('动作2', motion_drag, None),
    14: ('动作2', motion_sleep, None),
}


def build_scaler():
    """以动作4为基准，返回 (缩放系数k, 参考姿势画布锚点)。"""
    ref = Image.open(load_pose('动作4')).convert('RGBA')
    _, ry0, _, ry1 = alpha_bbox(ref)
    ref_h = ry1 - ry0
    k = TARGET_H / ref_h
    anchor = (ref.width / 2.0, float(ry1))  # 画布水平中心 + 脚底基线（原图坐标）
    return k, anchor


def render_frame(pose_img, k, anchor, param):
    """把静态姿势按动作参数渲染到 160×160 帧（超采样后缩小）。"""
    big = FRAME_SIZE * SUPERSAMPLE
    ax, ay = anchor
    px = (FRAME_SIZE / 2.0 + param['dx']) * SUPERSAMPLE
    py = (GROUND_Y + param['dy']) * SUPERSAMPLE
    theta = math.radians(param['rot'])
    cos_t, sin_t = math.cos(theta), math.sin(theta)
    sx, sy = param['sx'], param['sy']
    # 正向（big 图坐标）：q = P + R · S · (k·SS) · (p - A)；
    # 反解 p = A + (1/(k·SS)) · S⁻¹ · Rᵀ · (q - P) —— 少乘 SS 会让人物缩成 1/4。
    inv = 1.0 / (k * SUPERSAMPLE)
    a = cos_t * inv / sx
    b = sin_t * inv / sx
    d = -sin_t * inv / sy
    e = cos_t * inv / sy
    c = ax - (a * px + b * py)
    f = ay - (d * px + e * py)
    big_img = pose_img.transform(
        (big, big),
        Image.AFFINE,
        (a, b, c, d, e, f),
        resample=Image.BICUBIC,
        fillcolor=(0, 0, 0, 0),
    )
    return big_img.resize((FRAME_SIZE, FRAME_SIZE), Image.LANCZOS)


def check_bounds(cell, label):
    """帧内越界检查：内容被贴边裁掉时提醒。"""
    alpha = np.array(cell.convert('RGBA').split()[-1])
    ys, xs = np.where(alpha > 8)
    if len(xs) == 0:
        return
    if xs.min() == 0 or ys.min() == 0 or xs.max() == FRAME_SIZE - 1 or ys.max() == FRAME_SIZE - 1:
        print(f'  ! {label} 触边（bbox={xs.min()},{ys.min()}..{xs.max()},{ys.max()}），可能被裁切')


def main():
    print(f'IP_ROOT  = {IP_ROOT}')
    print(f'OUT      = {OUT}')
    print(f'rows × cols = {ROWS} × {COLS}, cell = {FRAME_SIZE}×{FRAME_SIZE}')
    print()

    k, anchor = build_scaler()
    print(f'统一缩放 k={k:.4f}（动作4身高 {TARGET_H}px），基线 y={GROUND_Y}')
    print()

    sheet = Image.new('RGBA', (COLS * FRAME_SIZE, ROWS * FRAME_SIZE), (0, 0, 0, 0))
    for row_idx in range(ROWS):
        spec = ROW_SPEC.get(row_idx)
        if spec is None:
            print(f'  row {row_idx:2d}: 预留（透明）')
            continue
        pose_name, motion, articulation = spec
        src = load_pose(pose_name)
        pose_img = Image.open(src).convert('RGBA')
        row = Image.new('RGBA', (COLS * FRAME_SIZE, FRAME_SIZE), (0, 0, 0, 0))
        for col, param in enumerate(motion()[:COLS]):
            frame_pose = articulate(pose_img, pose_name, articulation(col)) if articulation else pose_img
            cell = render_frame(frame_pose, k, anchor, param)
            check_bounds(cell, f'row {row_idx} col {col}')
            row.paste(cell, (col * FRAME_SIZE, 0))
        sheet.paste(row, (0, row_idx * FRAME_SIZE))
        print(f'  row {row_idx:2d}: {pose_name} ← {os.path.basename(src)}（12 帧动作）')

    os.makedirs(SPRITE_DIR, exist_ok=True)
    sheet.save(OUT, 'PNG', optimize=True)
    size_kb = os.path.getsize(OUT) / 1024
    print(f'\n✓ 生成 {OUT}')
    print(f'  尺寸: {sheet.size[0]}×{sheet.size[1]}, 体积: {size_kb:.1f} KB')

    # 同步每一行的预览图（assets/sprite/row_XX.png），避免与图集不一致
    for row_idx in range(ROWS):
        row = sheet.crop((0, row_idx * FRAME_SIZE, COLS * FRAME_SIZE, (row_idx + 1) * FRAME_SIZE))
        row.save(os.path.join(SPRITE_DIR, f'row_{row_idx:02d}.png'), 'PNG', optimize=True)


if __name__ == '__main__':
    main()
