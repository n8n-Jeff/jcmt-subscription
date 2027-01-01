"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import {
  effectiveRole,
  hashPassword,
  isReadOnly,
  passwordLengthOk,
  requireOrgUser,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";

const INVITE_ROLES: UserRole[] = [
  UserRole.ADMIN,
  UserRole.CEO,
  UserRole.CFO,
  UserRole.COO,
  UserRole.EMPLOYEE,
];

async function assertCanWrite() {
  const user = await requireOrgUser();
  if (isReadOnly(user)) {
    redirect("/app/setup?error=" + encodeURIComponent("COO is read-only"));
  }
  const gate = await getOrgBillingGate(user.organizationId);
  if (!gate.canWrite) {
    redirect(
      "/app/setup?error=" +
        encodeURIComponent("Subscription locked — pay via GCash billing first")
    );
  }
  return { user, gate };
}

function canManageUsers(role: UserRole) {
  return role === "ADMIN" || role === "CEO" || role === "SUPER_ADMIN";
}

export async function createAreaAction(formData: FormData) {
  const { user, gate } = await assertCanWrite();
  const name = String(formData.get("name") || "")
    .trim()
    .toUpperCase();
  if (!name) {
    redirect("/app/setup?error=" + encodeURIComponent("Area name is required"));
  }

  const maxAreas = gate.subscription?.plan?.maxAreas ?? 99;
  const count = await prisma.area.count({
    where: { organizationId: user.organizationId },
  });
  if (count >= maxAreas) {
    redirect(
      "/app/setup?error=" +
        encodeURIComponent(`Plan allows ${maxAreas} area(s). Upgrade to add more.`)
    );
  }

  try {
    await prisma.area.create({
      data: { organizationId: user.organizationId, name },
    });
  } catch {
    redirect(
      "/app/setup?error=" + encodeURIComponent("Area name already exists")
    );
  }

  revalidatePath("/app/setup");
  revalidatePath("/app/clients");
  revalidatePath("/app/collection");
  redirect("/app/setup?ok=" + encodeURIComponent("Area saved"));
}

export async function createCollectorAction(formData: FormData) {
  const { user } = await assertCanWrite();
  const name = String(formData.get("name") || "").trim();
  const areaId = String(formData.get("areaId") || "").trim() || null;
  if (!name) {
    redirect(
      "/app/setup?error=" + encodeURIComponent("Collector name is required")
    );
  }

  if (areaId) {
    const area = await prisma.area.findFirst({
      where: { id: areaId, organizationId: user.organizationId },
    });
    if (!area) {
      redirect("/app/setup?error=" + encodeURIComponent("Area not found"));
    }
  }

  try {
    await prisma.collector.create({
      data: {
        organizationId: user.organizationId,
        name,
        areaId,
        active: true,
      },
    });
  } catch {
    redirect(
      "/app/setup?error=" + encodeURIComponent("Collector name already exists")
    );
  }

  revalidatePath("/app/setup");
  revalidatePath("/app/collection");
  redirect("/app/setup?ok=" + encodeURIComponent("Collector saved"));
}

export async function toggleCollectorAction(formData: FormData) {
  const { user } = await assertCanWrite();
  const id = String(formData.get("id") || "");
  const active = String(formData.get("active") || "") === "1";
  const collector = await prisma.collector.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!collector) {
    redirect("/app/setup?error=" + encodeURIComponent("Collector not found"));
  }

  await prisma.collector.update({
    where: { id },
    data: { active },
  });

  revalidatePath("/app/setup");
  revalidatePath("/app/collection");
  redirect("/app/setup");
}

export async function createMemberAction(formData: FormData) {
  const { user, gate } = await assertCanWrite();
  const role = effectiveRole(user);
  if (!canManageUsers(role)) {
    redirect(
      "/app/setup?error=" +
        encodeURIComponent("Only ADMIN or CEO can add workspace users.")
    );
  }

  const fullName = String(formData.get("fullName") || "").trim();
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") || "");
  const roleRaw = String(formData.get("role") || "EMPLOYEE").trim();
  const memberRole = INVITE_ROLES.includes(roleRaw as UserRole)
    ? (roleRaw as UserRole)
    : UserRole.EMPLOYEE;

  if (!fullName || fullName.length > 120 || !email || email.length > 200 || !passwordLengthOk(password)) {
    redirect(
      "/app/setup?error=" +
        encodeURIComponent("Name, email, and a password of 8 to 128 characters are required.")
    );
  }

  const maxUsers = gate.subscription?.plan?.maxUsers ?? 99;
  const count = await prisma.membership.count({
    where: { organizationId: user.organizationId },
  });
  if (count >= maxUsers) {
    redirect(
      "/app/setup?error=" +
        encodeURIComponent(
          `Plan allows ${maxUsers} user(s). Upgrade to add more.`
        )
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    redirect(
      "/app/setup?error=" +
        encodeURIComponent("That email is already registered.")
    );
  }

  const passwordHash = await hashPassword(password);
  await prisma.user.create({
    data: {
      email,
      fullName,
      passwordHash,
      role: memberRole,
      memberships: {
        create: {
          organizationId: user.organizationId,
          role: memberRole,
        },
      },
    },
  });

  revalidatePath("/app/setup");
  redirect("/app/setup?ok=" + encodeURIComponent("User added — share their login."));
}
