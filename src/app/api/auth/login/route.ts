import { prisma } from "@/lib/prisma";
import { createSession, verifyPassword } from "@/lib/auth";
import { isSameOriginPost, redirectTo } from "@/lib/request-url";
import { allowAttempt } from "@/lib/rate-limit";

/** Timing stand-in so a missing account still runs a password compare. Not a credential. */
const DUMMY_PASSWORD_HASH =
  "$2b$10$A6DNOwGlEKzjKQryBytGr.fOJWj/3/9Ak7XiCBtYWwMrV6EtKyzJ6";

export async function POST(req: Request) {
  if (!isSameOriginPost(req)) {
    return redirectTo(
      "/login?error=" +
        encodeURIComponent("Sign-in was rejected. Refresh the page and try again."),
      req
    );
  }

  const form = await req.formData();
  const email = String(form.get("email") || "")
    .trim()
    .toLowerCase()
    .slice(0, 200);
  const password = String(form.get("password") || "");

  if (!allowAttempt(`login:${email}`, 20, 15 * 60 * 1000)) {
    return redirectTo(
      "/login?error=" +
        encodeURIComponent(
          "Too many sign-in attempts. Wait a few minutes and try again."
        ),
      req
    );
  }

  try {
    const user = email
      ? await prisma.user.findUnique({ where: { email } })
      : null;
    const passwordOk =
      password.length > 0 &&
      password.length <= 1000 &&
      (await verifyPassword(password, user?.passwordHash || DUMMY_PASSWORD_HASH));
    if (!user || !passwordOk) {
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
