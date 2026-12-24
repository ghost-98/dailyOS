"use client";

import { useEffect, useRef, useState } from "react";

export type ChartPoint = { label: string; value: number; detail?: string };

type MiniChartProps = {
  ariaLabel: string;
  formatValue?: (value: number) => string;
  height?: number;
  kind?: "bar" | "line";
  points: ChartPoint[];
};

/**
 * 단일 계열 차트(막대/선). 색은 앱 강조색 토큰을 써서 라이트·다크 모두 따라간다.
 * 마우스를 올리면 해당 값이 툴팁으로 뜨고, 스크린 리더용 표가 함께 렌더링된다.
 */
export function MiniChart({ ariaLabel, formatValue = (value) => value.toLocaleString("ko-KR"), height = 140, kind = "bar", points }: MiniChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const figureRef = useRef<HTMLElement>(null);
  // viewBox를 실제 너비로 맞춰야 넓은 카드에서 글자·막대가 함께 커지지 않는다.
  const [width, setWidth] = useState(320);
  useEffect(() => {
    const element = figureRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [points.length]);
  if (points.length === 0) return <p className="os-muted os-chart-empty">아직 데이터가 없어요.</p>;

  const pad = { top: 12, right: 8, bottom: 22, left: 8 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const values = points.map((point) => point.value);
  const max = Math.max(...values, 0);
  const min = kind === "line" ? Math.min(...values) : 0;
  const span = max - min || 1;
  const step = innerW / points.length;
  const y = (value: number) => pad.top + innerH - ((value - min) / span) * innerH * (kind === "line" ? 0.9 : 1) - (kind === "line" ? innerH * 0.05 : 0);
  const x = (index: number) => pad.left + step * index + step / 2;
  const labelEvery = Math.ceil(points.length / 6);
  const activePoint = active === null ? null : points[active];

  return (
    <figure className="os-chart" ref={figureRef}>
      <svg aria-label={ariaLabel} role="img" viewBox={`0 0 ${width} ${height}`} onMouseLeave={() => setActive(null)}>
        <line className="os-chart__baseline" x1={pad.left} x2={width - pad.right} y1={pad.top + innerH} y2={pad.top + innerH} />
        {kind === "bar"
          ? points.map((point, index) => {
              const barW = Math.max(Math.min(step * 0.6, 28), 2);
              const top = y(point.value);
              const h = Math.max(pad.top + innerH - top, point.value > 0 ? 2 : 0);
              return (
                <rect
                  className={active === index ? "os-chart__bar os-chart__bar--active" : "os-chart__bar"}
                  height={h}
                  key={point.label + index}
                  rx={Math.min(4, barW / 2)}
                  width={barW}
                  x={x(index) - barW / 2}
                  y={pad.top + innerH - h}
                />
              );
            })
          : (
            <>
              <polyline className="os-chart__line" fill="none" points={points.map((point, index) => `${x(index)},${y(point.value)}`).join(" ")} />
              {points.map((point, index) => (
                <circle className={active === index ? "os-chart__dot os-chart__dot--active" : "os-chart__dot"} cx={x(index)} cy={y(point.value)} key={point.label + index} r={active === index ? 5 : 3.5} />
              ))}
            </>
          )}
        {activePoint && active !== null ? <line className="os-chart__cursor" x1={x(active)} x2={x(active)} y1={pad.top} y2={pad.top + innerH} /> : null}
        {points.map((point, index) => (index % labelEvery === 0 || index === points.length - 1 ? (
          <text className="os-chart__label" key={`l-${point.label}-${index}`} textAnchor="middle" x={x(index)} y={height - 6}>{point.label}</text>
        ) : null))}
        {points.map((_, index) => (
          <rect fill="transparent" height={innerH + pad.top} key={`h-${index}`} onFocus={() => setActive(index)} onMouseEnter={() => setActive(index)} tabIndex={-1} width={step} x={pad.left + step * index} y={0} />
        ))}
      </svg>
      {activePoint ? (
        <div className="os-chart__tooltip" role="status">
          <strong>{formatValue(activePoint.value)}</strong>
          <span>{activePoint.detail ?? activePoint.label}</span>
        </div>
      ) : null}
      <table className="os-visually-hidden">
        <caption>{ariaLabel}</caption>
        <tbody>{points.map((point, index) => <tr key={index}><th>{point.detail ?? point.label}</th><td>{formatValue(point.value)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
