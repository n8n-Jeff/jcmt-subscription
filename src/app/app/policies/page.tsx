import { requireOrgUser } from "@/lib/auth";
import { getOrgBillingGate } from "@/lib/billing";
import { canManagePolicies } from "@/lib/policy-access";
import { listPolicies } from "@/lib/policies";
import { manilaTodayYmd } from "@/domain/lending";
import { PoliciesClient } from "./PoliciesClient";

export default async function PoliciesPage() {
  const user = await requireOrgUser();
  const gate = await getOrgBillingGate(user.organizationId);
  const canManage = canManagePolicies(user) && gate.canWrite;
  const policies = await listPolicies({
    organizationId: user.organizationId,
    includeArchived: true,
  });

  return (
    <PoliciesClient
      initialPolicies={policies}
      canManage={canManage}
      billingLocked={!gate.canWrite}
      today={manilaTodayYmd()}
    />
  );
}
