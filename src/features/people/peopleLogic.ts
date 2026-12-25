/**
 * 사람 이름 정리: 합치기·비슷한 이름 찾기·목록에 없는 이름 찾기.
 * 기록(활동·할 일·일정)은 companions 칸에 "민지, 준호"처럼 이름을 글자로 저장하고,
 * 사람 목록(people)과는 이름이 같은지로만 이어진다.
 */

const SEPARATOR = /[,，、·]/;

export function splitNames(value?: string | null) {
  return (value ?? "").split(SEPARATOR).map((item) => item.trim()).filter(Boolean);
}

/** 띄어쓰기·대소문자만 다른 이름을 같은 이름으로 본다. */
export function normalizeName(name: string) {
  return name.replace(/\s+/g, "").toLowerCase();
}

/**
 * companions 값에서 fromName을 intoName으로 바꾼다. 한 기록에 두 이름이 다 있으면 하나만 남긴다.
 * 바뀌는 게 없으면 원래 값을 그대로 돌려준다(쓸데없는 저장을 막기 위해).
 */
export function mergeCompanionValue(value: string | null | undefined, fromName: string, intoName: string) {
  const names = splitNames(value);
  if (!names.includes(fromName)) return value ?? null;
  const next: string[] = [];
  for (const name of names.map((item) => (item === fromName ? intoName : item))) {
    if (!next.includes(name)) next.push(name);
  }
  return next.join(", ") || null;
}

/** 두 메모를 합친다. 같은 줄은 한 번만. */
export function mergeMemos(intoMemo?: string, fromMemo?: string) {
  const lines = [intoMemo, fromMemo].map((item) => item?.trim()).filter(Boolean) as string[];
  return [...new Set(lines)].join("\n") || undefined;
}

/** 기록에 나온 이름별 건수 */
export function countRecordNames(values: Array<string | null | undefined>) {
  const counts = new Map<string, number>();
  for (const value of values) {
    for (const name of new Set(splitNames(value))) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return counts;
}

const TITLE_SUFFIX = /(님|씨|대리|과장|차장|부장|팀장|실장|본부장|지사장|사장|위원장|대표|이사|주임|사원|선배|후배|선생|교수|원장|소장)+$/;

/** 호칭·직함을 뗀 이름: "김민재 과장님" → "김민재". 남는 게 없으면 원래 이름. */
export function coreName(name: string) {
  const compact = normalizeName(name);
  const stripped = compact.replace(TITLE_SUFFIX, "");
  return stripped.length >= 2 ? stripped : compact;
}

export type SimilarNamePair = {
  /** 합쳐서 없어질 이름 */
  from: string;
  /** 남길 이름 */
  into: string;
  fromCount: number;
  intoCount: number;
  reason: "spacing" | "title" | "surname";
};

export function pairKey(a: string, b: string) {
  return [a, b].sort().join("\u0000");
}

const HANGUL_NAME = /^[가-힣]+$/;

/**
 * 중복일 수 있는 이름 짝을 찾는다(제안만, 자동으로 합치지 않음).
 * - 띄어쓰기·대소문자만 다름: "김 민지" / "김민지"
 * - 호칭·직함만 다름: "김민재" / "김민재 과장님"
 * - 성만 붙고 빠짐: "민지" / "김민지" (한글 2~3자 이름 + 한 글자 성)
 * 남길 이름은 목록에 있는 쪽 → 기록이 많은 쪽 → 긴(성까지 있는) 쪽 순으로 고른다.
 */
export function findSimilarNamePairs(names: string[], counts: Map<string, number>, listed: Set<string>, dismissed: Set<string> = new Set()) {
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  const pairs: SimilarNamePair[] = [];
  const seen = new Set<string>();

  const choose = (a: string, b: string, reason: SimilarNamePair["reason"]) => {
    const key = pairKey(a, b);
    if (seen.has(key) || dismissed.has(key)) return;
    seen.add(key);
    const score = (name: string) => [listed.has(name) ? 1 : 0, counts.get(name) ?? 0, name.length];
    const [sa, sb] = [score(a), score(b)];
    const aWins = sa[0] !== sb[0] ? sa[0] > sb[0] : sa[1] !== sb[1] ? sa[1] > sb[1] : sa[2] >= sb[2];
    const [into, from] = aWins ? [a, b] : [b, a];
    pairs.push({ from, fromCount: counts.get(from) ?? 0, into, intoCount: counts.get(into) ?? 0, reason });
  };

  for (let i = 0; i < unique.length; i += 1) {
    for (let j = i + 1; j < unique.length; j += 1) {
      const a = unique[i];
      const b = unique[j];
      if (normalizeName(a) === normalizeName(b)) {
        choose(a, b, "spacing");
        continue;
      }
      const [na, nb] = [coreName(a), coreName(b)];
      if (na === nb) {
        choose(a, b, "title");
        continue;
      }
      const [short, long] = na.length < nb.length ? [na, nb] : [nb, na];
      if (HANGUL_NAME.test(short) && HANGUL_NAME.test(long) && short.length >= 2 && long.length === short.length + 1 && long.endsWith(short)) {
        choose(a, b, "surname");
      }
    }
  }

  return pairs.sort((left, right) => right.fromCount + right.intoCount - (left.fromCount + left.intoCount));
}

/** 기록에는 있지만 사람 목록에 없는 이름(많이 나온 순) */
export function findUnlistedNames(counts: Map<string, number>, listed: Set<string>) {
  return [...counts.entries()]
    .filter(([name]) => !listed.has(name))
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "ko"))
    .map(([name, count]) => ({ count, name }));
}
