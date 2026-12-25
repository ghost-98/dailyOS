"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { showErrorToast } from "@/components/ui/Toast";
import { confirmAction } from "@/lib/actionGuards";
import { projectTable } from "@/features/data/planning/api";
import { compareTasks } from "@/features/plan/planLogic";
import type { ProjectRecord, TaskItem } from "@/types/domain";
import { TaskQuickAdd } from "@/features/plan/components/TaskQuickAdd";
import { TaskList, type TaskRowProps } from "@/features/plan/components/TaskRow";

export function ProjectBoard({ projects, rootTasks, setProjects, taskRowProps }: { projects: ProjectRecord[]; rootTasks: TaskItem[]; setProjects: (updater: (current: ProjectRecord[]) => ProjectRecord[]) => void; taskRowProps: TaskRowProps }) {
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const create = async () => {
    if (!name.trim()) return;
    try {
      const saved = await projectTable.create({ id: "new", name, area: area || undefined, status: "active", sortOrder: projects.length });
      if (saved) setProjects((current) => [...current, saved]);
      setName("");
      setArea("");
      setIsFormOpen(false);
    } catch (error) {
      showErrorToast(error, "프로젝트를 만들지 못했어요. DB 갱신(supabase/patch.sql)이 적용됐는지 확인해 주세요.");
    }
  };

  const update = async (project: ProjectRecord) => {
    try {
      const saved = await projectTable.update(project);
      if (saved) setProjects((current) => current.map((item) => (item.id === saved.id ? saved : item)));
    } catch (error) {
      showErrorToast(error);
    }
  };

  const areas = [...new Set(projects.map((project) => project.area).filter((value): value is string => Boolean(value)))];

  const showForm = isFormOpen || projects.length === 0;

  return (
    <div className="os-stack">
      {showForm ? <section className="os-card">
        <div className="os-form-grid">
          <label className="os-field"><span>새 프로젝트</span><input onChange={(event) => setName(event.target.value)} placeholder="예: 이직 준비, 마라톤 완주" value={name} /></label>
          <label className="os-field"><span>영역</span><input list="project-areas" onChange={(event) => setArea(event.target.value)} placeholder="커리어, 건강, 관계..." value={area} /></label>
        </div>
        <datalist id="project-areas">{areas.map((item) => <option key={item} value={item} />)}</datalist>
        <button className="os-btn os-btn--primary" disabled={!name.trim()} onClick={() => void create()} type="button"><Plus aria-hidden size={14} /> 프로젝트 만들기</button>
      </section> : <button className="os-add-row" onClick={() => setIsFormOpen(true)} type="button"><Plus aria-hidden size={14} /> 새 프로젝트</button>}
      {projects.map((project) => {
        const tasks = rootTasks.filter((task) => task.projectId === project.id);
        const done = tasks.filter((task) => task.status === "done").length;
        const ratio = tasks.length ? done / tasks.length : 0;
        const isOpenProject = openId === project.id;
        return (
          <section className={project.status === "active" ? "os-card" : "os-card os-card--muted"} key={project.id}>
            <button className="os-card__head os-card__head--button" onClick={() => setOpenId(isOpenProject ? null : project.id)} type="button">
              <span><strong>{project.name}</strong>{project.area ? <small className="os-muted"> · {project.area}</small> : null}</span>
              <span className="os-muted">{done}/{tasks.length}</span>
            </button>
            <div className="os-progress" aria-label={`진행률 ${Math.round(ratio * 100)}%`}><span style={{ width: `${ratio * 100}%` }} /></div>
            {isOpenProject ? (
              <>
                <div className="os-form-grid">
                  <label className="os-field"><span>상태</span>
                    <select onChange={(event) => void update({ ...project, status: event.target.value as ProjectRecord["status"] })} value={project.status}>
                      <option value="active">진행 중</option><option value="paused">보류</option><option value="done">완료</option><option value="archived">보관</option>
                    </select>
                  </label>
                  <label className="os-field"><span>목표일</span><input onChange={(event) => void update({ ...project, targetDate: event.target.value || undefined })} type="date" value={project.targetDate ?? ""} /></label>
                </div>
                <TaskQuickAdd mutations={taskRowProps.mutations} projectId={project.id} today={taskRowProps.today} />
                <TaskList tasks={[...tasks].sort(compareTasks)} {...taskRowProps} />
                <button className="os-btn os-btn--ghost os-btn--danger" onClick={() => { if (confirmAction(`"${project.name}" 프로젝트를 삭제할까요? 할 일은 남고 프로젝트 연결만 풀립니다.`)) void projectTable.remove(project.id).then(() => setProjects((current) => current.filter((item) => item.id !== project.id))); }} type="button">프로젝트 삭제</button>
              </>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
