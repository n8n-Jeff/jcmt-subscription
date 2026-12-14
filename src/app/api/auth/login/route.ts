import { prisma } from "@/lib/prisma";
import { createSession, verifyPassword } from "@/lib/auth";
import { redirectTo } from "@/lib/request-url";

export async function POST(req: Request) {
  const form = await req.formData();
  const email = String(form.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(form.get("password") || "");

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return redirectTo("/login?error=Invalid%20email%20or%20password", req);
    }

    await createSession(user.id);
    const dest = user.isSuperAdmin ? "/admin" : "/app";
    return redirectTo(dest, req);
  } catch {
    return redirectTo(
      "/login?error=" +
        encodeURIComponent("Cannot reach the database. Try again in a moment."),
      req
    );
  }
}
