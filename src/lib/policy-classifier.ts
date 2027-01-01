import {
  isPolicyCategory,
  type PolicyCategoryId,
} from "./policy-categories";

export type SuggestedPolicy = {
  category: PolicyCategoryId;
  title: string;
  body: string;
};

export type ClassifyResult = {
  policies: SuggestedPolicy[];
  source: "gemini" | "keywords";
};

const MAX_TRANSCRIPT = 8000;
const MAX_TITLE = 120;
const MAX_BODY = 4000;
const MAX_POLICIES = 8;

type CategoryRule = {
  category: PolicyCategoryId;
  keywords: string[];
};

const CATEGORY_RULES: CategoryRule[] = [
  {
    category: "INTEREST_PENALTIES",
    keywords: [
      "interest",
      "penalty",
      "penalties",
      "late fee",
      "overdue charge",
      "additional interest",
      "multa",
      "interes",
      "tubo",
      "patong",
    ],
  },
  {
    category: "PAYMENTS",
    keywords: [
      "gcash",
      "g cash",
      "cash payment",
      "pay in cash",
      "paid in cash",
      "remit cash",
      "remit",
      "remittance",
      "cash",
      "receipt",
      "bayad",
      "magbayad",
      "hulog",
      "resibo",
    ],
  },
  {
    category: "COLLECTIONS",
    keywords: [
      "collection",
      "collect",
      "daily collection",
      "short over",
      "shortage",
      "overage",
      "koleksyon",
      "koleksiyon",
      "singil",
      "maniningil",
      "kulang",
      "sobra",
    ],
  },
  {
    category: "LOANS_APPROVAL",
    keywords: [
      "loan approval",
      "approve a loan",
      "approve",
      "approval",
      "release a loan",
      "new loan",
      "loan",
      "loans",
      "principal",
      "co-maker",
      "comaker",
      "collateral",
      "pautang",
      "utang",
      "sangla",
      "aprubahan",
      "i-approve",
    ],
  },
  {
    category: "STAFF_COLLECTORS",
    keywords: [
      "collector",
      "collectors",
      "staff",
      "employee",
      "attendance",
      "kolektor",
      "empleyado",
      "tauhan",
      "cashier",
    ],
  },
  {
    category: "CLIENTS",
    keywords: [
      "client",
      "borrower",
      "customer",
      "kliyente",
      "kustomer",
      "valid id",
      "address",
    ],
  },
];

const FILLER =
  /\b(um+|uh+|ah+|erm+|like|you know|okay so|ok so|so basically)\b/gi;

export function clipTranscript(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_TRANSCRIPT);
}

export function cleanPolicyText(value: string): string {
  let text = value.replace(/\s+/g, " ").trim();
  text = text.replace(FILLER, " ");
  text = text.replace(/\s+/g, " ").trim();
  text = text.replace(/^[,.\-–:]+/, "").trim();
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function titleFromBody(body: string): string {
  const cleaned = cleanPolicyText(body);
  if (!cleaned) return "Company policy";
  const sentence = (cleaned.split(/(?<=[.!?])\s+/)[0] || cleaned).replace(
    /[.!?]+$/,
    ""
  );
  const words = sentence.split(" ").filter(Boolean);
  const short =
    words.length > 8 ? `${words.slice(0, 8).join(" ")}…` : sentence;
  const clipped =
    short.length > MAX_TITLE ? short.slice(0, MAX_TITLE - 1).trimEnd() + "…" : short;
  return clipped || "Company policy";
}

function keywordMatches(haystack: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = keyword.includes(" ")
    ? new RegExp(escaped, "i")
    : new RegExp(`\\b${escaped}\\b`, "i");
  return pattern.test(haystack);
}

function scoreCategory(text: string): PolicyCategoryId {
  const haystack = text.toLowerCase();
  let best: PolicyCategoryId = "OTHER";
  let bestScore = 0;
  for (const rule of CATEGORY_RULES) {
    let score = 0;
    const seen = new Set<string>();
    for (const keyword of rule.keywords) {
      const stem = keyword.replace(/s$/, "");
      if (seen.has(stem)) continue;
      if (keywordMatches(haystack, keyword) || keywordMatches(haystack, stem)) {
        seen.add(stem);
        score += keyword.includes(" ") ? 3 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = rule.category;
    }
  }
  return best;
}

const SPLIT_MARKERS =
  /(?:\n+|(?:^|\s)(?:\d+[\).\:]|first(?:ly)?|second(?:ly)?|third(?:ly)?|next(?: policy)?|another policy|also[,:]|pangalawa|pangatlo|sunod)(?:\s+|$))/i;

export function splitPolicyTranscript(transcript: string): string[] {
  const raw = transcript.replace(/\r/g, "").trim();
  if (!raw) return [];

  const numbered = raw
    .split(/(?:^|\n)\s*(?:\d+[\).\:]|[-*])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (numbered.length > 1) return numbered.slice(0, MAX_POLICIES);

  const marked = raw
    .split(SPLIT_MARKERS)
    .map((part) => part.trim())
    .filter((part) => part.length > 12);
  if (marked.length > 1) return marked.slice(0, MAX_POLICIES);

  const sentences = raw
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 20);
  if (sentences.length >= 2) {
    const categories = sentences.map(scoreCategory);
    const unique = new Set(categories.filter((c) => c !== "OTHER"));
    if (unique.size >= 2) return sentences.slice(0, MAX_POLICIES);
  }

  return [raw];
}

function suggestionFromChunk(chunk: string): SuggestedPolicy | null {
  const body = cleanPolicyText(chunk).slice(0, MAX_BODY);
  if (!body) return null;
  return {
    category: scoreCategory(body),
    title: titleFromBody(body),
    body,
  };
}

/** Free fallback when Gemini is missing or fails. */
export function classifyPoliciesWithKeywords(
  transcript: string
): SuggestedPolicy[] {
  const clipped = clipTranscript(transcript);
  if (!clipped) return [];
  return splitPolicyTranscript(transcript)
    .map(suggestionFromChunk)
    .filter((item): item is SuggestedPolicy => item !== null)
    .slice(0, MAX_POLICIES);
}

export function normalizeSuggestedPolicies(
  input: unknown
): SuggestedPolicy[] | null {
  const list = Array.isArray(input)
    ? input
    : input &&
        typeof input === "object" &&
        Array.isArray((input as { policies?: unknown }).policies)
      ? (input as { policies: unknown[] }).policies
      : null;
  if (!list) return null;

  const policies: SuggestedPolicy[] = [];
  for (const item of list.slice(0, MAX_POLICIES)) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const body = cleanPolicyText(String(row.body ?? row.text ?? "")).slice(
      0,
      MAX_BODY
    );
    if (!body) continue;
    const category = isPolicyCategory(row.category) ? row.category : scoreCategory(body);
    const titleRaw = cleanPolicyText(String(row.title ?? "")).slice(0, MAX_TITLE);
    policies.push({
      category,
      title: titleRaw || titleFromBody(body),
      body,
    });
  }
  return policies.length ? policies : null;
}

export function parseGeminiJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(raw);
}
