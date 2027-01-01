import { NextResponse } from "next/server";
import { canManagePolicies } from "@/lib/policy-access";
import {
  createPolicy,
  listPolicies,
  parsePolicyInput,
} from "@/lib/policies";
import { requirePolicyApiUser, requirePolicyManager } from "@/lib/policies-api";

export async function GET(req: Request) {
  const auth = await requirePolicyApiUser();
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const query = url.searchParams.get("q") || "";
  const includeArchived = url.searchParams.get("archived") === "1";
  const policies = await listPolicies({
    organizationId: auth.user.organizationId,
    query,
    includeArchived,
  });
  return NextResponse.json({
    policies,
    canManage: canManagePolicies(auth.user),
  });
}

export async function POST(req: Request) {
  const auth = await requirePolicyManager(req);
  if (!auth.ok) return auth.response;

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

  const policy = await createPolicy({
    organizationId: auth.user.organizationId,
    authorUserId: auth.user.id,
    authorName: auth.user.fullName,
    input: parsed.data,
  });
  return NextResponse.json({ policy }, { status: 201 });
}
