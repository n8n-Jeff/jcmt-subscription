import { NextResponse } from "next/server";
import { archivePolicy, parsePolicyInput, updatePolicy } from "@/lib/policies";
import { requirePolicyManager } from "@/lib/policies-api";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: RouteContext) {
  const auth = await requirePolicyManager(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Send the policy as JSON." }, { status: 400 });
  }
  const parsed = parsePolicyInput(
    payload && typeof payload === "object" ? payload : {}
  );
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const policy = await updatePolicy({
    organizationId: auth.user.organizationId,
    policyId: id,
    input: parsed.data,
  });
  if (!policy) {
    return NextResponse.json({ error: "Policy not found." }, { status: 404 });
  }
  return NextResponse.json({ policy });
}

export async function DELETE(req: Request, context: RouteContext) {
  const auth = await requirePolicyManager(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const policy = await archivePolicy({
    organizationId: auth.user.organizationId,
    policyId: id,
  });
  if (!policy) {
    return NextResponse.json({ error: "Policy not found." }, { status: 404 });
  }
  return NextResponse.json({ policy });
}
