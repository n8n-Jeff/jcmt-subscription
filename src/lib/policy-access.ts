import type { UserRole } from "@prisma/client";
import { effectiveRole, type SessionUser } from "./auth";

/** Admins and owners may add, edit, and archive policies. Everyone in the workspace can read. */
export function canManagePolicies(user: SessionUser): boolean {
  const role: UserRole = effectiveRole(user);
  return role === "ADMIN" || role === "CEO" || role === "SUPER_ADMIN";
}
