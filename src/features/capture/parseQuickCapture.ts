/**
 * 한 줄 입력 파서.
 * "점심 성수 카페에서 민지랑 12000원" 같은 문장을 기록 초안으로 바꾼다.
 * 규칙 기반이라 오프라인·무비용으로 동작하고, 결과는 저장 전에 칩으로 보여 준다.
 */

export type QuickCaptureKind = "activity" | "task" | "log" | "weight" | "income";

export type QuickCaptureDraft = {
  kind: QuickCaptureKind;
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  category?: string;
  companions: string[];
  placeName?: string;
  amount?: number;
  durationMinutes?: number;
  distanceKm?: number;
  food?: string;
  mood?: number;
  weightKg?: number;
  memo?: string;
};

const CATEGORY_RULES: Array<{ category: string; pattern: RegExp }> = [
  { category: "이동", pattern: /(출근|퇴근|버스|지하철|택시|운전|기차|KTX|비행기|이동|걸어서)/i },
  { category: "운동", pattern: /(운동|헬스|러닝|달리기|요가|필라테스|수영|자전거|등산|스트레칭|축구|농구|테니스|클라이밍)/ },
  { category: "업무", pattern: /(회의|미팅|업무|출장|보고|발표|코딩|작업|야근)/ },
  { category: "공부", pattern: /(공부|강의|수업|시험|과제|스터디)/ },
  { category: "독서", pattern: /(독서|책)/ },
  { category: "영화", pattern: /(영화|넷플릭스|드라마|유튜브)/ },
  { category: "소비", pattern: /(쇼핑|구매|샀|주문|결제)/ },
  { category: "수면", pattern: /(낮잠|잠|취침)/ },
  // 식사는 가장 흔한 단어(카페, 커피)를 포함하므로 다른 분류가 없을 때만 고른다.
  { category: "식사", pattern: /(아침|점심|저녁|야식|브런치|먹|식사|밥|라면|커피|카페|술|회식|배달)/ },
];

const MEAL_TIMES: Record<string, string> = { 아침: "08:00", 브런치: "11:00", 점심: "12:30", 저녁: "19:00", 야식: "22:30" };

export function parseQuickCapture(input: string, baseDate: string): QuickCaptureDraft {
  let text = ` ${input.trim()} `;
  const draft: QuickCaptureDraft = { kind: "activity", title: "", date: baseDate, companions: [] };

  const take = (pattern: RegExp, handler: (match: RegExpMatchArray) => void) => {
    const match = text.match(pattern);
    if (!match) return false;
    handler(match);
    text = text.replace(match[0], " ");
    return true;
  };

  // 1) 유형 접두어
  take(/^\s*(할\s?일|todo|투두)\s*[:：]?\s*/i, () => { draft.kind = "task"; });
  take(/^\s*(메모|생각|일기|기록)\s*[:：]\s*/, () => { draft.kind = "log"; });
  take(/^\s*(수입|월급|급여|용돈)\s*[:：]?\s*/, (m) => { draft.kind = "income"; draft.title = m[1] === "수입" ? "" : m[1]; });
  take(/(몸무게|체중)\s*(\d{2,3}(?:\.\d{1,2})?)\s*(kg|킬로)?/i, (m) => { draft.kind = "weight"; draft.weightKg = Number(m[2]); });

  // 2) 날짜
  take(/\s(오늘)\s/, () => undefined);
  take(/\s(내일)\s/, () => { draft.date = shiftDate(baseDate, 1); });
  take(/\s(모레)\s/, () => { draft.date = shiftDate(baseDate, 2); });
  take(/\s(어제)\s/, () => { draft.date = shiftDate(baseDate, -1); });
  take(/\s(그제|그저께)\s/, () => { draft.date = shiftDate(baseDate, -2); });

  // 3) 소요 시간("1시간 30분", "40분") → 시간 → 범위 → 단일 → 식사 시간대
  take(/(\d+(?:\.\d+)?)\s*시간(?:\s*(\d{1,2})\s*분)?|(?<![:\d시])(\d{1,3})\s*분\s*(?:동안)?(?=\s)/, (m) => {
    draft.durationMinutes = m[1] ? Math.round(Number(m[1]) * 60 + Number(m[2] ?? 0)) : Number(m[3]);
  });
  const timeToken = String.raw`(오전|오후|아침|저녁|밤|새벽)?\s*(\d{1,2})(?:\s*시\s*(\d{1,2}|반)?분?)에?`;
  take(new RegExp(`${timeToken}\\s*(?:~|-|부터)\\s*${timeToken}(?:까지)?`), (m) => {
    draft.startTime = toTime(m[1], m[2], m[3]);
    draft.endTime = toTime(m[4] ?? m[1], m[5], m[6]);
  });
  if (!draft.startTime) {
    take(/(오전|오후|저녁|밤)?\s*(\d{1,2}):(\d{2})/, (m) => { draft.startTime = toTime(m[1] ?? "24h", m[2], m[3]); });
  }
  if (!draft.startTime) {
    take(new RegExp(timeToken), (m) => { draft.startTime = toTime(m[1], m[2], m[3]); });
  }

  // 3-1) 거리: "5km", "3.2키로" (체중 입력이 아닐 때만)
  if (draft.kind !== "weight") {
    take(/(\d+(?:\.\d+)?)\s*(km|킬로미터|키로)(?![가-힣])/i, (m) => { draft.distanceKm = Number(m[1]); });
  }

  // 4) 금액: "12000원", "1.2만원", "3만 원", "₩8,000"
  take(/₩\s?(\d[\d,]*)|(\d[\d,]*(?:\.\d+)?)\s*(만|천)?\s*원/, (m) => {
    if (m[1]) { draft.amount = Number(m[1].replace(/,/g, "")); return; }
    const base = Number(m[2].replace(/,/g, ""));
    const unit = m[3] === "만" ? 10000 : m[3] === "천" ? 1000 : 1;
    draft.amount = Math.round(base * unit);
  });

  // 5) 기분: "기분 4", "기분좋음", 이모지
  take(/기분\s*([1-5])\b/, (m) => { draft.mood = Number(m[1]); });
  if (draft.mood === undefined) {
    take(/기분\s*(최고\S*|아주\s*좋\S*|좋\S*|보통\S*|별로\S*|나\S*|최악\S*)/, (m) => { draft.mood = moodFromWord(m[1]); });
  }

  // 6) 함께한 사람: "민지랑", "엄마하고", "팀원들과 함께", "@지훈"
  const companionPattern = /(?:^|\s)([가-힣A-Za-z]{1,8})(랑|하고|[와과]\s?(?:함께|같이))(?=\s)/;
  for (let guard = 0; guard < 5; guard += 1) {
    const found = take(companionPattern, (m) => {
      // "민지이랑"처럼 받침 없는 이름 뒤 '이'는 조사로 본다.
      const name = m[2] === "랑" && m[1].length >= 3 && m[1].endsWith("이") ? m[1].slice(0, -1) : m[1];
      if (!isStopWord(name)) draft.companions.push(name);
    });
    if (!found) break;
  }
  for (let guard = 0; guard < 5; guard += 1) {
    if (!take(/\s@([가-힣A-Za-z0-9]{1,12})(?=\s)/, (m) => { draft.companions.push(m[1]); })) break;
  }

  // 7) 장소: "성수 카페에서", "#스타벅스"
  take(/\s#([^\s#]{1,20})(?=\s)/, (m) => { draft.placeName = m[1]; });
  if (!draft.placeName) {
    const placeMatch = text.match(/\s([가-힣A-Za-z0-9]{1,15}(?:\s[가-힣A-Za-z0-9]{1,15})?)에서(?=\s)/);
    if (placeMatch) {
      // "점심 성수에서"의 '점심'처럼 앞 단어가 시간대·날짜 말이면 장소에서 빼고 본문에 남긴다.
      const words = placeMatch[1].trim().split(" ");
      const lead = words.length > 1 && /^(아침|점심|저녁|야식|브런치|오늘|내일|어제|오전|오후|밤|새벽)$/.test(words[0]) ? words.shift() : undefined;
      draft.placeName = words.join(" ");
      text = text.replace(placeMatch[0], lead ? ` ${lead} ` : " ");
    }
  }

  // 8) 분류·식사 시간대
  const fullText = input;
  const mealWord = Object.keys(MEAL_TIMES).find((word) => fullText.includes(word));
  if (draft.kind === "activity") {
    draft.category = CATEGORY_RULES.find((rule) => rule.pattern.test(fullText))?.category;
    if (!draft.category && draft.companions.length > 0) draft.category = "만남";
    if (!draft.startTime && mealWord) draft.startTime = MEAL_TIMES[mealWord];
    if (draft.startTime && !draft.endTime && draft.durationMinutes) draft.endTime = addMinutes(draft.startTime, draft.durationMinutes);
    if (draft.category === "식사") {
      const food = text.replace(/(아침|점심|저녁|야식|브런치|식사|먹음|먹었다|먹었음|먹기|먹고|먹)/g, " ").replace(/\s+/g, " ").trim();
      if (food && food.length <= 20) draft.food = food;
    }
  }

  // 9) 제목: 남은 텍스트. 비면 분류나 식사 단어를 쓴다.
  const rest = text.replace(/\s+/g, " ").trim();
  if (!draft.title || draft.kind !== "income") draft.title = rest;
  if (!draft.title) draft.title = draft.kind === "weight" ? "체중" : draft.kind === "income" ? "수입" : mealWord ?? draft.category ?? "";
  if (draft.kind === "log") draft.memo = input.replace(/^\s*(메모|생각|일기|기록)\s*[:：]\s*/, "").trim();

  // "해야", "하기"로 끝나는 미래 문장은 할 일로 본다.
  if (draft.kind === "activity" && /(해야\s?(함|해|돼|됨)?|[하가사]기|보내기|할 것|챙기기|예약)$/.test(input.trim())) draft.kind = "task";
  if (draft.kind === "activity" && draft.date > baseDate) draft.kind = "task";

  return draft;
}

function toTime(period: string | undefined, hourText: string, minuteText?: string) {
  let hour = Number(hourText);
  const minute = minuteText === "반" ? 30 : minuteText ? Number(minuteText) : 0;
  if ((period === "오후" || period === "저녁" || period === "밤") && hour < 12) hour += 12;
  if ((period === "오전" || period === "새벽" || period === "아침") && hour === 12) hour = 0;
  if (!period && hour >= 1 && hour <= 6) hour += 12; // "3시 미팅"은 보통 오후. "24h"는 HH:MM 그대로
  hour = Math.min(Math.max(hour, 0), 23);
  return `${String(hour).padStart(2, "0")}:${String(Math.min(Math.max(minute, 0), 59)).padStart(2, "0")}`;
}

function addMinutes(time: string, minutes: number) {
  const [hour, minute] = time.split(":").map(Number);
  const total = Math.min(hour * 60 + minute + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function moodFromWord(word: string) {
  if (/최고|아주/.test(word)) return 5;
  if (/좋/.test(word)) return 4;
  if (/별로/.test(word)) return 2;
  if (/보통/.test(word)) return 3;
  if (/최악/.test(word)) return 1;
  return 2;
}

const STOP_WORDS = new Set(["나", "저", "혼자", "같이", "함께", "그리고", "오늘", "내일", "어제", "점심", "저녁", "아침", "회사", "집", "카페", "커피", "밥"]);

function isStopWord(word: string) {
  return STOP_WORDS.has(word);
}

function shiftDate(dateKey: string, offset: number) {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + offset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
