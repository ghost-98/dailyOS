import { redirect } from "next/navigation";

/** 운동은 보관함의 한 렌즈로 옮겼다. 예전 주소와 ?start=1 바로 기록은 그대로 이어 준다. */
export default async function WorkoutPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const { start } = await searchParams;
  redirect(`/m/other?view=workout${start === "1" ? "&start=1" : ""}`);
}
