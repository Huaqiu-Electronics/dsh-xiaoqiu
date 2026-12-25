/**
 * 宠物顶层四态：闲置（睡觉）、正常（清醒待机）、提问（等用户回答/批准）、工作（AI 思考或输出中）。
 *
 * 由睡觉状态与工作状态档位派生，优先级：闲置 > 提问 > 工作 > 正常：
 *   - 闲置：sleeping = true（睡姿循环归睡觉状态机）
 *   - 提问：工作档位 waiting（ask_user_question / approval/asked）
 *   - 工作：其余工作档位（thinking / working / result / success / error）
 *   - 正常：醒着且没有活动工作状态
 *
 * 纯函数、无副作用；两端与桌面 Helper 共用同一份判定，避免各自漂移。
 * @module dsh-pet/src/shared/pet-state
 */
import type { WorkStatusState } from './work-status.ts';

/** 宠物顶层四态。 */
export const PET_STATES = ['idle', 'normal', 'asking', 'working'] as const;
export type PetState = (typeof PET_STATES)[number];

/** 派生四态所需的输入。 */
export interface PetStateInput {
  /** 此刻是否在睡（含入睡/醒来过渡）。 */
  sleeping: boolean;
  /** 当前工作档位；null / undefined 表示没有活动工作状态。 */
  workState: WorkStatusState | null | undefined;
}

/**
 * 由睡觉与工作档位派生宠物顶层四态。
 *
 * @param input - 睡眠标记与当前工作档位。
 * @returns 四态之一；闲置优先于一切，提问只认 waiting 档。
 */
export function derivePetState(input: PetStateInput): PetState {
  if (input.sleeping) return 'idle';
  const state = input.workState;
  if (state === null || state === undefined) return 'normal';
  if (state === 'waiting') return 'asking';
  return 'working';
}
