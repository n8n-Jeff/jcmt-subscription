import { NextResponse } from "next/server";
import { classifyPolicyTranscript } from "@/lib/gemini-policies";
import { clipTranscript } from "@/lib/policy-classifier";
import { requirePolicyManager } from "@/lib/policies-api";
import { allowAttempt } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const auth = await requirePolicyManager(req);
  if (!auth.ok) return auth.response;

  if (!allowAttempt(`policy-classify:${auth.user.id}`, 30, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many policy suggestions. Wait a few minutes and try again." },
      { status: 429 }
    );
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Send the transcript as JSON." }, { status: 400 });
  }
  const transcript = clipTranscript(
    payload && typeof payload === "object"
      ? String((payload as { transcript?: unknown }).transcript ?? "")
      : ""
  );
  if (!transcript) {
    return NextResponse.json(
      { error: "Speak or type a policy first." },
      { status: 400 }
    );
  }

  const result = await classifyPolicyTranscript(transcript);
  if (!result.policies.length) {
    return NextResponse.json(
      { error: "Could not read a policy from that note." },
      { status: 400 }
    );
  }
  return NextResponse.json(result);
}
