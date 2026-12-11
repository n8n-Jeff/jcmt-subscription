import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { TopNav } from "@/components/TopNav";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <>
      <TopNav user={user} />
      <main className="shell">{children}</main>
    </>
  );
}
