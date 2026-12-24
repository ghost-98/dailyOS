import type { WorkoutType } from "@/types/domain";

export const WORKOUT_TYPE_LABELS: Record<WorkoutType, string> = {
  bodyweight: "맨몸운동",
  cycling: "자전거",
  etc: "운동",
  hiking: "등산",
  running: "러닝",
  sports: "구기·스포츠",
  stretching: "스트레칭",
  swimming: "수영",
  weight: "웨이트",
};

export const WORKOUT_TYPES = Object.keys(WORKOUT_TYPE_LABELS) as WorkoutType[];

/** 세트 기록이 중심인 유형 */
export function isStrengthType(type: WorkoutType) {
  return type === "weight" || type === "bodyweight";
}

/** 거리 기록이 중심인 유형 */
export function isDistanceType(type: WorkoutType) {
  return type === "running" || type === "cycling" || type === "swimming" || type === "hiking";
}
