"use client";

import { ChevronDown, Merge, Pencil, Plus, Search, Trash2, UserPlus, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionButton } from "@/components/ui/ActionButton";
import { FormField } from "@/components/ui/FormField";
import { IconButton } from "@/components/ui/IconButton";
import { SectionCard } from "@/components/ui/SectionCard";
import { confirmAction } from "@/lib/actionGuards";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { createPersonInDb, deletePersonFromDb, fetchPeopleFromDb, mergePersonNamesInDb, updatePersonInDb } from "@/features/data/people/api";
import { countRecordNames, findSimilarNamePairs, findUnlistedNames, pairKey } from "@/features/people/peopleLogic";
import { formatWon } from "@/features/records/format/recordFormatters";
import { buildRecordPeopleSummaries } from "@/features/records/people/recordPeople";
import { useRecordsDataState } from "@/features/records/state/useRecordsDataState";
import type { PersonRecord } from "@/types/domain";
import { createDayRecordHref } from "@/features/records/navigation/recordDeepLink";
import { clearRecordDataSnapshotCache } from "@/features/records/state/recordsDataLoader";
import { formatShortDate } from "@/features/calendar/dateUtils";

export function PeopleView() {
  const router = useRouter();
  const { data, reload } = useRecordsDataState();
  const [people, setPeople] = useState<PersonRecord[]>([]);
  const [query, setQuery] = useState("");
  const [isCreateMode, setIsCreateMode] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createMemo, setCreateMemo] = useState("");
  const [expandedPersonId, setExpandedPersonId] = useState<string | null>(null);
  const [isSavingCreate, setIsSavingCreate] = useState(false);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editMemo, setEditMemo] = useState("");
  const [isSavingPerson, setIsSavingPerson] = useState(false);
  const [personMessage, setPersonMessage] = useState("");
  const [isTidyOpen, setIsTidyOpen] = useState(false);
  const [mergeTargetName, setMergeTargetName] = useState("");
  const [dismissedPairs, setDismissedPairs] = useState<Set<string>>(() => new Set());
  const [isMerging, setIsMerging] = useState(false);

  useEffect(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(DISMISSED_PAIRS_KEY) ?? "[]");
      if (Array.isArray(stored)) setDismissedPairs(new Set(stored.filter((item): item is string => typeof item === "string")));
    } catch {
      // 저장된 값이 깨졌으면 무시한다.
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    fetchPeopleFromDb()
      .then((records) => {
        if (!isMounted) return;
        setPeople(records ?? []);
      })
      .catch((error) => console.error("Failed to load people list", error));

    return () => {
      isMounted = false;
    };
  }, []);

  const filteredPeople = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) return people;

    return people.filter((person) => {
      return (
        person.name.toLowerCase().includes(normalizedQuery) ||
        (person.memo ?? "").toLowerCase().includes(normalizedQuery) ||
        false
      );
    });
  }, [people, query]);

  const peopleSummaryByName = useMemo(() => {
    const summaries = buildRecordPeopleSummaries(data.events, data.tasks, data.activities, data.expenses, data.dailyLogs, data.lifePhotos);
    return new Map(summaries.map((summary) => [summary.name, summary]));
  }, [data.activities, data.dailyLogs, data.events, data.expenses, data.lifePhotos, data.tasks]);

  // 사람 목록과 기록 속 이름 비교: 중복일 수 있는 짝, 목록에 없는 이름
  const recordNameCounts = useMemo(
    () => countRecordNames([...data.events.map((item) => item.companions), ...data.tasks.map((item) => item.companions), ...data.activities.map((item) => item.companions)]),
    [data.activities, data.events, data.tasks],
  );
  const listedNames = useMemo(() => new Set(people.map((person) => person.name)), [people]);
  const similarPairs = useMemo(
    () => findSimilarNamePairs([...listedNames, ...recordNameCounts.keys()], recordNameCounts, listedNames, dismissedPairs),
    [dismissedPairs, listedNames, recordNameCounts],
  );
  const unlistedNames = useMemo(() => findUnlistedNames(recordNameCounts, listedNames), [listedNames, recordNameCounts]);

  const countRecordsWith = (name: string) => recordNameCounts.get(name) ?? 0;

  const mergeNames = async (fromName: string, intoName: string) => {
    if (isMerging || fromName === intoName) return false;
    const fromPerson = people.find((person) => person.name === fromName);
    const intoPerson = people.find((person) => person.name === intoName);
    const recordCount = countRecordsWith(fromName);
    const lines = [
      `"${fromName}"을(를) "${intoName}"(으)로 합칠까요?`,
      recordCount > 0 ? `· 기록 ${recordCount}건의 이름이 "${intoName}"(으)로 바뀌어요.` : "· 바뀌는 기록은 없어요.",
      fromPerson && intoPerson ? `· 메모는 "${intoName}"에 합치고, "${fromName}" 항목은 목록에서 빠져요.` : null,
      "· 기록 자체는 지워지지 않지만, 합친 뒤 자동으로 되돌릴 수는 없어요.",
    ].filter(Boolean).join("\n");
    if (!confirmAction(lines)) return false;

    setIsMerging(true);
    try {
      const result = await mergePersonNamesInDb({ fromName, fromPerson, intoName, intoPerson });
      if (!result) return false;
      if (result.people) setPeople(result.people);
      clearRecordDataSnapshotCache();
      await reload();
      showToast(`"${intoName}"(으)로 합쳤어요${result.changedRecords ? ` · 기록 ${result.changedRecords}건` : ""}`);
      return true;
    } catch (error) {
      showErrorToast(error);
      return false;
    } finally {
      setIsMerging(false);
    }
  };

  const dismissPair = (fromName: string, intoName: string) => {
    setDismissedPairs((current) => {
      const next = new Set(current).add(pairKey(fromName, intoName));
      window.localStorage.setItem(DISMISSED_PAIRS_KEY, JSON.stringify([...next]));
      return next;
    });
  };

  const addUnlistedNames = async (names: string[]) => {
    if (isMerging || names.length === 0) return;
    setIsMerging(true);
    try {
      const created = (await Promise.all(names.map((name) => createPersonInDb({ name })))).filter(Boolean) as PersonRecord[];
      setPeople((current) => [...current.filter((person) => !created.some((item) => item.id === person.id)), ...created].sort((left, right) => left.name.localeCompare(right.name)));
      showToast(`${created.length}명을 목록에 추가했어요`);
    } catch (error) {
      showErrorToast(error);
    } finally {
      setIsMerging(false);
    }
  };

  const closeCreateMode = () => {
    setIsCreateMode(false);
    setCreateName("");
    setCreateMemo("");
  };

  const handleCreatePerson = async () => {
    const trimmedName = createName.trim();
    if (!trimmedName || isSavingCreate) return;

    setIsSavingCreate(true);
    try {
      const created = await createPersonInDb({
        memo: createMemo.trim() || undefined,
        name: trimmedName,
      });

      if (!created) return;

      setPeople((current) => [...current.filter((person) => person.id !== created.id), created].sort((left, right) => left.name.localeCompare(right.name)));
      closeCreateMode();
    } finally {
      setIsSavingCreate(false);
    }
  };

  const togglePerson = (personId: string) => {
    setExpandedPersonId((current) => (current === personId ? null : personId));
  };

  const startEditingPerson = (person: PersonRecord) => {
    setEditingPersonId(person.id);
    setEditName(person.name);
    setEditMemo(person.memo ?? "");
    setMergeTargetName("");
    setPersonMessage("");
  };

  const stopEditingPerson = () => {
    setEditingPersonId(null);
    setEditName("");
    setEditMemo("");
  };

  const savePerson = async (person: PersonRecord) => {
    const nextName = editName.trim();
    if (!nextName || isSavingPerson) return;
    // 이미 있는 이름으로 바꾸려 하면(같은 이름은 하나만 둘 수 있음) 합치기로 안내한다.
    const existing = people.find((item) => item.id !== person.id && item.name === nextName);
    if (existing) {
      if (await mergeNames(person.name, existing.name)) stopEditingPerson();
      return;
    }
    setIsSavingPerson(true);
    setPersonMessage("");
    try {
      const saved = await updatePersonInDb({ ...person, memo: editMemo.trim() || undefined, name: nextName }, person.name);
      if (!saved) return;
      setPeople((current) => current.map((item) => item.id === saved.id ? saved : item).sort((left, right) => left.name.localeCompare(right.name)));
      clearRecordDataSnapshotCache();
      await reload();
      stopEditingPerson();
    } catch (error) {
      console.error("Failed to update person", error);
      setPersonMessage("사람 정보를 수정하지 못했습니다.");
    } finally {
      setIsSavingPerson(false);
    }
  };

  const deletePerson = async (person: PersonRecord) => {
    if (isSavingPerson || !confirmAction(`"${person.name}"을 사람 목록에서 삭제할까요? 과거 활동의 이름 기록은 유지됩니다.`)) return;
    setIsSavingPerson(true);
    setPersonMessage("");
    try {
      const deleted = await deletePersonFromDb(person.id);
      if (!deleted) return;
      setPeople((current) => current.filter((item) => item.id !== person.id));
      if (expandedPersonId === person.id) setExpandedPersonId(null);
      if (editingPersonId === person.id) stopEditingPerson();
    } catch (error) {
      console.error("Failed to delete person", error);
      setPersonMessage("사람을 삭제하지 못했습니다.");
    } finally {
      setIsSavingPerson(false);
    }
  };

  return (
    <div className="life-tab-panel">
      <SectionCard className="life-people-list ui-workspace-panel ui-workspace-panel--tall">
        <h2 className="os-visually-hidden">사람</h2>
        <div className="period-summary-bar">
          <div className="period-summary-bar__summary">
            <span>함께한 사람</span>
            <strong>{people.length}명</strong>
          </div>
          <div className="period-summary-bar__actions">
            <IconButton
              label={isCreateMode ? "사람 추가 닫기" : "사람 추가"}
              onClick={() => (isCreateMode ? closeCreateMode() : setIsCreateMode(true))}
              size="sm"
              tone="soft"
            >
              {isCreateMode ? <X aria-hidden size={16} /> : <Plus aria-hidden size={16} />}
            </IconButton>
          </div>
        </div>

        {similarPairs.length > 0 || unlistedNames.length > 0 ? (
          <section className="os-card os-card--quiet people-tidy" aria-label="이름 정리">
            <button aria-expanded={isTidyOpen} className="people-tidy__summary" onClick={() => setIsTidyOpen((current) => !current)} type="button">
              <Users aria-hidden size={16} />
              <span>
                <strong>정리할 이름이 있어요</strong>
                <small>{[similarPairs.length ? `중복일 수 있는 이름 ${similarPairs.length}쌍` : null, unlistedNames.length ? `목록에 없는 이름 ${unlistedNames.length}명` : null].filter(Boolean).join(" · ")}</small>
              </span>
              <ChevronDown aria-hidden className={isTidyOpen ? "people-tidy__chevron people-tidy__chevron--open" : "people-tidy__chevron"} size={15} />
            </button>
            {isTidyOpen ? (
              <div className="people-tidy__body">
                {similarPairs.length > 0 ? (
                  <div className="people-tidy__group">
                    <h3>같은 사람일 수 있어요</h3>
                    <ul className="people-tidy__pairs">
                      {similarPairs.map((pair) => (
                        <li key={pairKey(pair.from, pair.into)}>
                          <span className="people-tidy__pair">
                            <b>{pair.from}</b><small>{pair.fromCount}건</small>
                            <span aria-hidden>→</span>
                            <b>{pair.into}</b><small>{pair.intoCount}건</small>
                          </span>
                          <span className="people-tidy__actions">
                            <button className="os-btn os-btn--ghost" disabled={isMerging} onClick={() => dismissPair(pair.from, pair.into)} type="button">다른 사람</button>
                            <button className="os-btn" disabled={isMerging} onClick={() => void mergeNames(pair.from, pair.into)} type="button"><Merge aria-hidden size={14} /> 합치기</button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {unlistedNames.length > 0 ? (
                  <div className="people-tidy__group">
                    <h3>기록에만 있는 이름</h3>
                    <div className="os-chip-row">
                      {unlistedNames.slice(0, 30).map(({ count, name }) => (
                        <button className="os-chip" disabled={isMerging} key={name} onClick={() => void addUnlistedNames([name])} title={`${name} 목록에 추가`} type="button">
                          <Plus aria-hidden size={12} /> {name} <small className="os-muted">{count}</small>
                        </button>
                      ))}
                    </div>
                    {unlistedNames.length > 1 ? (
                      <button className="os-text-btn" disabled={isMerging} onClick={() => void addUnlistedNames(unlistedNames.map((item) => item.name))} type="button">
                        <UserPlus aria-hidden size={14} /> {unlistedNames.length}명 모두 목록에 추가
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {isCreateMode ? (
          <div className="life-people-inline-create">
            <div className="life-people-form">
              <FormField label="이름">
                <input
                  placeholder="사람 이름"
                  value={createName}
                  onChange={(event) => setCreateName(event.target.value)}
                />
              </FormField>
              <FormField label="메모">
                <textarea
                  placeholder="관계, 특징, 기억할 메모"
                  rows={4}
                  value={createMemo}
                  onChange={(event) => setCreateMemo(event.target.value)}
                />
              </FormField>
              <div className="life-people-form__actions">
                <ActionButton disabled={isSavingCreate || !createName.trim()} onClick={() => void handleCreatePerson()}>
                  {isSavingCreate ? "추가 중..." : "사람 추가"}
                </ActionButton>
              </div>
            </div>
          </div>
        ) : null}

        <div className="life-people-toolbar">
          <label className="life-people-search ui-input-shell">
            <Search aria-hidden size={16} />
            <input
              placeholder="이름 또는 메모 검색"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>

        {filteredPeople.length > 0 ? (
          <div className="life-person-buttons life-person-buttons--scroll">
            {filteredPeople.map((person) => {
              const isExpanded = expandedPersonId === person.id;
              const summary = peopleSummaryByName.get(person.name);
              const recentItem = summary?.items[0];
              const topPlaces = summary?.places.slice(0, 3) ?? [];
              const isEditing = editingPersonId === person.id;

              return (
              <article className={`life-person-card ${isExpanded ? "life-person-card--expanded" : ""}`} key={person.id}>
                <button
                  aria-expanded={isExpanded}
                  className="life-person-card__summary"
                  onClick={() => togglePerson(person.id)}
                  type="button"
                >
                  <span aria-hidden className="life-person-card__avatar">{getPersonInitial(person.name)}</span>
                  <span className="life-person-card__main">
                    <strong>{person.name}</strong>
                    <span>{person.memo?.trim() || "메모 없음"}</span>
                  </span>
                  <ChevronDown aria-hidden className="life-person-card__chevron" size={15} />
                </button>
                <div aria-hidden={!isExpanded} className="life-person-card__details">
                  <div className="life-person-card__details-inner">
                    {isEditing ? (
                      <div className="life-person-card__edit-form">
                        <FormField label="이름"><input value={editName} onChange={(event) => setEditName(event.target.value)} /></FormField>
                        <FormField label="메모"><textarea rows={3} value={editMemo} onChange={(event) => setEditMemo(event.target.value)} /></FormField>
                        {people.length > 1 ? (
                          <FormField label="다른 사람과 합치기">
                            <div className="people-merge-row">
                              <select aria-label={`${person.name}을(를) 합칠 사람`} value={mergeTargetName} onChange={(event) => setMergeTargetName(event.target.value)}>
                                <option value="">합칠 사람 고르기</option>
                                {people.filter((item) => item.id !== person.id).map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
                              </select>
                              <button className="os-btn" disabled={!mergeTargetName || isMerging} onClick={() => void mergeNames(person.name, mergeTargetName).then((done) => { if (done) stopEditingPerson(); })} type="button"><Merge aria-hidden size={14} /> 합치기</button>
                            </div>
                            <small className="os-muted">“{person.name}”의 기록이 고른 사람 이름으로 바뀌고, 이 항목은 목록에서 빠져요.</small>
                          </FormField>
                        ) : null}
                        <div className="life-person-card__edit-actions">
                          <ActionButton disabled={isSavingPerson || !editName.trim()} onClick={() => void savePerson(person)}>{isSavingPerson ? "저장 중" : "저장"}</ActionButton>
                          <ActionButton disabled={isSavingPerson} onClick={stopEditingPerson} variant="secondary">취소</ActionButton>
                        </div>
                      </div>
                    ) : (
                      <>
                    <div className="life-person-card__metric-grid">
                      <span><b>{summary?.items.length ?? 0}</b><small>함께한 수</small></span>
                      <span><b>{summary?.photos.length ?? 0}</b><small>사진</small></span>
                      <span><b>{summary?.logs.length ?? 0}</b><small>기록</small></span>
                    </div>
                    <div className="life-person-card__detail-copy">
                      <b>최근</b>
                      {recentItem?.focusId ? (
                        <button className="life-person-card__record-link" onClick={() => router.push(createDayRecordHref(recentItem.date, recentItem.focusId!))} type="button">
                          {formatShortDate(recentItem.date)} · {recentItem.title}
                        </button>
                      ) : <p>아직 연결된 활동이 없습니다.</p>}
                    </div>
                    <div className="life-person-card__detail-copy">
                      <b>자주 나온 장소</b>
                      <p>{topPlaces.length > 0 ? topPlaces.join(" · ") : "장소 기록이 아직 없습니다."}</p>
                    </div>
                    <div className="life-person-card__detail-copy">
                      <b>메모</b>
                      <p>{person.memo?.trim() || "아직 저장된 메모가 없습니다."}</p>
                    </div>
                    {summary && summary.expenseTotal > 0 ? <p className="life-person-card__expense">연결 지출 {formatWon(summary.expenseTotal)}</p> : null}
                    <div className="life-person-card__manage-actions">
                      <button onClick={() => startEditingPerson(person)} type="button"><Pencil aria-hidden size={14} /> 수정</button>
                      <button className="life-person-card__delete" onClick={() => void deletePerson(person)} type="button"><Trash2 aria-hidden size={14} /> 삭제</button>
                    </div>
                      </>
                    )}
                    {personMessage && (isEditing || isExpanded) ? <p className="life-person-card__message">{personMessage}</p> : null}
                  </div>
                </div>
              </article>
            );
            })}
          </div>
        ) : (
          <div className="life-map-empty life-map-empty--compact">
            <Search aria-hidden size={28} />
            <strong>검색 결과가 없어요</strong>
            <p>다른 검색어로 다시 찾아보거나 새 사람을 추가해 주세요.</p>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

const DISMISSED_PAIRS_KEY = "dailyos.people.dismissedPairs";

function getPersonInitial(name: string) {
  return name.trim().slice(0, 1).toUpperCase() || "?";
}
