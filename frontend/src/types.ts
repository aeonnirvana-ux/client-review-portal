export const PAYMENT_STATUS_OPTIONS = [
  "Unpaid",
  "Deposit Paid",
  "Partially Paid",
  "Paid in Full",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUS_OPTIONS)[number];

export interface ClientReviewSummary {
  answered_count: number;
  total_questions: number;
  status: "not_started" | "in_progress" | "completed";
  reference_code: string;
  last_exported_at: string | null;
  updated_at: string | null;
}

export interface ClientTreeSummary {
  role_count: number;
  portal_count: number;
  portals: string[];
  has_dotted_line: boolean;
  updated_at: string | null;
}

export interface ClientRecord {
  id: number;
  client_id: number;
  client_name: string;
  client_email: string;
  cc_email: string;
  company_name: string;
  demo_app_sent: string;
  date_sent: string;
  status: "Accepted";
  notes: string;
  plan_scope: string;
  deal_value_usd: number | null;
  payment_split: string;
  monthly_retainer_usd: number | null;
  payment_status: PaymentStatus;
  pdf_filename: string | null;
  pdf_original_name: string | null;
  pdf_uploaded_at: string | null;
  batch_name: string | null;
  channel: string;
  linkedin_url: string;
  created_at: string;
  updated_at: string;
  review_summary: ClientReviewSummary;
  tree_summary: ClientTreeSummary;
}

export interface QuestionAnswer {
  pills: string[];
  text: string;
  checked: boolean;
}

export interface ClientReviewData {
  client_id: number;
  reference_code: string;
  review_date: string;
  representative_name: string;
  representative_role: string;
  current_pain_points: string;
  primary_goals: string;
  answers: Record<string, QuestionAnswer>;
  answered_count: number;
  total_questions: number;
  status: "not_started" | "in_progress" | "completed";
  last_exported_at: string | null;
  updated_at: string | null;
}

export type PortalColorKey =
  | "blue"
  | "indigo"
  | "emerald"
  | "amber"
  | "violet"
  | "rose"
  | "slate";

export interface TreeNode {
  id: string;
  title: string;
  subtitle: string;
  portal: string;
  portalColor: PortalColorKey;
  headcount: string;
  permissions: string[];
  x: number;
  y: number;
}

export type ConnectorType = "direct" | "dotted" | "approval";

export interface TreeEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  connectorType: ConnectorType;
  label: string;
}

export interface ClientTreeData {
  client_id: number;
  nodes: TreeNode[];
  edges: TreeEdge[];
  notes: string;
  role_count: number;
  portal_count: number;
  portals: string[];
  has_dotted_line: boolean;
  updated_at: string | null;
}
