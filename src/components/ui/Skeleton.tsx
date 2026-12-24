/** 데이터가 오기 전 자리를 잡아 두는 회색 줄. "불러오는 중..." 문구 대신 쓴다. */
export function SkeletonRows({ count = 3, tall = false }: { count?: number; tall?: boolean }) {
  return (
    <div aria-busy="true" aria-label="불러오는 중" className="os-skeleton-list">
      {Array.from({ length: count }, (_, index) => <span className={tall ? "os-skeleton os-skeleton--tall" : "os-skeleton"} key={index} />)}
    </div>
  );
}
