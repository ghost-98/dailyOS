import type { ExpenseCategory } from "@/types/domain";

/**
 * 지출 분류 추정. 제목·음식·장소와 활동 카테고리를 보고 가장 그럴듯한 분류를 고른다.
 * 확신이 없으면 "etc"를 돌려준다 — 틀린 분류보다 미분류가 낫다.
 */
// 순서가 중요하다: 구체적인 단서 → 음식 → "구매" 같은 넓은 말 순으로 본다.
const TRANSFER = /(입금|이체|송금|적금|저축|환전)/;
const SPECIFIC: Array<[ExpenseCategory, RegExp]> = [
  ["transport", /(택시|버스|지하철|전철|기차|KTX|SRT|ktx|srt|고속버스|시외버스|주유|기름값|충전|톨비|통행료|주차|교통|카카오T|쏘카|따릉이|킥보드|항공|비행기|티머니|(으)?로 이동)/],
  ["housing", /(월세|관리비|전기세|가스비|수도세|전기요금|가스요금|수도요금|인터넷 요금|통신비|휴대폰 요금|핸드폰 요금|보증금|이사|집세)/],
  ["culture", /(영화|연극|CGV|메가박스|롯데시네마|공연|콘서트|뮤지컬|전시|미술관|박물관|티켓|넷플릭스|유튜브 프리미엄|스포티파이|멜론|왓챠|디즈니|게임|노래방|볼링|PC방|피시방|여행|숙소|호텔|에어비앤비|펜션|입장료)/],
  ["health", /(병원|약국|의원|치과|한의원|안과|피부과|정형외과|내과|진료|처방|약값|영양제|헬스장|PT|필라테스|요가|테니스|수영|클라이밍|웨이트|건강검진|검진)/],
  ["education", /(학원|강의|인강|수강|교재|책값|도서|서점|교보|알라딘|예스24|시험 접수|응시료|자격증|토익|오픽|과외|클래스|세미나|인쇄|복사|프린트)/],
  ["shopping", /(쇼핑|옷|신발|가방|니트|셔츠|바지|코트|패딩|블레이저|정장|무신사|쿠팡|올리브영|다이소|화장품|샴푸|생필품|선물|문구|가전|노트북|키보드|이어폰)/],
];
const FOOD = /(점심|저녁|아침|식사|밥|야식|간식|후식|카페|커피|스타벅스|라떼|아메리카노|디저트|케이크|빵|베이커리|술|맥주|소주|와인|회식|배달|치킨|피자|햄버거|버거|국밥|김치찌개|찌개|라면|분식|떡볶이|초밥|스시|고기|삼겹살|곱창|파스타|샐러드|편의점|도시락|식당|브런치|먹을|먹거리|장보기|마트)/;
const GENERIC_SHOPPING = /(구매|구입|샀|주문)/;

/** 활동 카테고리 → 지출 분류 (활동 쪽 분류가 있으면 가장 먼저 믿는다) */
const ACTIVITY_CATEGORY_HINTS: Record<string, ExpenseCategory> = {
  식사: "food",
  이동: "transport",
  공부: "education",
  독서: "education",
  영화: "culture",
  운동: "health",
};

export function guessExpenseCategory(input: { title: string; food?: string; placeName?: string; activityCategory?: string }): ExpenseCategory {
  const text = [input.title, input.food, input.placeName].filter(Boolean).join(" ");
  if (TRANSFER.test(input.title)) return "etc";
  // 케이크 "구매"처럼 음식 단어가 있어도 분명한 쇼핑·교통 단서가 먼저다.
  for (const [category, pattern] of SPECIFIC) if (pattern.test(text)) return category;
  if (input.food || FOOD.test(text)) return "food";
  const hinted = input.activityCategory ? ACTIVITY_CATEGORY_HINTS[input.activityCategory] : undefined;
  if (hinted) return hinted;
  if (GENERIC_SHOPPING.test(text)) return "shopping";
  return "etc";
}
