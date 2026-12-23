import { redirect } from "next/navigation";
import Brand from "@/components/admin/Brand";
import LoginForm from "@/components/admin/LoginForm";
import { getAdmin, getRememberedUsername } from "@/lib/server/auth";

export const metadata = { title: "관리자 로그인" };

export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin/projects");

  return (
    <main className="login">
      <Brand href="/" />
      <section className="panel">
        <h1>관리자 로그인</h1>
        <LoginForm remembered={await getRememberedUsername()} />
      </section>
    </main>
  );
}
