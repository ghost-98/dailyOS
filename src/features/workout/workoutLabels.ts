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

/**
 * 입력할 때 고르는 운동 종류는 네 가지다. 입력 방식이 다르기 때문:
 * 맨몸운동(종목·횟수), 러닝(거리·시간), 웨이트(종목·무게·횟수), 기타(무엇을 했는지·시간).
 * 예전 유형(자전거·수영·등산·스트레칭·구기)은 지우지 않고 '기타'로 묶어 보여 준다.
 */
export type WorkoutKind = "bodyweight" | "running" | "weight" | "etc";
export const WORKOUT_KINDS: Array<{ key: WorkoutKind; label: string }> = [
  { key: "bodyweight", label: "맨몸운동" },
  { key: "running", label: "러닝" },
  { key: "weight", label: "웨이트" },
  { key: "etc", label: "기타" },
];

export function workoutKind(type: WorkoutType): WorkoutKind {
  return type === "bodyweight" || type === "running" || type === "weight" ? type : "etc";
}

/** 세트 기록이 중심인 유형 */
export function isStrengthType(type: WorkoutType) {
  return type === "weight" || type === "bodyweight";
}

/** 거리 기록이 중심인 유형 */
export function isDistanceType(type: WorkoutType) {
  return type === "running" || type === "cycling" || type === "swimming" || type === "hiking";
}
