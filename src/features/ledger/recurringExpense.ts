import type { ExpenseRecord, RecurringExpenseRecord } from "@/types/domain";

/** YYYY-MM-DD → YYYY-MM */
export function monthOf(dateKey: string) {
  return dateKey.slice(0, 7);
}

function nextMonth(month: string) {
  const [year, value] = month.split("-").map(Number);
  return value === 12 ? `${year + 1}-01` : `${year}-${String(value + 1).padStart(2, "0")}`;
}

/** 그 달의 결제일. 없는 날(2월 30일 등)은 말일로 맞춘다. */
export function occurrenceDate(month: string, dayOfMonth: number) {
  const [year, value] = month.split("-").map(Number);
  const lastDay = new Date(year, value, 0).getDate();
  return `${month}-${String(Math.min(Math.max(dayOfMonth, 1), lastDay)).padStart(2, "0")}`;
}

/**
 * 아직 기록하지 않았고 결제일이 지난(오늘 포함) 회차들.
 * 마지막으로 기록한 달 다음 달부터 오늘까지만 본다. 한 번에 최대 24회까지 채운다.
 */
export function dueOccurrences(rule: RecurringExpenseRecord, today: string) {
  if (!rule.isActive || rule.amount <= 0) return [];
  const result: Array<{ month: string; date: string }> = [];
  let month = rule.lastPostedMonth && rule.lastPostedMonth >= rule.startMonth ? nextMonth(rule.lastPostedMonth) : rule.startMonth;
  const currentMonth = monthOf(today);
  for (let guard = 0; guard < 24 && month <= currentMonth; guard += 1) {
    if (rule.endMonth && month > rule.endMonth) break;
    const date = occurrenceDate(month, rule.dayOfMonth);
    if (date > today) break;
    result.push({ month, date });
    month = nextMonth(month);
  }
  return result;
}

/** 다음 결제일(오늘 이후 첫 회차). 끝났으면 undefined. */
export function nextOccurrence(rule: RecurringExpenseRecord, today: string) {
  if (!rule.isActive) return undefined;
  let month = monthOf(today) < rule.startMonth ? rule.startMonth : monthOf(today);
  for (let guard = 0; guard < 3; guard += 1) {
    if (rule.endMonth && month > rule.endMonth) return undefined;
    const date = occurrenceDate(month, rule.dayOfMonth);
    if (date > today && (!rule.lastPostedMonth || month > rule.lastPostedMonth)) return date;
    month = nextMonth(month);
  }
  return undefined;
}

/**
 * 규칙·달마다 늘 같은 UUID. 여러 기기에서 동시에 채워도 DB의 (대상 종류, 대상 id) 유일 조건 덕에
 * 같은 달 지출이 두 번 생기지 않는다.
 */
export function occurrenceTargetId(ruleId: string, month: string) {
  const text = `${ruleId}:${month}`;
  const words = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b].map((seed) => {
    let hash = seed >>> 0;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
      hash ^= hash >>> 13;
    }
    return hash >>> 0;
  });
  const hex = words.map((word) => word.toString(16).padStart(8, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function titleKey(title: string) {
  return title.trim().toLowerCase().replace(/\s+/g, "");
}

/** 이름만 봐도 매달 나가는 돈일 가능성이 큰 말 */
const RECURRING_WORDS = /구독|회비|월세|관리비|요금|보험|통신|넷플릭스|유튜브|티빙|웨이브|디즈니|쿠팡\s*와우|멤버십|정기|렌탈|이용료|적금|후원|학원비|수강료|헬스장|월\s*납/;

/**
 * 반복 지출로 보이는 기록: 같은 이름·같은 금액이 한 달에 한 번꼴로 나오고 아직 규칙이 없는 것.
 * - 이름에 구독·회비·요금 같은 말이 있으면 두 달,
 * - 아니면 세 달 이상 비슷한 날짜(±3일)에 나와야 제안한다. 점심·노래방처럼 우연히 겹친 지출은 빼기 위해서다.
 */
export function findRecurringCandidates(expenses: ExpenseRecord[], rules: RecurringExpenseRecord[], dismissed: Set<string> = new Set()) {
  const known = new Set(rules.map((rule) => titleKey(rule.title)));
  const groups = new Map<string, { title: string; amount: number; months: Set<string>; days: number[]; category: ExpenseRecord["category"] }>();
  for (const expense of expenses) {
    if (expense.targetType === "recurring") continue;
    const key = `${titleKey(expense.title)}|${expense.amount}`;
    const group = groups.get(key) ?? { title: expense.title.trim(), amount: expense.amount, months: new Set<string>(), days: [], category: expense.category };
    group.months.add(monthOf(expense.date));
    group.days.push(Number(expense.date.slice(8, 10)));
    if (group.category === "etc" && expense.category !== "etc") group.category = expense.category;
    groups.set(key, group);
  }
  return [...groups.entries()]
    .flatMap(([key, group]) => {
      if (known.has(titleKey(group.title)) || dismissed.has(key)) return [];
      // 한 달에 여러 번 나오는 지출(커피 등)은 반복 결제가 아니다.
      if (group.days.length > group.months.size + 1) return [];
      const sorted = [...group.days].sort((a, b) => a - b);
      const dayOfMonth = sorted[Math.floor(sorted.length / 2)];
      const steady = sorted.every((day) => Math.abs(day - dayOfMonth) <= 3);
      const named = RECURRING_WORDS.test(group.title);
      if (!(named && group.months.size >= 2) && !(steady && group.months.size >= 3)) return [];
      return [{ key, title: group.title, amount: group.amount, category: group.category, months: group.months.size, dayOfMonth }];
    })
    .sort((a, b) => b.months - a.months || b.amount - a.amount)
    .slice(0, 3);
}
