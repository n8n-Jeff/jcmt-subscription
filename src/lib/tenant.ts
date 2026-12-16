import { prisma } from "./prisma";

/**
 * Area ids are global. A write must only attach an area that belongs to this
 * workspace, otherwise another tenant's area name is linked onto their rows.
 */
export async function resolveAreaId(
  organizationId: string,
  areaId: string | null | undefined
): Promise<{ ok: true; areaId: string | null } | { ok: false }> {
  if (!areaId) return { ok: true, areaId: null };
  const area = await prisma.area.findFirst({
    where: { id: areaId, organizationId },
    select: { id: true },
  });
  if (!area) return { ok: false };
  return { ok: true, areaId: area.id };
}
