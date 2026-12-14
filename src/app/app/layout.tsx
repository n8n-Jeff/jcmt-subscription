import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.organizationId) {
    if (user.isSuperAdmin) redirect("/admin");
    redirect(
      "/login?error=" +
        encodeURIComponent("This account is not in a workspace.")
    );
  }

  return <AppShell user={user}>{children}</AppShell>;
}
