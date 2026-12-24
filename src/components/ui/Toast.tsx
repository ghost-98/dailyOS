"use client";

import { useEffect, useState } from "react";

type ToastTone = "success" | "error" | "info";

type ToastInput = {
  actionLabel?: string;
  durationMs?: number;
  message: string;
  onAction?: () => void | Promise<void>;
  tone?: ToastTone;
};

type ToastItem = ToastInput & { id: number };

const TOAST_EVENT = "dailyos:toast";
let toastSeq = 0;

/** 어디서든 호출할 수 있는 전역 토스트. 저장 확인창 대신 결과를 알리고 되돌리기를 제공한다. */
export function showToast(input: ToastInput | string) {
  if (typeof window === "undefined") return;
  const detail: ToastItem = { ...(typeof input === "string" ? { message: input } : input), id: ++toastSeq };
  window.dispatchEvent(new CustomEvent<ToastItem>(TOAST_EVENT, { detail }));
}

export function showErrorToast(error: unknown, fallback = "저장하지 못했어요. 잠시 후 다시 시도해 주세요.") {
  const message = error instanceof Error && error.message ? `${fallback} (${error.message})` : fallback;
  showToast({ message, tone: "error", durationMs: 6000 });
}

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const handle = (event: Event) => {
      const item = (event as CustomEvent<ToastItem>).detail;
      setItems((current) => [...current.slice(-2), item]);
      window.setTimeout(() => setItems((current) => current.filter((entry) => entry.id !== item.id)), item.durationMs ?? 4200);
    };
    window.addEventListener(TOAST_EVENT, handle);
    return () => window.removeEventListener(TOAST_EVENT, handle);
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="ui-toast-stack" role="status" aria-live="polite">
      {items.map((item) => (
        <div className={`ui-toast ui-toast--${item.tone ?? "success"}`} key={item.id}>
          <span>{item.message}</span>
          {item.actionLabel && item.onAction ? (
            <button
              type="button"
              onClick={() => {
                setItems((current) => current.filter((entry) => entry.id !== item.id));
                void item.onAction?.();
              }}
            >
              {item.actionLabel}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
