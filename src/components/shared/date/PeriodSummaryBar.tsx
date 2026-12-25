import type { ReactNode } from "react";
import { CalendarRange } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";

type PeriodSummaryBarProps = {
  count: number;
  countUnit: string;
  endDate: string;
  onOpenPeriod: () => void;
  startDate: string;
  actions?: ReactNode;
};

export function PeriodSummaryBar({ actions, count, countUnit, endDate, onOpenPeriod, startDate }: PeriodSummaryBarProps) {
  const periodLabel = startDate || endDate
    ? `${startDate ? shortDate(startDate) : "처음"} – ${endDate ? shortDate(endDate) : "지금"}`
    : "전체 기간";

  return (
    <div className="period-summary-bar">
      <div className="period-summary-bar__summary">
        <span>{periodLabel}</span>
        <strong>{count}{countUnit}</strong>
      </div>
      <div className="period-summary-bar__actions">
        {actions}
        <IconButton label="기간 설정" onClick={onOpenPeriod} size="sm" tone="soft">
          <CalendarRange aria-hidden size={16} />
        </IconButton>
      </div>
    </div>
  );
}

/** "2026-12-01" → "12/1", 올해가 아니면 "25/12/1" */
function shortDate(dateKey: string) {
  const [year, month, day] = dateKey.split("-");
  const label = `${Number(month)}/${Number(day)}`;
  return year === String(new Date().getFullYear()) ? label : `${year.slice(2)}/${label}`;
}
