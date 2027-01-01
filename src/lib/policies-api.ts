import { NextResponse } from "next/server";
import { getSessionUser, type SessionUser } from "./auth";
import { getOrgBillingGate } from "./billing";
import { canManagePolicies } from "./policy-access";
import { isSameOriginPost } from "./request-url";

export type PolicyApiUser = SessionUser & { organizationId: string };

export async function requirePolicyApiUser(): Promise<
  { ok: true; user: PolicyApiUser } | { ok: false; response: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Sign in required." }, { status: 401 }),
    };
  }
  if (!user.organizationId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "This account is not in a workspace." },
        { status: 403 }
      ),
    };
  }
  return { ok: true, user: user as PolicyApiUser };
}

export async function requirePolicyManager(
  req: Request
): Promise<
  { ok: true; user: PolicyApiUser } | { ok: false; response: NextResponse }
> {
  if (!isSameOriginPost(req)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Request was rejected. Refresh the page and try again." },
        { status: 403 }
      ),
    };
  }
  const auth = await requirePolicyApiUser();
  if (!auth.ok) return auth;
  if (!canManagePolicies(auth.user)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Only an admin or owner can change policies." },
        { status: 403 }
      ),
    };
  }
  const gate = await getOrgBillingGate(auth.user.organizationId);
  if (!gate.canWrite) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Billing is locked. Open Billing before changing policies." },
        { status: 403 }
      ),
    };
  }
  return auth;
}
