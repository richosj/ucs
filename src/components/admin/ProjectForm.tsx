"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState } from "react";
import { saveProject } from "@/app/actions";
import { IMAGE_FIELDS, PROJECT_TYPES, type Project } from "@/lib/project";
import ProjectImageField from "./ProjectImageField";

type ProjectFormProps = {
  project?: Project;
  defaultYear: string;
  readOnly: boolean;
  backHref: string;
};

function Required() {
  return <b className="required" aria-hidden="true">*</b>;
}

export default function ProjectForm({ project, defaultYear, readOnly, backHref }: ProjectFormProps) {
  const [state, dispatch, pending] = useActionState(saveProject, { error: "" });

  return (
    <>
      <div className="page-head">
        <h1>프로젝트 {project ? "수정" : "등록"}</h1>
        <Link className="more" href={backHref}><ArrowLeft />목록으로</Link>
      </div>
      <form
        className="panel project-form" action={dispatch}
        onSubmit={event => {
          // 검증 오류가 있어도 입력한 내용과 선택한 파일을 그대로 유지한다.
          event.preventDefault();
          if (readOnly || pending) return;
          const data = new FormData(event.currentTarget);
          startTransition(() => dispatch(data));
        }}
      >
        {project && <input type="hidden" name="id" value={project.id} />}
        <div className="panel-head">
          <h2>프로젝트 정보</h2>
          <span><Required /> 필수 입력</span>
        </div>
        <fieldset disabled={readOnly || pending} className="project-fields">
          <label>
            <span>프로젝트명 <Required /></span>
            <input name="nm" required maxLength={200} defaultValue={project?.nm} placeholder="프로젝트명을 입력하세요" />
          </label>
          <label>
            <span>기관 <Required /></span>
            <input name="cl" required maxLength={200} defaultValue={project?.cl} placeholder="기관명을 입력하세요" />
          </label>
          <div className="year-type">
            <label>
              <span>연도 <Required /></span>
              <input name="y" required maxLength={4} pattern="[0-9]{4}" inputMode="numeric" title="연도 네 자리" defaultValue={defaultYear} />
            </label>
            <label>
              <span>유형 <Required /></span>
              <select name="ty" required defaultValue={project?.ty || PROJECT_TYPES[0]}>
                {PROJECT_TYPES.map(type => <option key={type}>{type}</option>)}
              </select>
            </label>
          </div>
          <label>
            수행 기간
            <input name="dt" maxLength={200} defaultValue={project?.dt} placeholder="예) 2026-01 ~ 2026-06" />
          </label>
          <label className="full">
            부제
            <input name="sn" maxLength={200} defaultValue={project?.sn} />
          </label>
          <label className="full">
            프로젝트 설명
            <textarea name="dc" maxLength={10000} rows={5} defaultValue={project?.dc} />
          </label>
          <label>
            사이트 주소
            <input name="url" inputMode="url" maxLength={2048} defaultValue={project?.url} placeholder="https://" />
          </label>
          <label>
            보기 주소
            <input name="vurl" inputMode="url" maxLength={2048} defaultValue={project?.vurl} placeholder="https://" />
          </label>
        </fieldset>
        <div className="panel-head">
          <h2>프로젝트 이미지</h2>
          <span id="upload-help">JPG, PNG, WebP, GIF · 파일당 최대 5MB</span>
        </div>
        <fieldset disabled={readOnly || pending} className="project-fields">
          {IMAGE_FIELDS.map(field => <ProjectImageField key={field} name={field} value={project?.[field] || ""} />)}
        </fieldset>
        {state.error && !pending && <p role="alert" className="input-error">{state.error}</p>}
        <div className="actions">
          <Link href={backHref} className="krds-btn tertiary">취소</Link>
          <button type="submit" disabled={readOnly || pending} className="krds-btn primary">
            {pending ? "저장 중…" : project ? "저장" : "등록"}
          </button>
        </div>
      </form>
    </>
  );
}
