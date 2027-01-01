import {
  classifyPoliciesWithKeywords,
  clipTranscript,
  normalizeSuggestedPolicies,
  parseGeminiJson,
  type ClassifyResult,
} from "./policy-classifier";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-flash-latest"];

function geminiModels(): string[] {
  const preferred = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  return [preferred, ...FALLBACK_MODELS.filter((model) => model !== preferred)];
}

function geminiPrompt(transcript: string): string {
  return [
    "You classify company policies for a lending business in the Philippines.",
    "The speaker may use English, Filipino, or Taglish.",
    "Split the note into separate policies when it clearly contains more than one rule.",
    "Return JSON only, with this shape:",
    '{"policies":[{"category":"LOANS_APPROVAL|COLLECTIONS|INTEREST_PENALTIES|PAYMENTS|STAFF_COLLECTORS|CLIENTS|OTHER","title":"short title","body":"cleaned policy text"}]}',
    "Keep the original meaning. Do not invent rules that were not said.",
    "Categories:",
    "- LOANS_APPROVAL: loan approval, release, requirements, principal, term",
    "- COLLECTIONS: daily collection, shortages, collector sheets",
    "- INTEREST_PENALTIES: interest, late fees, penalties",
    "- PAYMENTS: GCash, cash, remittance, receipts",
    "- STAFF_COLLECTORS: staff, collectors, attendance, conduct",
    "- CLIENTS: borrower/client records, IDs, contact rules",
    "- OTHER: anything else",
    "Transcript:",
    transcript,
  ].join("\n");
}

async function callGemini(
  model: string,
  apiKey: string,
  transcript: string
): Promise<ClassifyResult | null> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: geminiPrompt(transcript) }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) return null;
  const payload = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();
  if (!text) return null;
  const parsed = parseGeminiJson(text);
  const policies = normalizeSuggestedPolicies(parsed);
  if (!policies) return null;
  return { policies, source: "gemini" };
}

export async function classifyPolicyTranscript(
  transcript: string
): Promise<ClassifyResult> {
  const clipped = clipTranscript(transcript);
  const fallback: ClassifyResult = {
    policies: classifyPoliciesWithKeywords(clipped),
    source: "keywords",
  };
  if (!clipped) return fallback;

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return fallback;

  for (const model of geminiModels()) {
    try {
      const result = await callGemini(model, apiKey, clipped);
      if (result) return result;
    } catch {
      // Try the next free Flash model, then the keyword classifier.
    }
  }
  return fallback;
}
