"use client";

type ScaleInputProps = {
  ariaLabel: string;
  labels?: string[];
  onChange: (value: number | undefined) => void;
  value?: number;
};

const DEFAULT_LABELS = ["1", "2", "3", "4", "5"];

/** 1~5 점 척도. 같은 값을 다시 누르면 해제된다. */
export function ScaleInput({ ariaLabel, labels = DEFAULT_LABELS, onChange, value }: ScaleInputProps) {
  return (
    <div className="os-scale" role="radiogroup" aria-label={ariaLabel}>
      {labels.map((label, index) => {
        const score = index + 1;
        const isActive = value === score;
        return (
          <button
            aria-checked={isActive}
            className={isActive ? "os-scale__item os-scale__item--active" : "os-scale__item"}
            key={score}
            onClick={() => onChange(isActive ? undefined : score)}
            role="radio"
            title={`${score}점`}
            type="button"
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export const MOOD_FACES = ["😣", "🙁", "😐", "🙂", "😄"];
