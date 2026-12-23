import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/server/auth";

export default async function AdminPage() {
  redirect((await getAdmin()) ? "/admin/projects" : "/admin/login");
}
