import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Users,
} from "lucide-react";
import {
  CompanyProfileData,
  fetchClientReview,
  fetchClientTree,
  fetchCompanyProfile,
  saveClientReview,
} from "../api";
import {
  HRIS_QUESTIONNAIRE_SECTIONS,
  TOTAL_QUESTION_COUNT,
  synthesizeReviewExecutiveBrief,
} from "../questionnaireConfig";
import {
  ClientRecord,
  ClientReviewData,
  ClientTreeData,
  QuestionAnswer,
} from "../types";
import { getTodayIso } from "../utils";

interface ReviewPageProps {
  client: ClientRecord | null;
  clients: ClientRecord[];
  onSelectClient: (clientId: number) => void;
  onGoToClientsTab: () => void;
  onReviewSaved: () => void;
  onNotify: (message: string, type?: "success" | "error") => void;
}

function formatReadableDate(iso: string): string {
  if (!iso) return "";
  const dt = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

const AeonLogoMark: React.FC<{ heightClass?: string; tmSize?: string }> = ({
  heightClass = "h-8",
  tmSize = "text-[9px]",
}) => (
  <span className="inline-flex items-start leading-none">
    <img
      src="/aeon-logo.png"
      alt="AEON"
      className={`${heightClass} w-auto object-contain`}
      crossOrigin="anonymous"
    />
    <span
      className={`-ml-0.5 mt-0.5 font-bold tracking-tight text-[#0B3B8C] ${tmSize}`}
    >
      ™
    </span>
  </span>
);

export const ReviewPage: React.FC<ReviewPageProps> = ({
  client,
  clients,
  onSelectClient,
  onGoToClientsTab,
  onReviewSaved,
  onNotify,
}) => {
  const [review, setReview] = useState<ClientReviewData | null>(null);
  const [tree, setTree] = useState<ClientTreeData | null>(null);
  const [company, setCompany] = useState<CompanyProfileData | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingState, setSavingState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  const [exporting, setExporting] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const pdfPagesRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    fetchCompanyProfile()
      .then((res) => setCompany(res.profile))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!client) {
      setReview(null);
      setTree(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([fetchClientReview(client.id), fetchClientTree(client.id)])
      .then(([revData, treeData]) => {
        if (cancelled) return;
        setReview(revData);
        setTree(treeData);
        setSavingState("idle");
      })
      .catch((err) => {
        if (!cancelled) {
          onNotify(
            err instanceof Error ? err.message : "Failed to load client review.",
            "error"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [client?.id, onNotify]);

  const computeAnsweredCount = useCallback(
    (answers: Record<string, QuestionAnswer>): number => {
      return HRIS_QUESTIONNAIRE_SECTIONS.reduce((sum, sec) => {
        return (
          sum +
          sec.questions.filter((q) => {
            const a = answers[q.id];
            if (!a) return false;
            return (
              (a.pills && a.pills.length > 0) ||
              (a.text || "").trim().length > 0 ||
              Boolean(a.checked)
            );
          }).length
        );
      }, 0);
    },
    []
  );

  const persistReview = useCallback(
    async (next: ClientReviewData, markExported = false, showToast = false) => {
      if (!client) return;
      setSavingState("saving");
      try {
        const answeredCount = computeAnsweredCount(next.answers);
        const saved = await saveClientReview(client.id, {
          reference_code: next.reference_code,
          review_date: next.review_date || getTodayIso(),
          representative_name: next.representative_name,
          representative_role: next.representative_role,
          current_pain_points: next.current_pain_points,
          primary_goals: next.primary_goals,
          answers: next.answers,
          answered_count: answeredCount,
          total_questions: TOTAL_QUESTION_COUNT,
          status:
            answeredCount >= TOTAL_QUESTION_COUNT ? "completed" : "in_progress",
          mark_exported: markExported,
        });
        setReview(saved);
        setSavingState("saved");
        onReviewSaved();
        if (showToast) {
          onNotify("Review questionnaire saved.");
        }
      } catch (err) {
        setSavingState("idle");
        if (showToast) {
          onNotify(
            err instanceof Error ? err.message : "Could not save review.",
            "error"
          );
        }
      }
    },
    [client, computeAnsweredCount, onNotify, onReviewSaved]
  );

  const scheduleAutoSave = useCallback(
    (next: ClientReviewData) => {
      setReview(next);
      setSavingState("saving");
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        persistReview(next, false, false);
      }, 850);
    },
    [persistReview]
  );

  const togglePill = (questionId: string, pill: string) => {
    if (!review) return;
    const prevAns = review.answers[questionId] || {
      pills: [],
      text: "",
      checked: false,
    };
    const exists = prevAns.pills.includes(pill);
    const nextPills = exists
      ? prevAns.pills.filter((p) => p !== pill)
      : [...prevAns.pills, pill];
    const hasContent =
      nextPills.length > 0 || prevAns.text.trim().length > 0;

    const next: ClientReviewData = {
      ...review,
      answers: {
        ...review.answers,
        [questionId]: {
          ...prevAns,
          pills: nextPills,
          checked: hasContent,
        },
      },
    };
    scheduleAutoSave(next);
  };

  const updateQuestionText = (questionId: string, text: string) => {
    if (!review) return;
    const prevAns = review.answers[questionId] || {
      pills: [],
      text: "",
      checked: false,
    };
    const hasContent = prevAns.pills.length > 0 || text.trim().length > 0;
    const next: ClientReviewData = {
      ...review,
      answers: {
        ...review.answers,
        [questionId]: {
          ...prevAns,
          text,
          checked: hasContent,
        },
      },
    };
    scheduleAutoSave(next);
  };

  const toggleQuestionChecked = (questionId: string) => {
    if (!review) return;
    const prevAns = review.answers[questionId] || {
      pills: [],
      text: "",
      checked: false,
    };
    const next: ClientReviewData = {
      ...review,
      answers: {
        ...review.answers,
        [questionId]: {
          ...prevAns,
          checked: !prevAns.checked,
        },
      },
    };
    scheduleAutoSave(next);
  };

  const answeredCount = useMemo(
    () => (review ? computeAnsweredCount(review.answers) : 0),
    [review, computeAnsweredCount]
  );

  const progressPct = Math.round(
    (answeredCount / Math.max(1, TOTAL_QUESTION_COUNT)) * 100
  );

  const synthesis = useMemo(() => {
    if (!client || !review) return null;
    return synthesizeReviewExecutiveBrief(client.company_name, review, tree);
  }, [client, review, tree]);

  const handleExportToPdf = async () => {
    if (!client || !review || !pdfPagesRef.current) return;
    setExporting(true);
    try {
      const pageNodes = Array.from(
        pdfPagesRef.current.querySelectorAll<HTMLElement>(".aeon-pdf-page")
      );
      if (pageNodes.length === 0) {
        throw new Error("PDF render container is not ready.");
      }

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      for (let i = 0; i < pageNodes.length; i++) {
        const node = pageNodes[i];
        const canvas = await html2canvas(node, {
          scale: 2,
          width: 794,
          height: 1123,
          windowWidth: 794,
          windowHeight: 1123,
          useCORS: true,
          backgroundColor: "#FFFFFF",
          logging: false,
        });
        const imgData = canvas.toDataURL("image/png");
        if (i > 0) pdf.addPage("a4", "portrait");

        const pageW = 210;
        const pageH = 297;
        const ratio = Math.min(pageW / canvas.width, pageH / canvas.height);
        const drawW = canvas.width * ratio;
        const drawH = canvas.height * ratio;
        const offsetX = (pageW - drawW) / 2;
        const offsetY = (pageH - drawH) / 2;
        pdf.addImage(
          imgData,
          "PNG",
          offsetX,
          offsetY,
          drawW,
          drawH,
          undefined,
          "FAST"
        );
      }

      const safeCo =
        client.company_name
          .replace(/[^A-Za-z0-9]+/g, "_")
          .replace(/^_|_$/g, "") || "Client";
      const filename = `AEON_Discovery_Review_${safeCo}_${
        review.review_date || getTodayIso()
      }.pdf`;

      pdf.save(filename);
      await persistReview(review, true, false);
      onNotify(`Exported ${filename}`, "success");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Failed to export Scoping PDF.",
        "error"
      );
    } finally {
      setExporting(false);
    }
  };

  const handlePrintVectorPdf = () => {
    setShowPdfPreview(true);
    window.setTimeout(() => {
      document.body.classList.add("aeon-printing-pdf");
      const cleanup = () => {
        document.body.classList.remove("aeon-printing-pdf");
        window.removeEventListener("afterprint", cleanup);
      };
      window.addEventListener("afterprint", cleanup);
      window.print();
    }, 180);
  };

  if (!client) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white px-6 py-16 text-center shadow-card">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
          <Users className="h-6 w-6" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">
          Select an Accepted Client First
        </h2>
        <p className="mt-1 max-w-md text-xs text-slate-500">
          Choose an accepted client in the <strong>Accepted Clients</strong> tab
          to fill out their Custom HRIS Discovery Questionnaire and export their
          Liquid Glass Scoping Summary PDF.
        </p>
        <button
          type="button"
          onClick={onGoToClientsTab}
          className="mt-5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Go to Accepted Clients
        </button>
      </div>
    );
  }

  if (loading || !review || !synthesis) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-slate-200/80 bg-white py-20 text-xs font-medium text-slate-500">
        Loading questionnaire workspace for {client.company_name}...
      </div>
    );
  }

  const udyamNumber = company?.udyam_number || "UDYAM-MH-27-0296057";
  const officialEmail = company?.email || "aeon@aeonnirvana.com";
  const founderName = company?.owner_name || "Tanijya Ravindra Sahare";
  const registeredAddress =
    [
      company?.address_flat,
      company?.address_building,
      company?.address_block ? `Plot No. ${company.address_block}` : "",
      company?.address_road,
      company?.address_city,
      company?.address_district,
      company?.address_pin ? `- ${company.address_pin}` : "",
      company?.address_state,
    ]
      .filter(Boolean)
      .join(", ") ||
    "Flat No.001, Gurudham Society CHS, Plot No. 66, Road No. 19/20, New Panvel, RAIGAD - 410206, MAHARASHTRA";

  const totalPages = 4;

  const PdfPageHeader: React.FC<{ sectionTitle: string }> = ({
    sectionTitle,
  }) => (
    <div className="flex items-center justify-between border-b border-slate-200/80 pb-3.5">
      <div className="flex items-center gap-3">
        <AeonLogoMark heightClass="h-6" tmSize="text-[8px]" />
        <span className="h-4 w-px bg-slate-200" />
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0B4FD9]">
          {sectionTitle}
        </span>
      </div>
      <div className="text-right text-[10px] text-slate-500">
        <div className="font-mono font-semibold text-slate-800">
          {review.reference_code}
        </div>
        <div>{formatReadableDate(review.review_date)}</div>
      </div>
    </div>
  );

  const PdfPageFooter: React.FC<{ current: number }> = ({ current }) => (
    <div className="mt-auto flex items-center justify-between border-t border-slate-200/80 pt-3 text-[10px] text-slate-400">
      <div className="flex items-center gap-2">
        <span className="font-semibold text-slate-700">AEON NIRVANA™</span>
        <span>·</span>
        <span>MSME {udyamNumber}</span>
        <span>·</span>
        <span>{officialEmail}</span>
      </div>
      <div className="font-medium text-slate-500">
        Page {current} of {totalPages}
      </div>
    </div>
  );

  const renderPdfSectionBlock = (secId: number) => {
    const sec = HRIS_QUESTIONNAIRE_SECTIONS.find((s) => s.id === secId);
    if (!sec) return null;
    return (
      <div
        key={sec.id}
        className="rounded-2xl border border-slate-200/90 bg-slate-50/45 p-3.5"
      >
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-3.5 w-1 rounded-full bg-[#0B4FD9]" />
            <span className="text-xs font-bold text-slate-900">
              {sec.id}. {sec.title}
            </span>
          </div>
          {sec.badge && (
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[9px] font-bold tracking-wider text-rose-700 ring-1 ring-rose-200">
              {sec.badge}
            </span>
          )}
        </div>
        <div className="space-y-1.5">
          {sec.questions.map((q) => {
            const ans = review.answers[q.id];
            const hasPills = ans?.pills && ans.pills.length > 0;
            const hasText = Boolean(ans?.text && ans.text.trim());
            return (
              <div
                key={q.id}
                className="grid grid-cols-12 gap-2 border-t border-slate-200/60 pt-1.5 text-[10.5px] leading-snug first:border-t-0 first:pt-0"
              >
                <div className="col-span-4 font-semibold text-slate-700">
                  {q.label}
                </div>
                <div className="col-span-8 text-slate-800">
                  {hasPills || hasText ? (
                    <>
                      {hasPills && (
                        <span className="font-semibold text-[#0B3B8C]">
                          {ans!.pills.join(" · ")}
                        </span>
                      )}
                      {hasPills && hasText && (
                        <span className="text-slate-400"> — </span>
                      )}
                      {hasText && (
                        <span className="text-slate-700">
                          {ans!.text.trim()}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="italic text-slate-400">
                      To be confirmed during sign-off
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="aeon-print-reset space-y-6">
      {/* Top Discovery Banner & Progress Card */}
      <div className="no-print rounded-3xl border border-slate-200/80 bg-white p-6 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B4FD9]">
              <ClipboardCheck className="h-3.5 w-3.5" />
              Client Discovery &amp; Scoping Checklist
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">
              Custom HRIS Requirements Questionnaire
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Click multiple pills or type manually under any question — exports
              directly into an AEON Liquid Glass Scoping Summary PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {clients.length > 1 && (
              <select
                value={client.id}
                onChange={(e) => onSelectClient(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name} — {c.client_name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => persistReview(review, false, true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              {savingState === "saving" ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-blue-600" />
              ) : (
                <Save className="h-3.5 w-3.5 text-slate-500" />
              )}
              <span>
                {savingState === "saving"
                  ? "Auto-Saving..."
                  : savingState === "saved"
                    ? "All Changes Saved"
                    : "Save Progress"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportToPdf}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0B4FD9] to-[#002B7A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? "Generating PDF..." : "Export to PDF"}
            </button>
          </div>
        </div>

        {/* Client Metadata & Progress Bar */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label-apple">Accepted Client Company</label>
            <input
              type="text"
              value={client.company_name}
              disabled
              className="input-apple bg-slate-50 font-semibold text-slate-800"
            />
          </div>
          <div>
            <label className="label-apple">Client Representative</label>
            <input
              type="text"
              value={review.representative_name}
              onChange={(e) =>
                scheduleAutoSave({
                  ...review,
                  representative_name: e.target.value,
                })
              }
              placeholder="e.g., Sarah Jenkins"
              className="input-apple"
            />
          </div>
          <div>
            <label className="label-apple">Reference #</label>
            <input
              type="text"
              value={review.reference_code}
              onChange={(e) =>
                scheduleAutoSave({
                  ...review,
                  reference_code: e.target.value,
                })
              }
              className="input-apple font-mono"
            />
          </div>
          <div>
            <label className="label-apple">Scoping Date</label>
            <input
              type="date"
              value={review.review_date}
              onChange={(e) =>
                scheduleAutoSave({
                  ...review,
                  review_date: e.target.value,
                })
              }
              className="input-apple"
            />
          </div>
        </div>

        {/* Pain Points & Target Outcomes Executive Context */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label className="label-apple">
              What the Client Is Currently Going Through (Pain Points &amp; Bottlenecks)
            </label>
            <textarea
              rows={2}
              value={review.current_pain_points}
              onChange={(e) =>
                scheduleAutoSave({
                  ...review,
                  current_pain_points: e.target.value,
                })
              }
              placeholder="e.g., Payroll takes 4 days in spreadsheets every month; shift overtime & leave balances frequently mismatch..."
              className="input-apple resize-y text-xs"
            />
          </div>
          <div>
            <label className="label-apple">
              What the Client Actually Wants (Core Vision &amp; Non-Negotiables)
            </label>
            <textarea
              rows={2}
              value={review.primary_goals}
              onChange={(e) =>
                scheduleAutoSave({
                  ...review,
                  primary_goals: e.target.value,
                })
              }
              placeholder="e.g., One unified white-label HR + Payroll platform under their brand with manager self-service & zero payroll surprises..."
              className="input-apple resize-y text-xs"
            />
          </div>
        </div>

        {/* Completion Progress Strip */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/70">
          <div className="flex items-center gap-2.5">
            <CheckCircle2
              className={`h-4 w-4 ${
                answeredCount >= TOTAL_QUESTION_COUNT
                  ? "text-emerald-600"
                  : "text-[#0B4FD9]"
              }`}
            />
            <span className="text-xs font-semibold text-slate-800">
              {answeredCount} of {TOTAL_QUESTION_COUNT} Requirements Scoped (
              {progressPct}%)
            </span>
          </div>
          <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-slate-200/80">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                answeredCount >= TOTAL_QUESTION_COUNT
                  ? "bg-emerald-500"
                  : "bg-[#0B4FD9]"
              }`}
              style={{ width: `${Math.min(100, progressPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 7 Questionnaire Sections */}
      <div className="no-print space-y-5">
        {HRIS_QUESTIONNAIRE_SECTIONS.map((section) => {
          const secAnswered = section.questions.filter((q) => {
            const a = review.answers[q.id];
            return (
              a &&
              ((a.pills && a.pills.length > 0) ||
                (a.text || "").trim().length > 0 ||
                a.checked)
            );
          }).length;

          return (
            <section
              key={section.id}
              className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-card"
            >
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-blue-50 text-xs font-bold text-[#0B4FD9] ring-1 ring-blue-200/70">
                    {section.id}
                  </span>
                  <h2 className="text-base font-bold tracking-tight text-slate-900">
                    {section.title}
                  </h2>
                  {section.badge && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700 ring-1 ring-rose-200">
                      <AlertTriangle className="h-3 w-3" />
                      {section.badge}
                    </span>
                  )}
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  {secAnswered} / {section.questions.length} answered
                </span>
              </div>

              <div className="space-y-6">
                {section.questions.map((q) => {
                  const ans = review.answers[q.id] || {
                    pills: [],
                    text: "",
                    checked: false,
                  };
                  const isAnswered =
                    ans.pills.length > 0 ||
                    ans.text.trim().length > 0 ||
                    ans.checked;

                  return (
                    <div
                      key={q.id}
                      className={`rounded-2xl border p-4 transition ${
                        isAnswered
                          ? "border-blue-200/80 bg-blue-50/20"
                          : "border-slate-200/70 bg-slate-50/40"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => toggleQuestionChecked(q.id)}
                          aria-label={`Mark ${q.label} complete`}
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                            isAnswered
                              ? "border-[#0B4FD9] bg-[#0B4FD9] text-white"
                              : "border-slate-300 bg-white hover:border-blue-400"
                          }`}
                        >
                          {isAnswered && <Check className="h-3.5 w-3.5" />}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="text-sm leading-snug text-slate-900">
                            <strong className="font-bold">{q.label}:</strong>{" "}
                            <span className="text-slate-700">{q.prompt}</span>
                          </div>

                          {q.subPrompts && q.subPrompts.length > 0 && (
                            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-slate-500">
                              {q.subPrompts.map((sp, idx) => (
                                <li key={idx}>{sp}</li>
                              ))}
                            </ul>
                          )}

                          {/* Multi-Select Answer Pills */}
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {q.pills.map((pill) => {
                              const selected = ans.pills.includes(pill);
                              return (
                                <button
                                  key={pill}
                                  type="button"
                                  onClick={() => togglePill(q.id, pill)}
                                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                                    selected
                                      ? "bg-[#0B4FD9] text-white shadow-sm ring-1 ring-[#0B3B8C]"
                                      : "bg-white text-slate-700 ring-1 ring-slate-200/90 hover:bg-blue-50/70 hover:text-[#0B3B8C] hover:ring-blue-200"
                                  }`}
                                >
                                  {selected && <Check className="h-3 w-3" />}
                                  <span>{pill}</span>
                                </button>
                              );
                            })}
                          </div>

                          {/* Manual Text Input */}
                          <div className="mt-3">
                            <textarea
                              rows={2}
                              value={ans.text}
                              onChange={(e) =>
                                updateQuestionText(q.id, e.target.value)
                              }
                              placeholder={q.placeholder}
                              className="w-full rounded-xl border border-slate-200/90 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 shadow-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}

        {/* Discovery Tip Banner (Exact match to Questionnaire Page 2) */}
        <div className="rounded-2xl border-l-4 border-[#0B4FD9] bg-blue-50/70 px-5 py-4 text-xs leading-relaxed text-slate-700 ring-1 ring-blue-100">
          <strong className="font-bold text-slate-900">Discovery Tip:</strong>{" "}
          Always get written sign-off on <strong>Payroll rules</strong>,{" "}
          <strong>Leave math</strong>, and{" "}
          <strong>Biometric hardware models</strong> first—those three areas
          drive 80% of surprises and rework in custom HRIS projects.
        </div>

        {/* Bottom Export to PDF Action Card */}
        <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-blue-200/80 bg-gradient-to-r from-white via-blue-50/40 to-white p-6 shadow-card sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0B4FD9] to-[#002B7A] text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Ready to Export Client Discovery &amp; Scoping Summary?
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Synthesizes all {answeredCount} answered items into an{" "}
                <strong>AEON Liquid Glass PDF</strong> covering what{" "}
                <strong>{client.company_name}</strong> is going through, what
                they want built, and written sign-off blocks.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowPdfPreview((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              {showPdfPreview ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
              <span>{showPdfPreview ? "Hide A4 Preview" : "Preview A4 PDF"}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintVectorPdf}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" />
              <span>Print / Vector PDF</span>
            </button>

            <button
              type="button"
              onClick={handleExportToPdf}
              disabled={exporting}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0B4FD9] to-[#002B7A] px-5 py-2.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              <span>{exporting ? "Exporting PDF..." : "Export to PDF"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* EXACT A4 LIQUID GLASS PDF RENDERER (Live Preview + Offscreen Capture)   */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <div
        className={
          showPdfPreview
            ? "aeon-print-reset space-y-3"
            : "pointer-events-none fixed -left-[9999px] top-0 opacity-100"
        }
      >
        {showPdfPreview && (
          <div className="no-print mx-auto flex w-[794px] items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-500">
              Live A4 Scoping Report Preview ({totalPages} pages · 210 × 297 mm)
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0B4FD9]">
              <FileCheck2 className="h-3 w-3" />
              AEON Liquid Glass · NDA Format
            </span>
          </div>
        )}

        <div className="aeon-print-reset overflow-x-auto pb-6">
          <div
            ref={pdfPagesRef}
            className="aeon-print-reset mx-auto flex w-[794px] flex-col gap-8"
          >
            {/* PAGE 1: LIQUID GLASS COVER (EXACT NDA COVER FORMAT) */}
            <div
              className="aeon-pdf-page flex flex-col justify-between rounded-[24px] border border-slate-200/90 p-12 shadow-xl"
              style={{
                background:
                  "linear-gradient(145deg, #F7FAFF 0%, #EAF2FF 45%, #F8FBFF 75%, #FFFFFF 100%)",
              }}
            >
              <div
                className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, rgba(11,79,217,0.22) 0%, rgba(11,79,217,0.06) 45%, rgba(255,255,255,0) 72%)",
                }}
              />
              <div
                className="pointer-events-none absolute -bottom-28 -left-24 h-[400px] w-[400px] rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, rgba(0,43,122,0.16) 0%, rgba(37,99,235,0.06) 45%, rgba(255,255,255,0) 72%)",
                }}
              />

              {/* Top Frosted Brand Bar */}
              <div
                className="relative z-10 flex items-center justify-between rounded-2xl px-6 py-4"
                style={{
                  background: "rgba(255, 255, 255, 0.76)",
                  border: "1.5px solid rgba(255, 255, 255, 0.96)",
                  boxShadow: "0 8px 30px rgba(11, 59, 140, 0.07)",
                }}
              >
                <AeonLogoMark heightClass="h-9" tmSize="text-[11px]" />
                <span className="rounded-full bg-[#0B4FD9] px-4 py-1.5 text-[10px] font-bold tracking-[0.16em] text-white shadow-sm">
                  CLIENT DISCOVERY &amp; SCOPING SUMMARY
                </span>
              </div>

              {/* Center Hero Liquid Glass Card */}
              <div
                className="relative z-10 my-auto rounded-[32px] p-10"
                style={{
                  background: "rgba(255, 255, 255, 0.78)",
                  border: "1.5px solid rgba(255, 255, 255, 0.96)",
                  boxShadow: "0 24px 60px rgba(11, 59, 140, 0.10)",
                }}
              >
                <div className="inline-flex items-center gap-2 rounded-full bg-blue-50/90 px-3.5 py-1 text-[11px] font-semibold tracking-wider text-[#0B4FD9] ring-1 ring-blue-200/70">
                  <span>PREPARED EXCLUSIVELY FOR</span>
                </div>

                <div className="mt-4 text-4xl font-bold tracking-tight text-slate-950">
                  {client.company_name}
                </div>

                <div className="mt-3 h-1 w-20 rounded-full bg-gradient-to-r from-[#0B4FD9] to-[#38BDF8]" />

                <h2 className="mt-5 text-2xl font-semibold leading-snug text-slate-800">
                  Custom HRIS Requirements &amp; Architecture Discovery Report
                </h2>

                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  Attention:{" "}
                  <strong className="text-slate-900">
                    {review.representative_name || client.client_name}
                  </strong>
                  {client.client_email ? ` · ${client.client_email}` : ""}
                </p>

                <div className="mt-8 grid grid-cols-3 gap-4">
                  <div
                    className="rounded-2xl p-4"
                    style={{
                      background: "rgba(248, 251, 255, 0.88)",
                      border: "1px solid rgba(191, 219, 254, 0.85)",
                    }}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Reference
                    </div>
                    <div className="mt-1 font-mono text-xs font-bold text-slate-900">
                      {review.reference_code}
                    </div>
                  </div>

                  <div
                    className="rounded-2xl p-4"
                    style={{
                      background: "rgba(248, 251, 255, 0.88)",
                      border: "1px solid rgba(191, 219, 254, 0.85)",
                    }}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Date Issued
                    </div>
                    <div className="mt-1 text-xs font-bold text-slate-900">
                      {formatReadableDate(review.review_date)}
                    </div>
                  </div>

                  <div
                    className="rounded-2xl p-4"
                    style={{
                      background:
                        "linear-gradient(135deg, rgba(11,79,217,0.10), rgba(56,189,248,0.08))",
                      border: "1px solid rgba(147, 197, 253, 0.9)",
                    }}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#0B4FD9]">
                      Rollout &amp; Scope
                    </div>
                    <div className="mt-1 text-xs font-bold text-[#002B7A]">
                      {synthesis.rolloutBadge} ({answeredCount}/
                      {TOTAL_QUESTION_COUNT} Items)
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Frosted Official Footer */}
              <div
                className="relative z-10 flex items-center justify-between rounded-2xl px-6 py-4"
                style={{
                  background: "rgba(255, 255, 255, 0.76)",
                  border: "1.5px solid rgba(255, 255, 255, 0.95)",
                  boxShadow: "0 8px 24px rgba(11, 59, 140, 0.06)",
                }}
              >
                <div>
                  <div className="text-xs font-bold tracking-tight text-slate-900">
                    AEON NIRVANA™
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Government of India MSME · {udyamNumber} · {officialEmail}
                  </div>
                </div>
                <div className="text-right text-[10px] font-medium text-slate-500">
                  <div>review-portal.aeonnirvana.com</div>
                  <div>Confidential · Page 1 of {totalPages}</div>
                </div>
              </div>
            </div>

            {/* PAGE 2: EXECUTIVE SYNTHESIS (WHAT THEY ARE GOING THROUGH & WHAT THEY WANT) */}
            <div className="aeon-pdf-page flex flex-col rounded-[24px] border border-slate-200/90 bg-white p-9 shadow-xl">
              <PdfPageHeader sectionTitle="Executive Discovery Synthesis" />

              <div className="mt-5 space-y-4">
                {/* Party A / Party B Card (Exact NDA Page 2 Card) */}
                <div
                  className="grid grid-cols-2 gap-4 rounded-2xl p-4"
                  style={{
                    background:
                      "linear-gradient(135deg, #F8FBFF 0%, #EEF4FF 100%)",
                    border: "1px solid #DBEAFE",
                  }}
                >
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#0B4FD9]">
                      PARTY A (ARCHITECTURE &amp; BUILD PARTNER)
                    </div>
                    <div className="mt-1 text-sm font-bold text-slate-900">
                      AEON NIRVANA™
                    </div>
                    <div className="mt-0.5 text-[10.5px] leading-4 text-slate-600">
                      {registeredAddress}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-600">
                      MSME: <strong>{udyamNumber}</strong> · {officialEmail}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#0B4FD9]">
                      PARTY B (CLIENT ORGANIZATION)
                    </div>
                    <div className="mt-1 text-sm font-bold text-slate-900">
                      {client.company_name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-700">
                      Representative:{" "}
                      <strong>
                        {review.representative_name || client.client_name}
                      </strong>
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-600">
                      Base Solution: <strong>{client.demo_app_sent}</strong> ·
                      Scoping Date:{" "}
                      <strong>{formatReadableDate(review.review_date)}</strong>
                    </div>
                  </div>
                </div>

                {/* 1. What the Client Is Going Through */}
                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-900">
                    <span className="h-4 w-1 rounded-full bg-[#0B4FD9]" />
                    1. Current Operational Reality — What {client.company_name}{" "}
                    Is Going Through
                  </h3>
                  <ul className="space-y-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3.5 text-[11px] leading-relaxed text-slate-700">
                    {synthesis.whatClientIsGoingThrough.slice(0, 5).map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0B4FD9]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 2. What the Client Actually Wants Built */}
                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-900">
                    <span className="h-4 w-1 rounded-full bg-[#0B4FD9]" />
                    2. Target System Blueprint — What {client.company_name} Wants
                    Built
                  </h3>
                  <ul className="space-y-1.5 rounded-2xl border border-blue-100 bg-blue-50/35 p-3.5 text-[11px] leading-relaxed text-slate-800">
                    {synthesis.whatClientActuallyWants.slice(0, 6).map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0B4FD9]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 3. High-Risk Discovery Lockdowns */}
                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-900">
                    <span className="h-4 w-1 rounded-full bg-[#0B4FD9]" />
                    3. Critical Architecture Sign-Off Lockdowns (80% Risk
                    Drivers)
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl border border-rose-200/80 bg-rose-50/40 p-3">
                      <div className="text-[9.5px] font-bold uppercase tracking-wider text-rose-700">
                        Payroll &amp; Statutory Rules
                      </div>
                      <p className="mt-1 text-[10.5px] leading-snug text-slate-700">
                        {synthesis.criticalSignOffLockdowns.payroll}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-3">
                      <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#0B4FD9]">
                        Leave Math &amp; Accruals
                      </div>
                      <p className="mt-1 text-[10.5px] leading-snug text-slate-700">
                        {synthesis.criticalSignOffLockdowns.leaveMath}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3">
                      <div className="text-[9.5px] font-bold uppercase tracking-wider text-indigo-700">
                        Attendance &amp; Hardware
                      </div>
                      <p className="mt-1 text-[10.5px] leading-snug text-slate-700">
                        {synthesis.criticalSignOffLockdowns.biometrics}
                      </p>
                    </div>
                  </div>
                </div>

                {synthesis.rbacAndPortalsNote && (
                  <div className="rounded-2xl border border-amber-200/80 bg-amber-50/45 px-4 py-2.5 text-[10.5px] text-slate-800">
                    <strong className="font-bold text-amber-900">
                      Mapped Org Hierarchy &amp; Login Portals:
                    </strong>{" "}
                    {synthesis.rbacAndPortalsNote}
                  </div>
                )}
              </div>

              <PdfPageFooter current={2} />
            </div>

            {/* PAGE 3: SCOPED REQUIREMENTS (SECTIONS 1 – 4) */}
            <div className="aeon-pdf-page flex flex-col rounded-[24px] border border-slate-200/90 bg-white p-9 shadow-xl">
              <PdfPageHeader sectionTitle="Scoped Functional Requirements (Sections 1 – 4)" />
              <div className="mt-4 space-y-3">
                {renderPdfSectionBlock(1)}
                {renderPdfSectionBlock(2)}
                {renderPdfSectionBlock(3)}
                {renderPdfSectionBlock(4)}
              </div>
              <PdfPageFooter current={3} />
            </div>

            {/* PAGE 4: SCOPED REQUIREMENTS (SECTIONS 5 – 7) & DUAL SIGN-OFF */}
            <div className="aeon-pdf-page flex flex-col rounded-[24px] border border-slate-200/90 bg-white p-9 shadow-xl">
              <PdfPageHeader sectionTitle="Payroll, Assets, Security & Scope Sign-Off" />
              <div className="mt-4 space-y-3">
                {renderPdfSectionBlock(5)}
                {renderPdfSectionBlock(6)}
                {renderPdfSectionBlock(7)}

                {/* Dual Signature Cards (Exact NDA Page 2 Sign-Off Style) */}
                <div className="pt-2">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-slate-200/90 bg-slate-50/40 p-4">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        FOR AEON NIRVANA™
                      </div>
                      <div className="mt-7 border-b border-slate-200" />
                      <div className="mt-2 text-xs font-bold text-slate-900">
                        {founderName}
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        Founder &amp; Proprietor, AEON NIRVANA™
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200/90 bg-slate-50/40 p-4">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        FOR {client.company_name.toUpperCase()}
                      </div>
                      <div className="mt-7 border-b border-slate-200" />
                      <div className="mt-2 text-xs font-bold text-slate-900">
                        {review.representative_name || client.client_name}
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        Authorized Signatory · Date: _____________
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <PdfPageFooter current={4} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
