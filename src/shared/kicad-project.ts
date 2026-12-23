/**
 * KiCad 工程文件 → 同名根原理图（B1 打开方式）的纯路径逻辑。
 *
 * 只做后缀替换，不碰文件系统：宿主侧再用 existsSync 决定根图不存在时是否回退。
 * shared/ 会被浏览器半侧打包，故本文件不得引入 node:fs 等宿主专用模块。
 *
 * @module dsh-pet/src/shared/kicad-project
 */

/** `.kicad_pro` → 同目录同名 `.kicad_sch`；非工程文件原样返回。大小写不敏感，基名与目录不变。 */
export function rootSchematicPath(projectPath: string): string {
  return /\.kicad_pro$/i.test(projectPath) ? projectPath.replace(/\.kicad_pro$/i, '.kicad_sch') : projectPath;
}
