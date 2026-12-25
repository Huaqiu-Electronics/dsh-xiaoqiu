/**
 * 与 config.jsonc 同构的类型模型：animations / animationWeights / pets 只此一份定义。
 * 运行时（浏览器半侧、桌面 Helper、设置页）直接使用这套结构，不额外造转换后的类型。
 * 纯类型与常量，无 React / DOM 依赖。
 * @module dsh-pet/src/shared/types
 */

/** 支持的角落。 */
export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** 轴对齐矩形（左上角 + 宽高）：显示器工作区、窗口内容区、可视夹取区共用同一形状。 */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 显示开关：both = 显示，none = 隐藏（两端共用同一份开关）。 */
export type PetDisplay = 'both' | 'none';

/** 移动动作：动作名 + 可选覆盖参数（未写字段取 moves.default）。 */
export interface MoveSpec {
  name: string;
  params?: Record<string, number>;
}

/** 移动池。 */
export interface MovesConfig {
  default: Record<string, number>;
  actions: MoveSpec[];
}

/** 随机动作分类（带文字、镜像会颠倒，facing=right 时跳过）。 */
export interface Category {
  id: string;
  weight: number;
  noMirror?: boolean;
  actions: string[];
}

/** 事件档位槽位：单个动画名（固定播放）或候选数组（触发时档内随机抽 1）。 */
export type EventSlot = string | string[];

/** 事件动画：事件名 → 档位槽位数组（数组顺序即档位顺序；不进随机链，只由代码显式触发）。 */
export type Events = Record<string, EventSlot[]>;

/** 一套睡觉动作：入睡 → 循环 → 醒来。
 *  三段各是候选数组（进入该段时随机抽一个）；整套由 animations.sleep 的外层数组随机挑选，
 *  三段必须来自同一套，否则会出现「蹲着入睡、趴着醒来」。 */
export interface SleepSet {
  start: string[];
  loop: string[];
  end: string[];
}

/** 动画权重。 */
export interface Weights {
  idle: number;
  turn: number;
  move: number;
}

/** config.jsonc 的 animations 段。 */
export interface Animations {
  idle: string[];
  turn: string[];
  drag: string[];
  clicks: string[];
  /** 撞击动画池（可选）：拖拽甩出撞到屏幕 / 窗口边界、或与其他宠物相撞时随机抽 1 个。
   *  不写或空数组 = 没有撞击动画；是否触发还看 `physics.impactAnimEnabled`。 */
  impacts?: string[];
  moves: MovesConfig;
  categories: Category[];
  events: Events;
  /** 睡觉动作套（可选）：没写 = 该条目没有睡觉功能，右键菜单不出现「睡觉」。
   *  写了就「整套随机 → 段内随机」取，结构见 {@link SleepSet}。 */
  sleep?: SleepSet[];
}

/** 精灵图的语义槽位 → 行号（0 起，行号由 0 到 `rows - 1`，越界行由消费端夹回）。
 *  动画名先查 {@link SpriteSpec.animations} 的精确映射，再按所属动画池落到这里，最后回落 `idle`。
 *  只写语义不写行号之外的任何东西：怎么切帧、怎么播都在 SpriteSpec。 */
export interface SpriteFrames {
  /** 待机（必需）：其余槽位缺失时都回落它。 */
  idle: number;
  /** 张望：转向动画的行（朝向靠镜像，不靠另一套行）。 */
  look?: number;
  /** 走位动画的行。 */
  walk?: number;
  /** 工作状态的思考 / 处理 / 整理三档。 */
  work?: number;
  /** 工作状态的等待确认档（`events.workStatus` 索引 3）。 */
  wait?: number;
  /** 点击回应与「被摸」这类互动。 */
  pat?: number;
  /** 跳跃与撞击。 */
  jump?: number;
  /** 被拖拽悬空。 */
  drag?: number;
  /** 睡觉的入睡 / 循环 / 醒来三段。 */
  sleep?: number;
}

/** 精灵图规格（config.jsonc 的条目级 sprite 段，与 animations 同级）。
 *  写了它 = 该条目改用静态图集渲染，动画链不再请求任何 webm；不写 = 维持原来的视频动画链。
 *  一张图集按 `columns × rows` 切成等大的帧，每个动画占用其中一行，按 `fps` 逐帧播放。 */
export interface SpriteSpec {
  /** 图集文件名：走 `/sprite/<file>`，用户目录优先、包内 assets/sprite 兜底。 */
  image: string;
  /** 每行帧数。 */
  columns: number;
  /** 行数。 */
  rows: number;
  /** 单帧像素宽：只用于换算画框长宽比，与最终显示尺寸无关。 */
  frameWidth: number;
  /** 单帧像素高：同上。 */
  frameHeight: number;
  /** 播放帧率：每秒切几帧；决定一段动画的时长 = `columns / fps`。 */
  fps: number;
  /** 语义槽位 → 行号。 */
  frames: SpriteFrames;
  /** 动画名 → 行号：精确覆盖语义槽位，同名的具体动作优先于它所属的池。可省略。 */
  animations?: Record<string, number>;
  /** 视觉缩放（默认 1）：图集帧里的形象通常比视频画布里的更大，按这里校正回原来的观感。
   *  缩放后的尺寸就是几何基准：舞台、命中区、气泡锚点、走位/碰撞与桌面窗口都按它算，
   *  图集绘制只做 contain、不再重复乘——两处各乘一次会让形象凭空变小。 */
  scale?: number;
}

/** 一只宠物（与 config.jsonc 的 pets[i] 同形，position 嵌套）。
 *  可选段是渲染期派生或文件宠物专用：条目级字段由合并器在拍平时吹进每只实例，多实例共享；
 *  extra 标记文件宠物（设置页不可编辑、保存时排除，永不出现在持久化配置里）；
 *  assetRoot 是素材根（= 配置文件前缀），多实例共享同一素材目录，所以素材 URL 用它而不是 id。 */
export interface Pet {
  /** 唯一标识（程序定位用：素材、记忆、端点参数都按它；绝不重叠，冲突即配置错误） */
  id: string;
  /** 显示名（可重复）：悬浮提示、AI 人设、命令行定位都用它。
   *  缺失或留空按该宠物 id 处理并告警。 */
  name: string;
  size: number;
  /** 人物占屏宽上限（%，默认 20，不设上限）：按本体占屏换算出画框宽，`size` 仍是画框上限。
   *  100 ≈ 不限制（宽窗口下与按 px 显示一致）；填 150 人物会宽于屏幕，但画框仍被 `size` 夹住。
   *  小于 1 或非数字回落到 20。只作用于浏览器半侧——桌面透明窗始终用 `size`。 */
  sizePercent?: number;
  /** 是否启用工作状态联动：true = 监听 DSH 会话事件，按 animations.events.workStatus 切档位动画与气泡。
   *  缺失默认 true。监听不调用模型，无 KV cache 风险。 */
  workStatusEnabled: boolean;
  /** 宠物固定：true = 随机链不抽转向与移动两档（权重按 0 算，份额并入原地小动作），只影响随机链——
   *  右键点播、/anim 接口、事件动画、点击回应与拖拽一律照常。缺失默认 false。 */
  fixedEnabled: boolean;
  /** 显示开关（必填）：both = 显示，none = 隐藏。不再区分"只在网页 / 只在桌面"——
   *  桌面进程跑着就是桌面宠物，浏览器打开网页就是网页宠物。老配置里的 web / desktop 读入时
   *  归一为 both（见 shared/config 的 normalizeDisplay），避免升级后宠物凭空消失。 */
  display: PetDisplay;
  position: { corner: Corner; marginX: number; marginY: number };
  animations?: Animations;
  /** 条目级：静态版形象（精灵图集）。写了就不再请求 webm 动画素材；见 {@link SpriteSpec}。 */
  sprite?: SpriteSpec;
  animationWeights?: Weights;
  /** 一级右键菜单的选显与顺序：列出即显示、数组顺序即显示顺序，未列出的不显示。
   *  键取叶子的 `action`（如 chat / whisper）或一级分支的 id（anim / display / more）。
   *  缺省或空数组 = 保持默认（全部显示、原顺序）。只作用于一级，子菜单内部不受影响。 */
  menu?: readonly string[];
  extra?: boolean;
  assetRoot?: string;
  /** 全局默认：拖拽抛掷物理参数（用户写一次即对所有宠物生效，含 pet pack；种类文件顶层写了则用自己那份） */
  physics?: PhysicsParams;
  /** 全局默认：是否锁定在当前屏幕——抛掷与自主漫游都只在当前所在那块屏内活动 */
  confineToScreen?: boolean;
  /** 条目级：睡觉期间被手动打扰时弹的拒绝台词（非空字符串数组，随机挑一句）。 */
  sleepRefuseTexts?: string[];
  /** 条目级：点击宠物时弹的预设气泡文案（非空字符串数组，随机挑一句；不调任何模型）。 */
  clickBubbles?: string[];
  /** 条目级：入睡时弹的台词（播「开始」时随机挑一句）。 */
  sleepStartTexts?: string[];
  /** 条目级：醒来时弹的台词（播「起来」时随机挑一句）。 */
  sleepEndTexts?: string[];
  /** 条目级：工作状态气泡文案（外层索引 = 档位 0..5，内层每档可多句随机抽）。
   *  整字段缺失 = 不弹工作状态文本，只播动画。 */
  workStatusTexts?: string[][];
  /** 全局默认：字体（种类 / 字号 / 是否随宠物大小缩放） */
  font?: FontConfig;
}

/** config.jsonc 的 physics 段：拖拽抛掷手感参数（全局，所有宠物共用）。
 *  默认值见 {@link DEFAULT_PHYSICS}，内置配置与代码两侧保持一致。 */
export interface PhysicsParams {
  /** 重力加速度（px/s²）：越大落得越快；0 = 无重力（合法，均匀直线飞行） */
  gravity: number;
  /** 碰壁反弹恢复系数 0~1（1 = 完全弹性，0 = 撞上即停；墙与地共用） */
  restitution: number;
  /** 接触面切向摩擦（/s）：撞墙、落地、撞顶后沿接触面方向的速度衰减率，0 = 四面都像冰面 */
  groundFriction: number;
  /** 顶部是否反弹：false = 顶部无边界，抛掷可飞出屏幕顶部（重力仍会拉回落） */
  ceilingBounce: boolean;
  /** 总力度（拖拽与抛掷的输出增益）：弹簧 K/C、甩抛初速与软上限整体 ×p（1.0 = 现状，必须 > 0） */
  throwPower: number;
  /** 多宠物互相碰撞开关：true（默认）= 飞行中的宠物撞到其它宠物时按动量守恒弹开；false = 互相穿过 */
  petCollision: boolean;
  /** 倾斜控制重力：true（默认）= 手机倾斜方向代替固定向下的重力方向（大小仍由 gravity 决定，竖直时取满值；
   *  gravity 为 0 时倾斜没有可用的量，等同关闭）；false = 重力恒竖直向下。
   *  仅浏览器半侧生效，且传感器只在安全上下文（HTTPS / localhost）可用；缺键按 true。 */
  tiltGravity?: boolean;
  /** 摇一摇抛出：true（默认）= 摇一摇沿甩动方向把宠物甩出去（力度 = 基准 × throwPower），与重力大小无关，
   *  所以 gravity 为 0 时也能用；false = 不读加速度计。同样只在安全上下文可用。缺键按 true。 */
  shakeThrow?: boolean;
  /** 碰撞触觉反馈：true（默认）时撞墙 / 落地 / 撞顶与宠物互撞各震一下。
   *  仅浏览器半侧生效，且要求环境有 Vibration API——iOS 与桌面端没有，静默跳过。
   *  缺省按 true；旧配置里没有这个键也算开。 */
  hapticEnabled?: boolean;
  /** 撞击动画开关：true（默认）时撞击会随机播一段 `animations.impacts` 里的动画；false = 不播。
   *  缺键按 true；池子为空时无论开关都不播。两端都读这一条（桌面端在窗口配置里取）。 */
  impactAnimEnabled?: boolean;
  /** 拖拽跟手方式：true（默认）= 过阻尼弹簧追指针，追的过程就是那点跟手延迟；
   *  false = 刚性实时跟随，每帧直接把盒子贴到指针目标。
   *  只改跟随，不改甩出初速（初速取指针轨迹）与 throwPower 的抛掷增益。缺键按 true。 */
  dragSpring?: boolean;
  /** 飞行倾斜：true（默认）= 甩出后身体随速度方向倾斜，落地或静止后回正；false = 身体始终直立。
   *  只改姿态，不改飞行轨迹与位置。两端都读这一条（桌面端按窗口配置）。缺键按 true。 */
  flightTilt?: boolean;
}

/** 字体种类预设 id（font.family 白名单；清单与对应字体栈见 shared/fonts.ts）。 */
export type FontFamilyId = 'candy' | 'yahei' | 'youyuan' | 'kaiti' | 'simsun' | 'comic' | 'system';

/** config.jsonc 的 font 段：字体（全局一份，所有宠物共用）。
 *  默认值 = shared/fonts.ts 的 DEFAULT_FONT（candy / 21 / true）。
 *  整段替换（与 physics 同）：写了就整段用自己的，缺的子键不会从内置默认补回来——
 *  手改时必须三个子键写全，否则整段非法 → 告警并取默认。 */
export interface FontConfig {
  /** 字体种类（预设 id）：影响气泡、悬浮提示、对话窗与得分弹窗 */
  family: FontFamilyId;
  /** 字号 px：只影响气泡与悬浮提示（对话窗与得分弹窗的字号不变），提示与气泡内小字按既有比例派生 */
  size: number;
  /** 字号是否随宠物大小等比缩放：true = 按「实际 size / 基准尺寸」缩放（默认）；false = 恒为 size px */
  followPet: boolean;
}
