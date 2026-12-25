import { getCurrentUserId } from "@/lib/authUser";
import { supabase } from "@/lib/supabase";
import { mergeCompanionValue, mergeMemos } from "@/features/people/peopleLogic";
import type { PersonRecord } from "@/types/domain";

type PersonRow = {
  id: string;
  name: string;
  memo: string | null;
};

const personColumns = "id,name,memo";

function mapRowToPerson(row: PersonRow): PersonRecord {
  return {
    id: row.id,
    memo: row.memo ?? undefined,
    name: row.name,
  };
}

export async function fetchPeopleFromDb() {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { data, error } = await supabase.from("people").select(personColumns).eq("user_id", userId).order("name", { ascending: true });
  if (error) throw error;
  return (data as PersonRow[]).map(mapRowToPerson);
}

export async function createPersonInDb(input: { memo?: string; name: string }) {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;
  const trimmedName = input.name.trim();
  if (!trimmedName) return null;

  const { data, error } = await supabase
    .from("people")
    .insert({
      memo: input.memo?.trim() || null,
      name: trimmedName,
      user_id: userId,
    })
    .select(personColumns)
    .single();

  if (error?.code === "23505") {
    const { data: existing, error: existingError } = await supabase
      .from("people")
      .select(personColumns)
      .eq("user_id", userId)
      .ilike("name", trimmedName)
      .maybeSingle();

    if (existingError) throw existingError;
    return existing ? mapRowToPerson(existing as PersonRow) : null;
  }

  if (error) throw error;
  return mapRowToPerson(data as PersonRow);
}

export async function updatePersonInDb(person: PersonRecord, previousName?: string) {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const nextName = person.name.trim();
  const { data, error } = await supabase
    .from("people")
    .update({
      memo: person.memo?.trim() || null,
      name: nextName,
    })
    .eq("id", person.id)
    .eq("user_id", userId)
    .select(personColumns)
    .single();

  if (error) throw error;

  if (previousName && previousName !== nextName) {
    await renamePersonAcrossRecordsInDb(previousName, nextName);
  }

  return mapRowToPerson(data as PersonRow);
}

export async function deletePersonFromDb(id: string) {
  if (!supabase) return false;
  const userId = await getCurrentUserId();
  if (!userId) return false;
  const { error } = await supabase.from("people").delete().eq("id", id).eq("user_id", userId);
  if (error) throw error;
  return true;
}

async function renamePersonAcrossRecordsInDb(previousName: string, nextName: string) {
  await rewriteCompanionNameInDb(previousName, nextName);
}

const COMPANION_TABLES = ["calendar_events", "tasks", "life_activities"] as const;

/** 활동·할 일·일정의 companions에서 이름을 바꾼다(한 기록에 겹치면 하나만). 바뀐 기록 수를 돌려준다. */
async function rewriteCompanionNameInDb(fromName: string, intoName: string) {
  if (!supabase) return 0;
  const userId = await getCurrentUserId();
  if (!userId) return 0;
  const counts = await Promise.all(COMPANION_TABLES.map((table) => rewriteCompanionNameInTable(table, userId, fromName, intoName)));
  return counts.reduce((sum, count) => sum + count, 0);
}

async function rewriteCompanionNameInTable(table: (typeof COMPANION_TABLES)[number], userId: string, fromName: string, intoName: string) {
  if (!supabase) return 0;
  const pattern = `%${fromName.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
  const { data, error } = await supabase.from(table).select("id,companions").eq("user_id", userId).ilike("companions", pattern);
  if (error) throw error;

  let changed = 0;
  for (const row of (data ?? []) as Array<{ companions: string | null; id: string }>) {
    const nextCompanions = mergeCompanionValue(row.companions, fromName, intoName);
    if (nextCompanions === row.companions) continue;
    const { error: updateError } = await supabase.from(table).update({ companions: nextCompanions }).eq("id", row.id).eq("user_id", userId);
    if (updateError) throw updateError;
    changed += 1;
  }
  return changed;
}

/**
 * fromName을 intoName으로 합친다. 순서가 중요하다: 기록 속 이름을 먼저 바꾸고, 사람 목록은 마지막에 정리한다.
 * 중간에 실패해도 다시 실행하면 이어서 끝난다(이미 바뀐 기록은 건너뜀). 기록 자체는 지우지 않는다.
 * - 둘 다 목록에 있음: 메모를 합쳐 남길 사람에 저장하고, 없어질 사람 항목만 지움
 * - 없어질 이름만 목록에 있음: 그 항목의 이름을 남길 이름으로 바꿈
 * - 없어질 이름이 목록에 없음: 기록만 바꿈
 */
export async function mergePersonNamesInDb({ fromName, fromPerson, intoName, intoPerson }: { fromName: string; fromPerson?: PersonRecord; intoName: string; intoPerson?: PersonRecord }) {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;
  if (fromName === intoName) return { changedRecords: 0, people: null };

  const changedRecords = await rewriteCompanionNameInDb(fromName, intoName);

  if (fromPerson && intoPerson) {
    const memo = mergeMemos(intoPerson.memo, fromPerson.memo);
    if (memo !== intoPerson.memo) {
      const { error } = await supabase.from("people").update({ memo: memo ?? null }).eq("id", intoPerson.id).eq("user_id", userId);
      if (error) throw error;
    }
    const { error } = await supabase.from("people").delete().eq("id", fromPerson.id).eq("user_id", userId);
    if (error) throw error;
  } else if (fromPerson) {
    const { error } = await supabase.from("people").update({ name: intoName }).eq("id", fromPerson.id).eq("user_id", userId);
    if (error) throw error;
  }

  return { changedRecords, people: await fetchPeopleFromDb() };
}
