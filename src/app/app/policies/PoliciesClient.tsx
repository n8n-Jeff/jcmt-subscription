"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  POLICY_CATEGORIES,
  POLICY_CATEGORY_LABELS,
  policyCategoryLabel,
  type PolicyCategoryId,
} from "@/lib/policy-categories";
import type { PolicyRecord } from "@/lib/policies";
import type { SuggestedPolicy } from "@/lib/policy-classifier";

type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionResultEvent = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRec;
  webkitSpeechRecognition?: new () => SpeechRec;
};

type DraftPolicy = SuggestedPolicy & { key: string };

const LANGS = [
  { id: "en-PH", label: "English" },
  { id: "fil-PH", label: "Filipino" },
] as const;

function speechCtor() {
  if (typeof window === "undefined") return null;
  const w = window as SpeechWindow;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

async function readError(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: string };
    return payload.error || "Something went wrong.";
  } catch {
    return "Something went wrong.";
  }
}

export function PoliciesClient({
  initialPolicies,
  canManage,
  billingLocked,
  today,
}: {
  initialPolicies: PolicyRecord[];
  canManage: boolean;
  billingLocked: boolean;
  today: string;
}) {
  const [policies, setPolicies] = useState(initialPolicies);
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [language, setLanguage] = useState<(typeof LANGS)[number]["id"]>("en-PH");
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [drafts, setDrafts] = useState<DraftPolicy[]>([]);
  const [classifySource, setClassifySource] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRec | null>(null);
  const finalTranscriptRef = useRef("");

  useEffect(() => {
    setSpeechSupported(Boolean(speechCtor()));
  }, []);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return policies.filter((policy) => {
      if (!showArchived && policy.archivedAt) return false;
      if (!needle) return true;
      const haystack = [
        policy.title,
        policy.body,
        policy.authorName,
        policyCategoryLabel(policy.category),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [policies, query, showArchived]);

  const grouped = useMemo(() => {
    return POLICY_CATEGORIES.map((category) => ({
      category,
      items: visible.filter((policy) => policy.category === category),
    })).filter((group) => group.items.length > 0);
  }, [visible]);

  function stopListening() {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
    setInterim("");
  }

  function startListening() {
    const Ctor = speechCtor();
    if (!Ctor) {
      setSpeechSupported(false);
      setError("This browser cannot capture speech. Type the policy instead.");
      return;
    }
    setError(null);
    const recognition = new Ctor();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;
    finalTranscriptRef.current = transcript.trim();
    recognition.onresult = (event) => {
      let live = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) {
          finalTranscriptRef.current = `${finalTranscriptRef.current} ${piece}`.trim();
        } else {
          live += piece;
        }
      }
      setTranscript(finalTranscriptRef.current);
      setInterim(live);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed") {
        setError("Microphone permission was blocked. Type the policy instead.");
      } else if (event.error && event.error !== "aborted") {
        setError("Speech capture stopped. You can edit the transcript or type.");
      }
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
      setInterim("");
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setSpeechSupported(false);
      setError("Speech capture could not start. Type the policy instead.");
    }
  }

  async function refreshList() {
    const response = await fetch("/api/policies?archived=1");
    if (!response.ok) throw new Error(await readError(response));
    const payload = (await response.json()) as { policies: PolicyRecord[] };
    setPolicies(payload.policies);
  }

  async function suggestFromTranscript() {
    stopListening();
    const text = `${transcript} ${interim}`.trim();
    if (!text) {
      setError("Speak or type a policy first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/policies/classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: text }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const payload = (await response.json()) as {
        policies: SuggestedPolicy[];
        source: string;
      };
      setDrafts(
        payload.policies.map((policy, index) => ({
          ...policy,
          key: `${Date.now()}-${index}`,
        }))
      );
      setClassifySource(payload.source);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not classify that note.");
    } finally {
      setBusy(false);
    }
  }

  async function saveDrafts() {
    if (!drafts.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const draft of drafts) {
        const response = await fetch("/api/policies", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: draft.title,
            body: draft.body,
            category: draft.category,
            effectiveDate: today,
          }),
        });
        if (!response.ok) throw new Error(await readError(response));
      }
      await refreshList();
      setDrafts([]);
      setTranscript("");
      setInterim("");
      setComposerOpen(false);
      setOk(
        drafts.length === 1
          ? "Policy saved."
          : `${drafts.length} policies saved.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the policy.");
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(policy: PolicyRecord, form: HTMLFormElement) {
    const data = new FormData(form);
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/policies/${policy.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: String(data.get("title") || ""),
          body: String(data.get("body") || ""),
          category: String(data.get("category") || ""),
          effectiveDate: String(data.get("effectiveDate") || ""),
        }),
      });
      if (!response.ok) throw new Error(await readError(response));
      await refreshList();
      setEditingId(null);
      setOk("Policy updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the policy.");
    } finally {
      setBusy(false);
    }
  }

  async function archive(policy: PolicyRecord) {
    if (!window.confirm(`Archive “${policy.title}”? Staff will no longer see it in the active list.`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/policies/${policy.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(await readError(response));
      await refreshList();
      setOk("Policy archived.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not archive the policy.");
    } finally {
      setBusy(false);
    }
  }

  const liveText = interim
    ? `${transcript}${transcript && !transcript.endsWith(" ") ? " " : ""}${interim}`
    : transcript;

  return (
    <div className="stack policies-page">
      <div className="page-header">
        <div>
          <div className="hero-mark">Policies</div>
          <h1>Company policies</h1>
          <p className="muted" style={{ margin: 0 }}>
            Speak a new rule and review the suggested category before it is saved
            for this workspace.
          </p>
        </div>
        {canManage ? (
          <div className="actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setComposerOpen(true);
                setOk(null);
                setError(null);
              }}
            >
              Speak a policy
            </button>
          </div>
        ) : null}
      </div>

      {billingLocked ? (
        <div className="alert alert-danger">
          Billing locked. Policies stay visible, but new ones cannot be saved
          until Billing is current.
        </div>
      ) : null}
      {error ? <div className="alert alert-danger">{error}</div> : null}
      {ok ? <div className="alert alert-ok">{ok}</div> : null}

      <div className="card policies-toolbar">
        <label className="field" style={{ flex: 1 }}>
          Search policies
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Title, text, category, or author"
          />
        </label>
        <label className="policies-archived-toggle">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(event) => setShowArchived(event.target.checked)}
          />
          Show archived
        </label>
      </div>

      {composerOpen && canManage ? (
        <div className="card policies-composer" id="speak-policy">
          <div className="policies-composer-head">
            <h2>Speak a policy</h2>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                stopListening();
                setComposerOpen(false);
              }}
            >
              Close
            </button>
          </div>
          <p className="muted">
            Choose English or Filipino, tap the mic, then edit the live
            transcript. If this browser has no speech support, type the note.
          </p>
          <div className="policies-lang-row">
            {LANGS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`status-chip${language === item.id ? " is-active" : ""}`}
                onClick={() => setLanguage(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="policies-mic-row">
            <button
              type="button"
              className={`policies-mic${listening ? " is-listening" : ""}`}
              onClick={() => (listening ? stopListening() : startListening())}
              aria-pressed={listening}
              aria-label={listening ? "Stop listening" : "Start listening"}
            >
              <MicIcon />
            </button>
            <div>
              <strong>{listening ? "Listening…" : "Tap to speak"}</strong>
              <p className="muted" style={{ margin: "0.2rem 0 0" }}>
                {speechSupported
                  ? `Language: ${language === "fil-PH" ? "Filipino" : "English (Philippines)"}`
                  : "Speech is not available here. Type below."}
              </p>
            </div>
          </div>
          <label className="field">
            Live transcript
            <textarea
              rows={5}
              value={liveText}
              onChange={(event) => {
                setTranscript(event.target.value);
                setInterim("");
                finalTranscriptRef.current = event.target.value;
              }}
              placeholder="Speak, or type the policy here."
            />
          </label>
          <div className="actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void suggestFromTranscript()}
            >
              {busy ? "Working…" : "Suggest category"}
            </button>
          </div>

          {drafts.length ? (
            <div className="policies-drafts">
              <p className="muted">
                Review {drafts.length === 1 ? "this suggestion" : "these suggestions"}
                {classifySource === "gemini"
                  ? " from Gemini"
                  : " from the free keyword matcher"}
                . You can change the category before saving.
              </p>
              {drafts.map((draft, index) => (
                <div key={draft.key} className="policies-draft">
                  <label className="field">
                    Title
                    <input
                      value={draft.title}
                      onChange={(event) =>
                        setDrafts((rows) =>
                          rows.map((row, i) =>
                            i === index ? { ...row, title: event.target.value } : row
                          )
                        )
                      }
                    />
                  </label>
                  <label className="field">
                    Category
                    <select
                      value={draft.category}
                      onChange={(event) =>
                        setDrafts((rows) =>
                          rows.map((row, i) =>
                            i === index
                              ? {
                                  ...row,
                                  category: event.target.value as PolicyCategoryId,
                                }
                              : row
                          )
                        )
                      }
                    >
                      {POLICY_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {POLICY_CATEGORY_LABELS[category]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Policy text
                    <textarea
                      rows={4}
                      value={draft.body}
                      onChange={(event) =>
                        setDrafts((rows) =>
                          rows.map((row, i) =>
                            i === index ? { ...row, body: event.target.value } : row
                          )
                        )
                      }
                    />
                  </label>
                </div>
              ))}
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => void saveDrafts()}
              >
                Save {drafts.length === 1 ? "policy" : `${drafts.length} policies`}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {grouped.length === 0 ? (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            {query
              ? "No policies match that search."
              : "No policies yet. Speak or type the first company rule."}
          </p>
        </div>
      ) : (
        grouped.map((group) => (
          <section key={group.category} className="card policies-group">
            <h2>{POLICY_CATEGORY_LABELS[group.category]}</h2>
            <div className="policies-list">
              {group.items.map((policy) => (
                <article
                  key={policy.id}
                  className={`policies-item${policy.archivedAt ? " is-archived" : ""}`}
                >
                  {editingId === policy.id && canManage && !policy.archivedAt ? (
                    <form
                      className="stack"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void saveEdit(policy, event.currentTarget);
                      }}
                    >
                      <label className="field">
                        Title
                        <input name="title" defaultValue={policy.title} required />
                      </label>
                      <label className="field">
                        Category
                        <select name="category" defaultValue={policy.category}>
                          {POLICY_CATEGORIES.map((category) => (
                            <option key={category} value={category}>
                              {POLICY_CATEGORY_LABELS[category]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        Effective date
                        <input
                          type="date"
                          name="effectiveDate"
                          defaultValue={policy.effectiveDate}
                          required
                        />
                      </label>
                      <label className="field">
                        Policy text
                        <textarea
                          name="body"
                          rows={4}
                          defaultValue={policy.body}
                          required
                        />
                      </label>
                      <div className="actions">
                        <button className="btn btn-primary" type="submit" disabled={busy}>
                          Save changes
                        </button>
                        <button
                          className="btn"
                          type="button"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="policies-item-head">
                        <h3>{policy.title}</h3>
                        {policy.archivedAt ? (
                          <span className="badge">Archived</span>
                        ) : null}
                      </div>
                      <p>{policy.body}</p>
                      <p className="muted policies-meta">
                        Effective {policy.effectiveDate} · {policy.authorName} ·
                        updated {policy.updatedAt.slice(0, 10)}
                      </p>
                      {canManage && !policy.archivedAt ? (
                        <div className="actions">
                          <button
                            type="button"
                            className="btn"
                            onClick={() => setEditingId(policy.id)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => void archive(policy)}
                          >
                            Archive
                          </button>
                        </div>
                      ) : null}
                    </>
                  )}
                </article>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

function MicIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect
        x="9"
        y="3.5"
        width="6"
        height="11"
        rx="3"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3.5M9 20.5h6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
