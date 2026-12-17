import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  ExternalLink,
  FileText,
  GitBranch,
  Link2,
  RefreshCw,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { ClientRecord } from "../types";
import { formatShortDate, formatUsd } from "../utils";
import { PdfPreviewModal } from "./PdfPreviewModal";

interface AcceptedClientsPageProps {
  clients: ClientRecord[];
  selectedClientId: number | null;
  syncSource: string;
  lastSyncedAt: string | null;
  outreachPortalUrl: string;
  isSyncing: boolean;
  onSyncNow: () => void;
  onSelectClient: (clientId: number, navigateTo?: "review" | "tree" | "pdf_studio") => void;
}

type FilterMode = "all" | "needs_review" | "review_done" | "tree_mapped";

export const AcceptedClientsPage: React.FC<AcceptedClientsPageProps> = ({
  clients,
  selectedClientId,
  syncSource,
  lastSyncedAt,
  outreachPortalUrl,
  isSyncing,
  onSyncNow,
  onSelectClient,
}) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [previewClient, setPreviewClient] = useState<ClientRecord | null>(null);

  const stats = useMemo(() => {
    const total = clients.length;
    const reviewStarted = clients.filter(
      (c) => c.review_summary.answered_count > 0
    ).length;
    const reviewCompleted = clients.filter(
      (c) =>
        c.review_summary.status === "completed" ||
        c.review_summary.answered_count >= c.review_summary.total_questions
    ).length;
    const treeMapped = clients.filter(
      (c) => c.tree_summary.role_count > 0
    ).length;
    const totalValue = clients.reduce(
      (sum, c) => sum + (c.deal_value_usd || 0),
      0
    );
    return {
      total,
      reviewStarted,
      reviewCompleted,
      treeMapped,
      totalValue,
    };
  }, [clients]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter((c) => {
      if (filter === "needs_review" && c.review_summary.answered_count > 0) {
        return false;
      }
      if (
        filter === "review_done" &&
        c.review_summary.status !== "completed" &&
        c.review_summary.answered_count < c.review_summary.total_questions
      ) {
        return false;
      }
      if (filter === "tree_mapped" && c.tree_summary.role_count === 0) {
        return false;
      }
      if (!q) return true;
      return (
        c.company_name.toLowerCase().includes(q) ||
        c.client_name.toLowerCase().includes(q) ||
        c.client_email.toLowerCase().includes(q) ||
        (c.batch_name || "").toLowerCase().includes(q) ||
        c.demo_app_sent.toLowerCase().includes(q) ||
        c.plan_scope.toLowerCase().includes(q)
      );
    });
  }, [clients, query, filter]);

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards — exact Outreach Tracker style */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Accepted Clients</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {stats.total}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Synced from Outreach Portal
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Reviews Started</span>
            <ClipboardCheck className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-blue-700">
            {stats.reviewStarted}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {Math.max(0, stats.total - stats.reviewStarted)} awaiting discovery
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Reviews Completed</span>
            <Sparkles className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-indigo-700">
            {stats.reviewCompleted}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            26-question HRIS scope locked
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Company Trees Mapped</span>
            <GitBranch className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-amber-600">
            {stats.treeMapped}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            RBAC &amp; login portals scoped
          </div>
        </div>

        <div className="col-span-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card sm:col-span-1">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Accepted Deal Value</span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-emerald-700">
            {formatUsd(stats.totalValue)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Active custom app builds
          </div>
        </div>
      </div>

      {/* Main Client Selection Card */}
      <div className="rounded-3xl border border-slate-200/80 bg-white shadow-card">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search accepted company, client, email, demo app..."
              className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 py-2 pl-10 pr-4 text-xs text-slate-900 placeholder-slate-400 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-[11px] font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200/70">
              <Link2 className="h-3.5 w-3.5 text-emerald-600" />
              Connected to Outreach Portal
              {syncSource ? ` (${syncSource.split(" ")[0]})` : ""}
            </span>

            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin text-blue-600" : ""}`}
              />
              {isSyncing ? "Syncing..." : "Sync Accepted"}
            </button>

            {outreachPortalUrl && (
              <a
                href={outreachPortalUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
              >
                <span>Open Outreach Portal</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "All Accepted", count: clients.length },
                {
                  id: "needs_review",
                  label: "Awaiting Review",
                  count: clients.filter((c) => c.review_summary.answered_count === 0)
                    .length,
                },
                {
                  id: "review_done",
                  label: "Review Completed",
                  count: stats.reviewCompleted,
                },
                {
                  id: "tree_mapped",
                  label: "Company Tree Mapped",
                  count: stats.treeMapped,
                },
              ] as const
            ).map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-white text-slate-600"
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          {lastSyncedAt && (
            <span className="text-[11px] text-slate-400">
              Status changes happen in Outreach Tracker · Last synced{" "}
              {new Date(lastSyncedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
        </div>

        {/* Table or Empty State */}
        {clients.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/60">
              <Users className="h-7 w-7" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              No Accepted Clients Yet
            </h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
              This portal automatically displays clients whose status is toggled to{" "}
              <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-200">
                Accepted
              </span>{" "}
              inside <strong>AEON Outreach &amp; Deal Tracker</strong>. Mark a deal as
              Accepted there, then click <strong>Sync Accepted</strong>.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onSyncNow}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`}
                />
                Sync Now
              </button>
              {outreachPortalUrl && (
                <a
                  href={outreachPortalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Go to Outreach Portal
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-slate-500">
            No accepted clients match your current search or filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Company &amp; Client</th>
                  <th className="px-4 py-3">Base Solution</th>
                  <th className="px-4 py-3">Deal &amp; Payment</th>
                  <th className="px-4 py-3">Review Questionnaire</th>
                  <th className="px-4 py-3">Company Tree &amp; RBAC</th>
                  <th className="px-4 py-3">Attached PDF</th>
                  <th className="px-6 py-3 text-right">Workspace Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map((client) => {
                  const isSelected = client.id === selectedClientId;
                  const rev = client.review_summary;
                  const tree = client.tree_summary;
                  const pct = Math.round(
                    (rev.answered_count / Math.max(1, rev.total_questions)) * 100
                  );

                  return (
                    <tr
                      key={client.id}
                      onClick={() => onSelectClient(client.id)}
                      className={`cursor-pointer transition ${
                        isSelected
                          ? "bg-blue-50/55 hover:bg-blue-50/80"
                          : "hover:bg-slate-50/80"
                      }`}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {client.company_name}
                          </span>
                          {client.batch_name && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                              {client.batch_name}
                            </span>
                          )}
                          {isSelected && (
                            <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          {client.client_name}
                        </div>
                        {client.client_email && (
                          <div className="text-[11px] text-slate-400">
                            {client.client_email}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200/60">
                          {client.demo_app_sent || "Custom Build"}
                        </span>
                        <div className="mt-1 text-[11px] text-slate-400">
                          Accepted · {formatShortDate(client.date_sent)}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="font-semibold text-slate-900">
                          {formatUsd(client.deal_value_usd)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {client.payment_status}
                          {client.plan_scope ? ` · ${client.plan_scope}` : ""}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              rev.status === "completed"
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                                : rev.answered_count > 0
                                  ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                                  : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {rev.answered_count}/{rev.total_questions} Scoped ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all ${
                              rev.status === "completed"
                                ? "bg-emerald-500"
                                : "bg-blue-600"
                            }`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        {tree.role_count > 0 ? (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                              <GitBranch className="h-3 w-3" />
                              {tree.role_count} Roles · {tree.portal_count} Login{" "}
                              {tree.portal_count === 1 ? "Portal" : "Portals"}
                            </span>
                            <div className="mt-1 text-[11px] text-slate-400">
                              {tree.has_dotted_line
                                ? "Matrix / Dotted-Line RBAC"
                                : "Direct Hierarchy RBAC"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Not mapped yet
                          </span>
                        )}
                      </td>

                      <td
                        className="px-4 py-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {client.pdf_filename ? (
                          <button
                            type="button"
                            onClick={() => setPreviewClient(client)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/70 hover:bg-blue-100"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span className="max-w-[120px] truncate">
                              {client.pdf_original_name || "View PDF"}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>

                      <td
                        className="px-6 py-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectClient(client.id, "review")}
                            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
                          >
                            <span>Review</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectClient(client.id, "tree")}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            <GitBranch className="h-3.5 w-3.5" />
                            <span>Tree</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PdfPreviewModal
        client={previewClient}
        onClose={() => setPreviewClient(null)}
      />
    </div>
  );
};
