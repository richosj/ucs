import type { ReactNode } from "react";
import AdminShell from "@/components/admin/AdminShell";
import { requireAdmin } from "@/lib/server/auth";
import { isReadOnly } from "@/lib/server/projects";

export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const username = await requireAdmin();
  return (
    <AdminShell username={username}>
      {isReadOnly() && (
        <p className="notice" role="status">
          읽기 전용으로 연결되어 프로젝트 등록과 수정 내용을 저장할 수 없습니다.
        </p>
      )}
      {children}
    </AdminShell>
  );
}
