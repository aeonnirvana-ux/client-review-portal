import React, { useEffect, useState } from "react";
import {
  Cloud,
  Database,
  Download,
  HardDrive,
  LogOut,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  BackupStatus,
  fetchBackupStatus,
  getDownloadBackupUrl,
  logoutAllSessions,
  logoutSession,
  runCloudBackup,
} from "../api";

interface SecurityBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoggedOut: () => void;
  onNotify: (message: string, type?: "success" | "error") => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatWhen(iso: string | null): string {
  if (!iso) return "Not yet run";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export const SecurityBackupModal: React.FC<SecurityBackupModalProps> = ({
  isOpen,
  onClose,
  onLoggedOut,
  onNotify,
}) => {
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const data = await fetchBackupStatus();
      setStatus(data);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Could not load backup status.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadStatus();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCloudBackupNow = async () => {
    setBackingUp(true);
    try {
      const res = await runCloudBackup();
      onNotify(
        `Backup saved (${res.counts.reviews} reviews, ${res.counts.trees} trees · ${formatBytes(res.size_bytes)})`,
        "success"
      );
      await loadStatus();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Cloud backup failed.",
        "error"
      );
    } finally {
      setBackingUp(false);
    }
  };

  const handleLogout = async () => {
    await logoutSession();
    onClose();
    onLoggedOut();
  };

  const handleLogoutAll = async () => {
    if (
      !window.confirm(
        "Log out from ALL devices (this computer, phone, and any other browsers)?"
      )
    ) {
      return;
    }
    await logoutAllSessions();
    onClose();
    onLoggedOut();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Security, Storage & Backups
              </h2>
              <p className="text-xs text-slate-500">
                review-portal.aeonnirvana.com · 365-day session · Daily cloud backups
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <Database className="h-3.5 w-3.5 text-indigo-600" />
              Database Engine
            </div>
            <div className="text-sm font-semibold text-slate-900">
              {status ? status.db_engine : "Loading..."}
            </div>
            {status && (
              <div className="mt-0.5 text-[11px] text-slate-500">
                {status.clients_count} accepted · {status.reviews_count} reviews · {status.trees_count} trees
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <HardDrive className="h-3.5 w-3.5 text-emerald-600" />
              Cloud Vault Storage
            </div>
            <div className="text-sm font-semibold text-slate-900">
              {status ? status.storage_engine : "Loading..."}
            </div>
            {status && (
              <div className="mt-0.5 text-[11px] text-slate-500">
                Last backup: {formatWhen(status.last_backup_at)}
              </div>
            )}
          </div>
        </div>

        <div className="mb-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCloudBackupNow}
            disabled={backingUp || loading}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {backingUp ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Cloud className="h-3.5 w-3.5" />
            )}
            {backingUp ? "Running Backup..." : "Run Cloud Backup Now"}
          </button>
          <a
            href={getDownloadBackupUrl()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download JSON Snapshot
          </a>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Lock This Browser
          </button>
          <button
            type="button"
            onClick={handleLogoutAll}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
          >
            Sign Out All Devices
          </button>
        </div>
      </div>
    </div>
  );
};
