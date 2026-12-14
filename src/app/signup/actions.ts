"use server";

import { redirect } from "next/navigation";
import { PlanCode, UserRole } from "@prisma/client";
import { createSession, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureChart } from "@/lib/books";

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export async function signupAction(formData: FormData) {
  const orgName = String(formData.get("orgName") || "").trim();
  const slugRaw = String(formData.get("slug") || orgName);
  const slug = slugify(slugRaw);
  const fullName = String(formData.get("fullName") || "").trim();
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") || "");

  if (!orgName || !slug || !fullName || !email || password.length < 8) {
    redirect("/signup?error=" + encodeURIComponent("Fill all fields (password 8+ chars)."));
  }

  const existingOrg = await prisma.organization.findUnique({ where: { slug } });
  if (existingOrg) {
    redirect("/signup?error=" + encodeURIComponent("That workspace slug is taken."));
  }
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    redirect("/signup?error=" + encodeURIComponent("Email already registered."));
  }

  const plan = await prisma.plan.findUnique({ where: { code: PlanCode.STARTER } });
  if (!plan) {
    redirect("/signup?error=" + encodeURIComponent("Plans not seeded. Run npm run db:seed."));
  }

  const passwordHash = await hashPassword(password);
  const periodStart = new Date();
  const periodEnd = new Date();
  periodEnd.setDate(periodEnd.getDate() + 14); // 14-day trial

  const org = await prisma.organization.create({
    data: {
      name: orgName,
      slug,
      setupComplete: false,
      areas: {
        create: [{ name: "AREA 1" }, { name: "AREA 2" }],
      },
      collectors: {
        create: [{ name: "Collector 1", active: true }],
      },
      memberships: {
        create: {
          role: UserRole.ADMIN,
          user: {
            create: {
              email,
              fullName,
              passwordHash,
              role: UserRole.ADMIN,
            },
          },
        },
      },
      subscription: {
        create: {
          planId: plan.id,
          status: "TRIAL",
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
        },
      },
      invoices: {
        create: {
          kind: "SETUP_FEE",
          status: "DUE",
          amountPhp: plan.setupFeePhp,
          description: `${plan.name} setup fee`,
        },
      },
    },
    include: { memberships: true },
  });

  await ensureChart(org.id);
  const userId = org.memberships[0]?.userId;
  if (userId) await createSession(userId);
  redirect("/app/billing");
}
