import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import type { UserRole } from "@prisma/client";

const SESSION_COOKIE = "jcmts_session";
const SESSION_DAYS = 14;

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isSuperAdmin: boolean;
  organizationId: string | null;
  organizationName: string | null;
  membershipRole: UserRole | null;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export function passwordLengthOk(password: string): boolean {
  return (
    password.length >= PASSWORD_MIN_LENGTH &&
    password.length <= PASSWORD_MAX_LENGTH
  );
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + SESSION_DAYS);

  await prisma.session.create({
    data: {
      token: hashToken(token),
      userId,
      expiresAt,
    },
  });

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });

  return token;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { token: hashToken(token) } });
  }
  jar.delete(SESSION_COOKIE);
}

function databaseUnreachable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /database|P1001|P1000|P1017|Can't reach|ECONNREFUSED|ETIMEDOUT|ENOTFOUND/i.test(
    message
  );
}

export const getSessionUser = cache(async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  let session;
  try {
    session = await prisma.session.findUnique({
      where: { token: hashToken(token) },
      include: {
        user: {
          include: {
            memberships: {
              include: { organization: true },
              take: 1,
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    });
  } catch (error) {
    if (!databaseUnreachable(error)) throw error;
    redirect(
      "/login?error=" +
        encodeURIComponent("Cannot reach the database. Try again in a moment.")
    );
  }

  if (!session || session.expiresAt < new Date()) {
    if (session) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    }
    return null;
  }

  const membership = session.user.memberships[0] ?? null;
  return {
    id: session.user.id,
    email: session.user.email,
    fullName: session.user.fullName,
    role: session.user.role,
    isSuperAdmin: session.user.isSuperAdmin,
    organizationId: membership?.organizationId ?? null,
    organizationName: membership?.organization.name ?? null,
    membershipRole: membership?.role ?? null,
  };
});

export function effectiveRole(user: SessionUser): UserRole {
  if (user.isSuperAdmin) return "SUPER_ADMIN";
  return user.membershipRole ?? user.role;
}

export function isReadOnly(user: SessionUser): boolean {
  return effectiveRole(user) === "COO";
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireOrgUser(): Promise<
  SessionUser & { organizationId: string }
> {
  const user = await requireUser();
  if (!user.organizationId) {
    if (user.isSuperAdmin) redirect("/admin");
    redirect(
      "/login?error=" +
        encodeURIComponent("This account is not in a workspace.")
    );
  }
  return user as SessionUser & { organizationId: string };
}
