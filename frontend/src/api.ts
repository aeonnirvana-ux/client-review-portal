import {
  ClientRecord,
  ClientReviewData,
  ClientTreeData,
  QuestionAnswer,
  TreeEdge,
  TreeNode,
} from "./types";

async function parseError(res: Response): Promise<string> {
  if (res.status === 401 && !res.url.includes("/api/auth/")) {
    window.dispatchEvent(new Event("review-portal-auth-required"));
  }
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail)) {
      return data.detail
        .map((item: { msg?: string }) => item.msg || "Validation error")
        .join(", ");
    }
  } catch {
    // ignore
  }
  return `Request failed (${res.status})`;
}

// ── Auth & Backup API ────────────────────────────────────────────────────────

export interface AuthStatus {
  needs_setup: boolean;
  authenticated: boolean;
  email: string;
  db_engine: string;
  storage_engine: string;
  outreach_portal_url?: string;
}

export interface CloudBackupItem {
  key: string;
  size_bytes: number;
  last_modified: string;
}

export interface BackupStatus {
  db_engine: string;
  storage_engine: string;
  s3_enabled: boolean;
  last_backup_at: string | null;
  clients_count: number;
  reviews_count: number;
  trees_count: number;
  cloud_backups: CloudBackupItem[];
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  const res = await fetch("/api/auth/status");
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function setupPassword(
  password: string
): Promise<{ ok: boolean; authenticated: boolean; email: string }> {
  const res = await fetch("/api/auth/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function loginPassword(
  password: string
): Promise<{ ok: boolean; authenticated: boolean; email: string }> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function logoutSession(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" });
}

export async function logoutAllSessions(): Promise<void> {
  await fetch("/api/auth/logout-all", { method: "POST" });
}

export async function fetchBackupStatus(): Promise<BackupStatus> {
  const res = await fetch("/api/backup/status");
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function runCloudBackup(): Promise<{
  ok: boolean;
  backed_up_at: string;
  storage: string;
  key: string;
  size_bytes: number;
  counts: { accepted_clients: number; reviews: number; trees: number };
}> {
  const res = await fetch("/api/backup/run", { method: "POST" });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export function getDownloadBackupUrl(): string {
  return "/api/backup/download";
}

// ── Accepted Clients API ─────────────────────────────────────────────────────

export interface AcceptedClientsResponse {
  clients: ClientRecord[];
  sync_source: string;
  last_synced_at: string | null;
  outreach_portal_url: string;
}

export async function fetchAcceptedClients(): Promise<AcceptedClientsResponse> {
  const res = await fetch("/api/clients");
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function syncAcceptedClients(): Promise<AcceptedClientsResponse> {
  const res = await fetch("/api/clients/sync", { method: "POST" });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function uploadClientPdf(
  id: number,
  file: File
): Promise<ClientRecord> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`/api/clients/${id}/pdf`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export function getPdfPreviewUrl(
  id: number,
  cacheBust?: string | null
): string {
  const suffix = cacheBust ? `?v=${encodeURIComponent(cacheBust)}` : "";
  return `/api/clients/${id}/pdf${suffix}`;
}

export function getPdfDownloadUrl(id: number): string {
  return `/api/clients/${id}/pdf?download=1`;
}

// ── Client Discovery Review API ──────────────────────────────────────────────

export async function fetchClientReview(
  clientId: number
): Promise<ClientReviewData> {
  const res = await fetch(`/api/clients/${clientId}/review`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function saveClientReview(
  clientId: number,
  payload: {
    reference_code: string;
    review_date: string;
    representative_name: string;
    representative_role: string;
    current_pain_points: string;
    primary_goals: string;
    answers: Record<string, QuestionAnswer>;
    answered_count: number;
    total_questions: number;
    status: string;
    mark_exported?: boolean;
  }
): Promise<ClientReviewData> {
  const res = await fetch(`/api/clients/${clientId}/review`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

// ── Company Tree Studio API ──────────────────────────────────────────────────

export async function fetchClientTree(
  clientId: number
): Promise<ClientTreeData> {
  const res = await fetch(`/api/clients/${clientId}/tree`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function saveClientTree(
  clientId: number,
  payload: {
    nodes: TreeNode[];
    edges: TreeEdge[];
    notes: string;
  }
): Promise<ClientTreeData> {
  const res = await fetch(`/api/clients/${clientId}/tree`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

// ── Company Profile API (1:1 Compatible with CompanyProfilePage.tsx) ─────────

export interface NicCodeItem {
  nic2: string;
  nic4: string;
  nic5: string;
  activity: string;
}

export interface CompanyProfileData {
  enterprise_name: string;
  udyam_number: string;
  enterprise_type: string;
  classification_year: string;
  classification_date: string;
  organisation_type: string;
  major_activity: string;
  owner_name: string;
  pan: string;
  gstin: string;
  social_category: string;
  gender: string;
  specially_abled: string;
  date_of_incorporation: string;
  date_of_commencement: string;
  date_of_registration: string;
  unit_name: string;
  address_flat: string;
  address_building: string;
  address_block: string;
  address_road: string;
  address_city: string;
  address_district: string;
  address_state: string;
  address_pin: string;
  mobile: string;
  email: string;
  bank_name: string;
  bank_ifsc: string;
  bank_account: string;
  employees_male: number;
  employees_female: number;
  employees_other: number;
  dic: string;
  msme_dfo: string;
  nic_codes: NicCodeItem[];
  notes: string;
}

export interface CompanyProfileResponse {
  profile: CompanyProfileData;
  certificate: {
    has_file: boolean;
    original_name: string | null;
    uploaded_at: string | null;
  };
}

export async function fetchCompanyProfile(): Promise<CompanyProfileResponse> {
  const res = await fetch("/api/company-profile");
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function saveCompanyProfile(
  profile: CompanyProfileData
): Promise<CompanyProfileResponse> {
  const res = await fetch("/api/company-profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function uploadCompanyCertificate(
  file: File
): Promise<CompanyProfileResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/company-profile/certificate", {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function deleteCompanyCertificate(): Promise<CompanyProfileResponse> {
  const res = await fetch("/api/company-profile/certificate", {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export function getCompanyCertificateUrl(download = false): string {
  return download
    ? "/api/company-profile/certificate?download=1"
    : "/api/company-profile/certificate";
}
