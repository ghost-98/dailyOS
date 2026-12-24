"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

const STORAGE_KEY = "dailyos:getting-started-dismissed";

const STEPS = [
  { icon: "✍️", title: "한 줄로 적기", body: "위 입력창에 ‘점심 민지랑 김치찌개 12000원’, ‘러닝 40분 5km’처럼 그냥 적어요." },
  { icon: "🔗", title: "알아서 연결", body: "시간·장소·사람·돈을 읽어 타임라인, 가계부, 사람, 운동, 습관에 나눠 담아요." },
  { icon: "📈", title: "돌아보기", body: "쌓인 기록은 인사이트에서 패턴과 주간 회고로 돌아와요." },
];

/** 처음 쓰는 사람에게 핵심 흐름을 한 번 보여 주는 카드. 닫으면 다시 나오지 않는다. */
export function GettingStartedCard() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    try { setIsVisible(localStorage.getItem(STORAGE_KEY) !== "1"); } catch { setIsVisible(false); }
  }, []);

  if (!isVisible) return null;

  const dismiss = () => {
    setIsVisible(false);
    try { localStorage.setItem(STORAGE_KEY, "1"); } catch { /* 저장소가 막혀도 이번 화면에서는 닫는다. */ }
  };

  return (
    <section className="os-card getting-started" aria-label="dailyOS 사용법">
      <div className="os-card__head">
        <strong>dailyOS는 이렇게 써요</strong>
        <button aria-label="사용법 닫기" className="os-icon-btn" onClick={dismiss} type="button"><X aria-hidden size={16} /></button>
      </div>
      <ol className="getting-started__steps">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <span className="getting-started__icon" aria-hidden>{step.icon}</span>
            <div><strong>{index + 1}. {step.title}</strong><p>{step.body}</p></div>
          </li>
        ))}
      </ol>
      <button className="os-btn os-btn--primary" onClick={dismiss} type="button">알겠어요, 시작할게요</button>
    </section>
  );
}
