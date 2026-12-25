import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const cache = new Map();
function load(file) {
  const absolute = path.resolve(file);
  if (cache.has(absolute)) return cache.get(absolute).exports;
  const loadedModule = { exports: {} };
  cache.set(absolute, loadedModule);
  const code = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const run = vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: absolute });
  run(specifier => specifier.startsWith('@/') ? load('src/' + specifier.slice(2) + '.ts') : require(specifier), loadedModule, loadedModule.exports);
  return loadedModule.exports;
}

const { buildRecordSearchItems } = load('src/features/records/search/recordSearchItems.ts');
const { buildRecordPeopleSummaries, parseCompanions } = load('src/features/records/people/recordPeople.ts');
assert.deepEqual(parseCompanions('민수, 지수 · 은영'), ['민수', '지수', '은영']);
const activity = {
  id: 'activity-1', date: '2026-10-08', title: '저녁 식사', category: '식사', isAllDay: false,
  startTime: '18:30', companions: '민수, 지수', food: '파에야', placeName: '까사델스페인',
  placeAddress: '광주 양림동', memo: '친구들과 식사', expenseAmount: 32000,
};
const log = { id: 'log-1', date: activity.date, content: '맛있었다', linkedTargetType: 'activity', linkedTargetId: activity.id };
const expense = { id: 'expense-1', date: activity.date, title: activity.title, amount: 32000, category: 'food', targetType: 'activity', targetId: activity.id };
const records = buildRecordSearchItems([], [], [activity], [expense], [], [log], [], [], []);
assert.equal(records.length, 3);
const item = records.find(record => record.type === 'activity');
assert.equal(item.title, activity.title);
assert.ok(item.facts.some(fact => fact.kind === 'place' && fact.text.includes('양림동')));
assert.ok(item.facts.some(fact => fact.kind === 'food' && fact.text.includes('파에야')));
assert.ok(item.tags.includes('민수, 지수'));
assert.deepEqual(buildRecordSearchItems([], [], [], [], [], [], [], [], []), []);
const people = buildRecordPeopleSummaries([], [], [activity], [expense], [log], []);
assert.equal(people.length, 2);
assert.equal(people[0].expenseTotal, 32000);
assert.equal(people[0].logs[0].id, log.id);
assert.equal(people[0].items[0].focusId, 'activity-activity-1');

// 한 줄 입력 파서
const { parseQuickCapture } = load('src/features/capture/parseQuickCapture.ts');
const lunch = parseQuickCapture('점심 민수랑 김치찌개 12000원', '2026-12-24');
assert.equal(lunch.kind, 'activity');
assert.equal(lunch.amount, 12000);
assert.ok(lunch.companions.includes('민수'));
assert.equal(parseQuickCapture('내일 치과 가기', '2026-12-24').kind, 'task');
assert.equal(parseQuickCapture('내일 치과 가기', '2026-12-24').date, '2026-12-25');
assert.equal(parseQuickCapture('메모: 오늘은 조용했다', '2026-12-24').kind, 'log');
assert.equal(parseQuickCapture('몸무게 70.5', '2026-12-24').kind, 'weight');

// 반복 할 일
const { buildNextRecurringTask, isHabitScheduled, habitStreak } = load('src/features/plan/planLogic.ts');
const weekly = { id: 't1', title: '주간 정리', status: 'todo', scheduledDate: '2026-12-24', recurrence: 'weekly', deferredCount: 0, priority: 'normal' };
assert.equal(buildNextRecurringTask(weekly).scheduledDate, '2026-12-31');
assert.equal(buildNextRecurringTask({ ...weekly, recurrence: undefined }), undefined);
const habit = { id: 'h1', name: '물 2L', scheduleDays: [1, 3, 5], isArchived: false };
assert.equal(isHabitScheduled(habit, '2026-12-24'), false); // 목요일
assert.equal(habitStreak(habit, [{ id: 'l1', habitId: 'h1', date: '2026-12-23' }, { id: 'l2', habitId: 'h1', date: '2026-12-21' }], '2026-12-24'), 2);

// 운동 지표
const { estimateOneRepMax } = load('src/features/workout/workoutMetrics.ts');
const { getWeekStart, formatShortDate } = load('src/features/calendar/dateUtils.ts');
assert.equal(Math.round(estimateOneRepMax(100, 5)), 117);
assert.equal(formatShortDate('2026-12-24', '2026-12-25'), '12월 24일 목');
assert.equal(formatShortDate('2025-01-02', '2026-12-25'), '2025년 1월 2일 목');
const { formatWonCompact } = load('src/features/records/format/recordFormatters.ts');
assert.equal(formatWonCompact(12000), '12,000원');
assert.equal(formatWonCompact(340000), '34만원');
assert.equal(formatWonCompact(1400300), '140만원');
assert.equal(formatWonCompact(-283210), '−28.3만원');
assert.equal(getWeekStart('2026-12-24'), '2026-12-21');

// 인사이트: 취침→기상 수면 계산, 기간 요약
const { buildDailyMetrics, summarizePeriod } = load('src/features/insights/dailyMetrics.ts');
const empty = { events: [], tasks: [], activities: [], expenses: [], incomes: [], dailyLogs: [], lifePhotos: [], weights: [], workouts: [], checkins: [], habits: [], habitLogs: [] };
const sleepSources = { ...empty,
  activities: [
    { id: 'a1', date: '2026-12-23', title: '취침', category: '취침', startTime: '23:30', isAllDay: false },
    { id: 'a2', date: '2026-12-24', title: '기상', category: '기상', startTime: '07:00', isAllDay: false },
  ],
  checkins: [{ id: 'c1', date: '2026-12-24', mood: 4, tags: [] }],
};
const days = buildDailyMetrics(sleepSources, '2026-12-23', '2026-12-24');
assert.equal(days.length, 2);
assert.equal(days[1].sleepMinutes, 450);
const summary = summarizePeriod(days);
assert.equal(summary.avgSleepMinutes, 450);
assert.equal(summary.avgMood, 4);

// 기록 연결: 운동 문장 → 운동 세션, 습관 자동 달성
const { routeCapture, buildWorkoutFromDraft, mergeHabitLogs, findHabitEvidence, buildWorkoutLog, isWorkoutActivity } = load('src/features/links/recordLinks.ts');
const runText = '오후 6:30 러닝 40분 5km 기분 좋음';
const run = parseQuickCapture(runText, '2026-12-24');
assert.equal(run.distanceKm, 5);
assert.equal(routeCapture(run, runText), 'workout');
const runSession = buildWorkoutFromDraft(run, runText, 'w1');
assert.equal(runSession.type, 'running');
assert.equal(runSession.durationMinutes, 40);
assert.equal(runSession.condition, 'good');
const seongsu = parseQuickCapture('점심 성수에서 민지랑 김치찌개 12000원', '2026-12-24');
assert.equal(seongsu.placeName, '성수');
assert.equal(seongsu.startTime, '12:30');
const ptText = '헬스 PT 50000원';
assert.equal(routeCapture(parseQuickCapture(ptText, '2026-12-24'), ptText), 'activity'); // 돈 낸 운동은 지출 연결 위해 활동
assert.equal(routeCapture(lunch, '점심 민수랑 김치찌개 12000원'), 'activity');
const habitSources = { activities: [{ id: 'a', date: '2026-12-24', title: '독서 1시간', category: '독서' }], dailyLogs: [{ id: 'd', date: '2026-12-23', content: '메모' }], workouts: [runSession] };
assert.equal(findHabitEvidence({ id: 'h', name: '🏃 운동하기', isArchived: false }, '2026-12-24', habitSources), '운동 기록');
assert.equal(findHabitEvidence({ id: 'h', name: '러닝 30분', isArchived: false }, '2026-12-24', habitSources), '운동 기록');
assert.ok(findHabitEvidence({ id: 'h', name: '📚 독서 30분', isArchived: false }, '2026-12-24', habitSources).includes('독서'));
assert.equal(findHabitEvidence({ id: 'h', name: '일기 쓰기', isArchived: false }, '2026-12-23', habitSources), '하루 기록');
assert.equal(findHabitEvidence({ id: 'h', name: '물 2L', isArchived: false }, '2026-12-24', habitSources), undefined);
const merged = mergeHabitLogs([{ id: 'h1', name: '운동', isArchived: false }], [{ id: 'm', habitId: 'h1', date: '2026-12-24', value: 1 }], habitSources, ['2026-12-24', '2026-12-23']);
assert.equal(merged.length, 1); // 직접 체크가 있으면 자동분을 겹쳐 만들지 않는다
// 운동 기록 = 운동 세션 + '운동' 카테고리 활동
assert.equal(isWorkoutActivity({ id: 'a', date: '2026-12-01', title: '테니스', category: '운동' }), true);
assert.equal(isWorkoutActivity({ id: 'b', date: '2026-12-01', title: '러닝 크루', category: '만남' }), false);
assert.equal(isWorkoutActivity({ id: 'c', date: '2026-12-01', title: '한강 러닝' }), true);
const workoutLog = buildWorkoutLog(
  [{ id: 's1', date: '2026-12-02', type: 'running', condition: 'normal', durationMinutes: 30 }],
  [{ id: 'a1', date: '2026-12-03', title: '테니스', category: '운동', startTime: '19:00', endTime: '20:30' }, { id: 'a2', date: '2026-12-03', title: '점심', category: '식사' }],
);
assert.equal(workoutLog.length, 2);
assert.equal(workoutLog[0].sourceActivityId, 'a1');
assert.equal(workoutLog[0].durationMinutes, 90);
assert.equal(workoutLog[0].type, 'sports');
// 지출 분류 추정
const { guessExpenseCategory } = load('src/features/ledger/expenseCategory.ts');
assert.equal(guessExpenseCategory({ title: '점심 김치찌개' }), 'food');
assert.equal(guessExpenseCategory({ title: '니트 구매', activityCategory: '식사' }), 'shopping');
assert.equal(guessExpenseCategory({ title: '소곱창 구매' }), 'food');
assert.equal(guessExpenseCategory({ title: '연극 : 수상한 PT샵' }), 'culture');
assert.equal(guessExpenseCategory({ title: '11월 데이트 여행통장 입금' }), 'etc');
assert.equal(guessExpenseCategory({ title: '서울로 이동' }), 'transport');
assert.equal(guessExpenseCategory({ title: '림밤 구매' }), 'shopping');
assert.equal(guessExpenseCategory({ title: '집 가는 택시' }), 'transport');
assert.equal(guessExpenseCategory({ title: '민지랑', activityCategory: '식사' }), 'food');
assert.equal(guessExpenseCategory({ title: '무언가' }), 'etc');

// 작년 오늘
const { findOnThisDay } = load('src/features/memories/memoryLogic.ts');
const memory = findOnThisDay('2026-12-25', { activities: [{ id: 'x', date: '2024-12-25', title: '크리스마스 파티', startTime: '19:00' }], dailyLogs: [], lifePhotos: [] });
assert.equal(memory.yearsAgo, 2);
assert.equal(memory.items[0].text, '크리스마스 파티');
assert.equal(findOnThisDay('2026-12-25', { activities: [], dailyLogs: [], lifePhotos: [] }), null);
assert.equal(findOnThisDay('2028-02-29', { activities: [{ id: 'y', date: '2027-02-28', title: 'a' }], dailyLogs: [], lifePhotos: [] }).date, '2027-02-28');

// 사람 이름 정리
const peopleLogic = load('src/features/people/peopleLogic.ts');
assert.equal(peopleLogic.mergeCompanionValue('민지, 준호', '민지', '김민지'), '김민지, 준호');
assert.equal(peopleLogic.mergeCompanionValue('민지, 김민지', '민지', '김민지'), '김민지');
assert.equal(peopleLogic.mergeCompanionValue('민지원', '민지', '김민지'), '민지원');
assert.equal(peopleLogic.mergeMemos('친구', '친구'), '친구');
const nameCounts = peopleLogic.countRecordNames(['민지, 준호', '김민지', '김민지', '김 준호', null]);
const pairs = peopleLogic.findSimilarNamePairs(['김민지', ...nameCounts.keys()], nameCounts, new Set(['김민지']));
assert.deepEqual(pairs.map((pair) => [pair.from, pair.into]).sort(), [['준호', '김 준호'], ['민지', '김민지']].sort());
assert.equal(peopleLogic.findSimilarNamePairs(['민지', '김민지'], nameCounts, new Set(), new Set([peopleLogic.pairKey('민지', '김민지')])).length, 0);
assert.deepEqual(peopleLogic.findSimilarNamePairs(['김민재 과장님', '김민재', '이영주 대리님', '이영은'], new Map(), new Set(['김민재 과장님'])).map((pair) => [pair.from, pair.into]), [['김민재', '김민재 과장님']]);
assert.deepEqual(peopleLogic.findUnlistedNames(nameCounts, new Set(['김민지'])).map((item) => item.name), ['김 준호', '민지', '준호']);

// 주간 리포트 변화 문장
const { describeChanges } = load('src/features/insights/weeklyReport.ts');
const baseSummary = { recordedDays: 5, totalSpend: 100000, workoutCount: 1, topCategories: [], avgSleepMinutes: 400, avgMood: 3 };
const changes = describeChanges({ ...baseSummary, avgSleepMinutes: 450, workoutCount: 3, totalSpend: 200000 }, baseSummary);
assert.equal(changes.length, 3);
assert.ok(changes.some((item) => item.text === '운동 1회 → 3회' && item.tone === 'up'));
assert.ok(changes.some((item) => item.text.startsWith('지출이') && item.tone === 'down'));
assert.ok(changes.some((item) => item.text === '평균 수면이 지난주보다 50분 늘었어요'));
assert.deepEqual(describeChanges(baseSummary, { ...baseSummary, recordedDays: 0 }), []);

// 운동 지난 기록 채우기
const workoutMetrics = load('src/features/workout/workoutMetrics.ts');
const perfSessions = [{ id: 's1', date: '2026-12-20', type: 'weight' }, { id: 's2', date: '2026-12-23', type: 'weight' }];
const perfSets = [
  { id: 'a', sessionId: 's1', exerciseName: '벤치 프레스', setOrder: 1, weightKg: 55, reps: 8, isWarmup: false },
  { id: 'b', sessionId: 's2', exerciseName: '벤치프레스', setOrder: 1, weightKg: 60, reps: 8, isWarmup: false },
  { id: 'c', sessionId: 's2', exerciseName: '벤치프레스', setOrder: 2, weightKg: 60, reps: 8, isWarmup: false },
  { id: 'd', sessionId: 's2', exerciseName: '벤치프레스', setOrder: 3, weightKg: 60, reps: 6, isWarmup: false },
];
const recent = workoutMetrics.buildRecentPerformances(perfSessions, perfSets);
assert.equal(workoutMetrics.lastPerformance(recent, '벤치 프레스').sessionId, 's2');
assert.equal(workoutMetrics.lastPerformance(recent, '벤치프레스', 's2').sessionId, 's1');
assert.equal(workoutMetrics.describePerformance(workoutMetrics.lastPerformance(recent, '벤치프레스').sets), '60kg × 8 ×2 · 60kg × 6');
assert.deepEqual(workoutMetrics.seedSetsFromHistory({ exerciseName: '벤치프레스', sets: 4, weightKg: 40, reps: 10 }, workoutMetrics.lastPerformance(recent, '벤치프레스')).map((set) => set.weightKg), [60, 60, 60, 60]);
assert.deepEqual(workoutMetrics.seedSetsFromHistory({ exerciseName: '스쿼트', sets: 2, weightKg: 80, reps: 5 }, undefined), [{ reps: 5, weightKg: 80 }, { reps: 5, weightKg: 80 }]);

// 반복 지출
const recurring = load('src/features/ledger/recurringExpense.ts');
const rent = { id: 'r1', title: '월세', amount: 500000, category: 'housing', dayOfMonth: 31, startMonth: '2026-11', isActive: true };
assert.deepEqual(recurring.dueOccurrences(rent, '2026-12-26').map((item) => item.date), ['2026-11-30']);
assert.deepEqual(recurring.dueOccurrences(rent, '2026-12-31').map((item) => item.date), ['2026-11-30', '2026-12-31']);
assert.deepEqual(recurring.dueOccurrences({ ...rent, lastPostedMonth: '2026-11' }, '2026-12-26'), []);
assert.deepEqual(recurring.dueOccurrences({ ...rent, endMonth: '2026-11' }, '2027-02-01').map((item) => item.month), ['2026-11']);
assert.equal(recurring.occurrenceDate('2027-02', 30), '2027-02-28');
assert.equal(recurring.nextOccurrence({ ...rent, lastPostedMonth: '2026-11' }, '2026-12-26'), '2026-12-31');
assert.equal(recurring.occurrenceTargetId('r1', '2026-12'), recurring.occurrenceTargetId('r1', '2026-12'));
assert.notEqual(recurring.occurrenceTargetId('r1', '2026-12'), recurring.occurrenceTargetId('r1', '2027-01'));
assert.match(recurring.occurrenceTargetId('r1', '2026-12'), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
const subs = [
  { id: 'e1', date: '2026-10-05', title: '넷플릭스', amount: 17000, category: 'etc', targetType: 'activity', targetId: 'x' },
  { id: 'e2', date: '2026-11-05', title: '넷플릭스 ', amount: 17000, category: 'culture', targetType: 'activity', targetId: 'y' },
  { id: 'e3', date: '2026-11-06', title: '커피', amount: 4500, category: 'food', targetType: 'activity', targetId: 'z' },
  { id: 'e4', date: '2026-11-07', title: '커피', amount: 4500, category: 'food', targetType: 'activity', targetId: 'w' },
  { id: 'e5', date: '2026-11-08', title: '커피', amount: 4500, category: 'food', targetType: 'activity', targetId: 'v' },
  { id: 'e6', date: '2026-12-08', title: '커피', amount: 4500, category: 'food', targetType: 'activity', targetId: 'u' },
  { id: 'e7', date: '2026-10-12', title: '점심 식사', amount: 26000, category: 'food', targetType: 'activity', targetId: 't' },
  { id: 'e8', date: '2026-12-03', title: '점심 식사', amount: 26000, category: 'food', targetType: 'activity', targetId: 's' },
  { id: 'e9', date: '2026-10-01', title: '모임비', amount: 30000, category: 'etc', targetType: 'event', targetId: 'r' },
  { id: 'e10', date: '2026-11-02', title: '모임비', amount: 30000, category: 'etc', targetType: 'event', targetId: 'q' },
  { id: 'e11', date: '2026-12-01', title: '모임비', amount: 30000, category: 'etc', targetType: 'event', targetId: 'p' },
];
const candidates = recurring.findRecurringCandidates(subs, []);
assert.deepEqual(candidates.map((item) => [item.title, item.category, item.dayOfMonth]), [['모임비', 'etc', 1], ['넷플릭스', 'culture', 5]]);
assert.deepEqual(recurring.findRecurringCandidates(subs, [{ ...rent, title: '넷플릭스' }]).map((item) => item.title), ['모임비']);

// 오늘의 집중 · 반복 할 일 → 습관
const focusLogic = load('src/features/plan/focusLogic.ts');
const planLogic = load('src/features/plan/planLogic.ts');
const t = (id, extra = {}) => ({ id, title: id, status: 'todo', priority: 'normal', scheduledDate: '2026-12-26', deferredCount: 0, ...extra });
const focusTasks = [t('a'), t('b', { priority: 'high' }), t('c', { deferredCount: 3 }), t('d', { scheduledDate: '2026-12-27' }), t('e', { status: 'done' }), t('f', { parentTaskId: 'a' }), t('g', { priority: 'low' })];
assert.deepEqual(focusLogic.suggestFocus(focusTasks, '2026-12-26').map((task) => task.id), ['b', 'c', 'a']);
assert.deepEqual(focusLogic.suggestFocus(focusTasks, '2026-12-26', ['g']).map((task) => task.id), ['g', 'b', 'c']);
assert.deepEqual(focusLogic.resolveFocus(['b', 'zz', 'a'], focusTasks).map((task) => task.id), ['b', 'a']);
const water = (id, extra) => t(id, { title: '물 2L', recurrence: 'weekdays', ...extra });
const series = [water('w1', { status: 'done', scheduledDate: '2026-12-22' }), water('w2', { status: 'done', scheduledDate: '2026-12-23' }), water('w3', {}), t('rent', { title: '월세', recurrence: 'monthly' }), t('report', { title: '주간 보고', recurrence: 'weekly', recurrenceDays: [5], expenseAmount: 1000 })];
assert.deepEqual(planLogic.findHabitLikeTasks(series, []).map((item) => [item.task.id, item.doneCount]), [['w3', 2]]);
assert.equal(planLogic.findHabitLikeTasks(series, [{ id: 'h', name: '물 2L', isArchived: false }]).length, 0);
const conversion = planLogic.planHabitConversion(series[2], series);
assert.deepEqual(conversion.habit, { name: '물 2L', scheduleDays: [1, 2, 3, 4, 5], targetPerWeek: 5 });
assert.deepEqual(conversion.logDates, ['2026-12-22', '2026-12-23']);
assert.deepEqual(conversion.openTaskIds, ['w3']);

console.log('PASS: keyword index, linked people records, empty data, quick capture, recurrence, habits, workout metrics, sleep metrics, record links, expense category, on this day, people names, weekly report, workout last sets, recurring expenses, today focus, habit conversion');
