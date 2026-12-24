/** 카드 안에 나란히 놓는 숫자 하나. 값·단위·이전 기간 대비 변화를 보여준다. */
export function Metric({ delta, label, tone, unit, value }: { delta?: string; label: string; tone?: "up" | "down"; unit?: string; value: string }) {
  return (
    <div className="os-metric">
      <span>{label}</span>
      <strong>{value}{unit ? <small>{unit}</small> : null}</strong>
      {delta ? <em className={tone ? `os-metric__delta os-metric__delta--${tone}` : "os-metric__delta"}>{delta}</em> : null}
    </div>
  );
}
