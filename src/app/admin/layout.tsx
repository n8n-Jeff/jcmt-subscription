import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { TopNav } from "@/components/TopNav";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.isSuperAdmin) redirect("/app");

  return (
    <>
      <TopNav user={user} />
      <main className="shell">{children}</main>
    </>
  );
}
