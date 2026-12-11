import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession, verifyPassword } from "@/lib/auth";

export async function POST(req: Request) {
  const form = await req.formData();
  const email = String(form.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(form.get("password") || "");

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.redirect(
      new URL("/login?error=Invalid%20email%20or%20password", req.url)
    );
  }

  await createSession(user.id);
  const dest = user.isSuperAdmin ? "/admin" : "/app";
  return NextResponse.redirect(new URL(dest, req.url));
}
