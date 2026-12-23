"use client";

import { RotateCcw, Search } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { PROJECT_TYPES } from "@/lib/project";
import type { readQuery } from "./search";

type Filters = ReturnType<typeof readQuery>;

export function ProjectFilters({ query, years }: { query: Filters; years: string[] }) {
  return (
    <Form className="panel search-row" role="search" id="search" action="/admin/projects" replace>
      <select name="year" aria-label="연도" defaultValue={query.year} onChange={e => e.target.form?.requestSubmit()}>
        <option value="">전체 연도</option>
        {years.map(year => <option key={year} value={year}>{year}년</option>)}
      </select>
      <select name="type" aria-label="유형" defaultValue={query.type} onChange={e => e.target.form?.requestSubmit()}>
        <option value="">전체 유형</option>
        {PROJECT_TYPES.map(type => <option key={type}>{type}</option>)}
      </select>
      <input type="search" name="q" aria-label="검색어" placeholder="프로젝트명, 기관 또는 설명" maxLength={200} defaultValue={query.q} />
      <button className="krds-btn primary" type="submit"><Search />검색</button>
      <Link className="krds-btn tertiary" href="/admin/projects" onClick={e => {
        e.currentTarget.closest("form")?.reset();
      }} replace><RotateCcw />초기화</Link>
    </Form>
  );
}

export function PageSize({ value }: { value: number }) {
  return (
    <select
      name="size" form="search" className="small" aria-label="페이지당 표시 수"
      defaultValue={value} onChange={e => e.target.form?.requestSubmit()}
    >
      {[10, 20, 50].map(n => <option key={n} value={n}>{n}개씩</option>)}
    </select>
  );
}
