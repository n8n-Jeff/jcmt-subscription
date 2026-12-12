"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";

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
