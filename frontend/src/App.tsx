import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GitBranch,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import { ClientRecord } from "./types";
import {
  AuthStatus,
  fetchAcceptedClients,
  fetchAuthStatus,
  syncAcceptedClients,
} from "./api";
import { AcceptedClientsPage } from "./components/AcceptedClientsPage";
import { ReviewPage } from "./components/ReviewPage";
import { CompanyTreePage } from "./components/CompanyTreePage";
import { PdfStudioPage } from "./components/PdfStudioPage";
import { CompanyProfilePage } from "./components/CompanyProfilePage";
import { LoginScreen } from "./components/LoginScreen";
import { SecurityBackupModal } from "./components/SecurityBackupModal";

export type ActiveTab =
  | "clients"
  | "review"
  | "tree"
  | "pdf_studio"
  | "profile";

interface ToastState {
  message: string;
  type: "success" | "error";
}

const SELECTED_CLIENT_STORAGE_KEY = "aeon_review_portal_selected_client_id";

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>("clients");
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [syncSource, setSyncSource] = useState<string>("");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [outreachPortalUrl, setOutreachPortalUrl] = useState<string>(
    "https://aeon-outreach.aeonnirvana.com"
  );
  const [selectedClientId, setSelectedClientId] = useState<number | null>(() => {
    try {
      const saved = window.localStorage.getItem(SELECTED_CLIENT_STORAGE_KEY);
      return saved ? Number(saved) : null;
    } catch {
      return null;
    }
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [splashStage, setSplashStage] = useState<"visible" | "fading" | "done">(
    "visible"
  );
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setToast({ message, type });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const applyClientsResponse = useCallback(
    (res: {
      clients: ClientRecord[];
      sync_source: string;
      last_synced_at: string | null;
      outreach_portal_url: string;
    }) => {
      setClients(res.clients);
      setSyncSource(res.sync_source);
      setLastSyncedAt(res.last_synced_at);
      if (res.outreach_portal_url) {
        setOutreachPortalUrl(res.outreach_portal_url);
      }
      if (res.clients.length > 0) {
        setSelectedClientId((prev) => {
          if (prev && res.clients.some((c) => c.id === prev)) return prev;
          const firstId = res.clients[0].id;
          try {
            window.localStorage.setItem(
              SELECTED_CLIENT_STORAGE_KEY,
              String(firstId)
            );
          } catch {
            // ignore
          }
          return firstId;
        });
      } else {
        setSelectedClientId(null);
      }
    },
    []
  );

  const loadAcceptedClients = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchAcceptedClients();
      applyClientsResponse(res);
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "Could not load accepted clients from Outreach Portal.",
        "error"
      );
    } finally {
      setIsLoading(false);
    }
  }, [applyClientsResponse, notify]);

  const handleSyncNow = useCallback(async () => {
    setIsSyncing(true);
    try {
      const res = await syncAcceptedClients();
      applyClientsResponse(res);
      notify(
        `Synced ${res.clients.length} accepted ${
          res.clients.length === 1 ? "client" : "clients"
        } from Outreach Portal.`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Sync failed.",
        "error"
      );
    } finally {
      setIsSyncing(false);
    }
  }, [applyClientsResponse, notify]);

  const checkAuth = useCallback(async () => {
    setAuthChecking(true);
    try {
      const status = await fetchAuthStatus();
      setAuthStatus(status);
      if (status.outreach_portal_url) {
        setOutreachPortalUrl(status.outreach_portal_url);
      }
    } catch {
      setAuthStatus({
        needs_setup: false,
        authenticated: false,
        email: "aeon@aeonnirvana.com",
        db_engine: "SQLite",
        storage_engine: "Cloud Storage (S3)",
      });
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
    const onAuthReq = () => checkAuth();
    window.addEventListener("review-portal-auth-required", onAuthReq);
    return () =>
      window.removeEventListener("review-portal-auth-required", onAuthReq);
  }, [checkAuth]);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setSplashStage("fading"), 950);
    const doneTimer = window.setTimeout(() => setSplashStage("done"), 1450);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  useEffect(() => {
    if (authStatus?.authenticated) {
      loadAcceptedClients();
    }
  }, [authStatus?.authenticated, loadAcceptedClients]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  const handleSelectClient = useCallback(
    (clientId: number, navigateTo?: "review" | "tree" | "pdf_studio") => {
      setSelectedClientId(clientId);
      try {
        window.localStorage.setItem(
          SELECTED_CLIENT_STORAGE_KEY,
          String(clientId)
        );
      } catch {
        // ignore
      }
      if (navigateTo) {
        setActiveTab(navigateTo);
      }
    },
    []
  );

  const handleClientUpdated = useCallback((updated: ClientRecord) => {
    setClients((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
  }, []);

  const refreshSummariesSilently = useCallback(async () => {
    try {
      const res = await fetchAcceptedClients();
      applyClientsResponse(res);
    } catch {
      // ignore silent refresh errors
    }
  }, [applyClientsResponse]);

  const splashOverlay =
    splashStage !== "done" ? (
      <div
        onClick={() => setSplashStage("done")}
        className={`fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center transition-opacity duration-500 ${
          splashStage === "fading" && !authChecking
            ? "pointer-events-none opacity-0"
            : "opacity-100"
        }`}
        style={{
          background:
            "radial-gradient(circle at 50% 42%, #F4F5F7 0%, #E7E9ED 65%, #DCE0E6 100%)",
        }}
      >
        <div className="aeon-splash-enter flex flex-col items-center px-6">
          <div className="overflow-hidden rounded-3xl shadow-[0_24px_70px_rgba(15,23,42,0.12)] ring-1 ring-white/80">
            <img
              src="/aeon-splash.png"
              alt="AEON NIRVANA"
              className="h-auto w-[min(86vw,560px)] object-cover"
            />
          </div>
          <div className="mt-5 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
            <span>AEON NIRVANA™</span>
            <span className="text-slate-300">·</span>
            <span className="font-medium normal-case tracking-normal text-slate-400">
              Client Review Portal
            </span>
          </div>
        </div>
      </div>
    ) : null;

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F5F7]">
        {splashOverlay}
      </div>
    );
  }

  if (!authStatus?.authenticated) {
    return (
      <>
        {splashOverlay}
        <LoginScreen
          needsSetup={Boolean(authStatus?.needs_setup)}
          email={authStatus?.email || "aeon@aeonnirvana.com"}
          dbEngine={authStatus?.db_engine || "SQLite"}
          storageEngine={authStatus?.storage_engine || "Cloud Storage (S3)"}
          onAuthenticated={() => {
            checkAuth();
          }}
        />
      </>
    );
  }

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    badge?: number | string;
  }[] = [
    {
      id: "clients",
      label: "Accepted Clients",
      icon: <Users className="h-3.5 w-3.5" />,
      badge: clients.length,
    },
    {
      id: "review",
      label: "Review",
      icon: <ClipboardCheck className="h-3.5 w-3.5" />,
      badge: selectedClient
        ? `${selectedClient.review_summary.answered_count}/${selectedClient.review_summary.total_questions}`
        : undefined,
    },
    {
      id: "tree",
      label: "Company Tree",
      icon: <GitBranch className="h-3.5 w-3.5" />,
      badge:
        selectedClient && selectedClient.tree_summary.portal_count > 0
          ? `${selectedClient.tree_summary.portal_count}P`
          : undefined,
    },
    {
      id: "pdf_studio",
      label: "PDF Studio",
      icon: <FileText className="h-3.5 w-3.5" />,
    },
    {
      id: "profile",
      label: "Company Profile",
      icon: <Building2 className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-slate-900">
      {splashOverlay}

      {/* Apple-minimal Glassmorphic Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="relative inline-flex shrink-0 items-start">
              <img
                src="/aeon-logo.png"
                alt="AEON"
                className="h-7 w-auto object-contain"
              />
              <span className="-ml-0.5 mt-0.5 text-[8px] font-bold tracking-tight text-blue-900">
                ™
              </span>
            </div>
            <div className="hidden h-6 w-px bg-slate-200 sm:block" />
            <div>
              <span className="block text-sm font-semibold tracking-tight text-slate-900">
                Client Review Portal
              </span>
              <span className="hidden text-[11px] text-slate-400 sm:block">
                AEON NIRVANA™ · review-portal.aeonnirvana.com
              </span>
            </div>

            {/* Active Client Quick Switcher Pill */}
            {clients.length > 0 && (
              <div className="hidden items-center gap-1.5 rounded-xl border border-blue-200/80 bg-blue-50/70 px-2.5 py-1 lg:flex">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="text-[11px] font-medium text-slate-500">
                  Client:
                </span>
                <select
                  value={selectedClientId ?? ""}
                  onChange={(e) => handleSelectClient(Number(e.target.value))}
                  className="max-w-[190px] cursor-pointer truncate bg-transparent text-xs font-semibold text-slate-900 outline-none"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company_name} ({c.client_name})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex max-w-full items-center gap-2">
            {/* 5-Tab Segmented Control */}
            <nav
              aria-label="Primary pages"
              className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-2xl bg-slate-100 p-1 ring-1 ring-inset ring-slate-200/70"
            >
              {navItems.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all ${
                      isActive
                        ? "bg-white font-semibold text-slate-900 shadow-sm ring-1 ring-slate-200/70"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {tab.badge !== undefined && (
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                          isActive
                            ? "bg-slate-900 text-white"
                            : "bg-slate-200/80 text-slate-700"
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => setShowSecurityModal(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200/80 transition hover:bg-emerald-100"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Security &amp; Backups</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`mx-auto px-4 py-6 sm:px-6 lg:px-8 ${
          activeTab === "tree" ? "max-w-[1600px]" : "max-w-[1440px]"
        }`}
      >
        {isLoading && clients.length === 0 && activeTab === "clients" ? (
          <div className="flex items-center justify-center rounded-3xl border border-slate-200/80 bg-white py-20 text-xs font-medium text-slate-500">
            Syncing accepted clients from AEON Outreach &amp; Deal Tracker...
          </div>
        ) : (
          <>
            {activeTab === "clients" && (
              <AcceptedClientsPage
                clients={clients}
                selectedClientId={selectedClientId}
                syncSource={syncSource}
                lastSyncedAt={lastSyncedAt}
                outreachPortalUrl={outreachPortalUrl}
                isSyncing={isSyncing}
                onSyncNow={handleSyncNow}
                onSelectClient={handleSelectClient}
              />
            )}

            {activeTab === "review" && (
              <ReviewPage
                client={selectedClient}
                clients={clients}
                onSelectClient={(id) => handleSelectClient(id)}
                onGoToClientsTab={() => setActiveTab("clients")}
                onReviewSaved={refreshSummariesSilently}
                onNotify={notify}
              />
            )}

            {activeTab === "tree" && (
              <CompanyTreePage
                client={selectedClient}
                clients={clients}
                onSelectClient={(id) => handleSelectClient(id)}
                onGoToClientsTab={() => setActiveTab("clients")}
                onTreeSaved={refreshSummariesSilently}
                onNotify={notify}
              />
            )}

            {activeTab === "pdf_studio" && (
              <PdfStudioPage
                clients={clients}
                activeClientId={selectedClientId}
                onClientUpdated={handleClientUpdated}
                onNotify={notify}
              />
            )}

            {activeTab === "profile" && (
              <CompanyProfilePage onNotify={notify} />
            )}
          </>
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-xl ring-1 ring-white/10">
          {toast.type === "error" ? (
            <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      <SecurityBackupModal
        isOpen={showSecurityModal}
        onClose={() => setShowSecurityModal(false)}
        onLoggedOut={() => {
          checkAuth();
        }}
        onNotify={notify}
      />
    </div>
  );
};
