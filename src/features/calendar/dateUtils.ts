export function getMonthDays(year: number, monthIndex: number) {
  const firstDay = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Array<{ date: string | null; day: number | null; key: string }> = [];
  for (let index = 0; index < firstDay.getDay(); index += 1) cells.push({ date: null, day: null, key: `empty-start-${index}` });
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    cells.push({ date, day, key: date });
  }
  while (cells.length % 7 !== 0) cells.push({ date: null, day: null, key: `empty-end-${cells.length}` });
  return cells;
}

export function formatDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function addDays(dateKey: string, offset: number) {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + offset);
  return formatDateKey(date);
}

/** 그 주의 월요일 */
export function getWeekStart(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return formatDateKey(date);
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 목록용 짧은 날짜: "12월 24일 목". 올해가 아니면 연도를 붙인다. */
export function formatShortDate(dateKey: string, today = formatDateKey(new Date())) {
  const date = new Date(`${dateKey}T00:00:00`);
  const base = `${date.getMonth() + 1}월 ${date.getDate()}일 ${WEEKDAYS[date.getDay()]}`;
  return dateKey.slice(0, 4) === today.slice(0, 4) ? base : `${date.getFullYear()}년 ${base}`;
}

export function formatFullDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", { day: "numeric", month: "long", weekday: "long" }).format(new Date(`${value}T00:00:00`));
}

export function isDateInRange(date: string, startDate: string, endDate?: string) {
  return startDate <= date && date <= (endDate || startDate);
}

function formatMinutesLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(restMinutes).padStart(2, "0")}`;
}

export function getRoundedCurrentTime() {
  const now = new Date();
  now.setMinutes(Math.floor(now.getMinutes() / 15) * 15, 0, 0);
  return formatMinutesLabel(now.getHours() * 60 + now.getMinutes());
}
