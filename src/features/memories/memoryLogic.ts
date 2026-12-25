import type { DailyLogRecord, LifeActivityRecord, LifePhotoRecord } from "@/types/domain";

type Sources = { activities: LifeActivityRecord[]; dailyLogs: DailyLogRecord[]; lifePhotos: LifePhotoRecord[] };

export type OnThisDayMemory = {
  date: string;
  yearsAgo: number;
  photos: LifePhotoRecord[];
  items: Array<{ key: string; label: string; text: string }>;
};

/** 같은 월·일의 가장 가까운 지난해 기록을 찾는다(최대 10년 전). 2/29는 2/28로 본다. */
export function findOnThisDay(date: string, sources: Sources): OnThisDayMemory | null {
  const year = Number(date.slice(0, 4));
  const monthDay = date.slice(5);
  for (let yearsAgo = 1; yearsAgo <= 10; yearsAgo += 1) {
    const pastYear = year - yearsAgo;
    const pastDate = `${pastYear}-${monthDay === "02-29" && !isLeapYear(pastYear) ? "02-28" : monthDay}`;
    const photos = sources.lifePhotos.filter((photo) => photo.date === pastDate);
    const activities = sources.activities.filter((activity) => activity.date === pastDate);
    const logs = sources.dailyLogs.filter((log) => log.date === pastDate);
    if (!photos.length && !activities.length && !logs.length) continue;
    const items = [
      ...activities
        .sort((a, b) => (a.startTime ?? "99").localeCompare(b.startTime ?? "99"))
        .slice(0, 3)
        .map((activity) => ({ key: `a-${activity.id}`, label: activity.startTime ?? "하루", text: [activity.title, activity.companions ? `· ${activity.companions}` : "", activity.placeName ? `· ${activity.placeName}` : ""].filter(Boolean).join(" ") })),
      ...logs.slice(0, 1).map((log) => ({ key: `l-${log.id}`, label: "기록", text: log.content.length > 60 ? `${log.content.slice(0, 60)}…` : log.content })),
    ];
    return { date: pastDate, items, photos: photos.slice(0, 4), yearsAgo };
  }
  return null;
}

function isLeapYear(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}
