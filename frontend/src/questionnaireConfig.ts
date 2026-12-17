import { ClientReviewData, ClientTreeData, QuestionAnswer } from "./types";

export interface QuestionItemConfig {
  id: string;
  sectionId: number;
  label: string;
  prompt: string;
  subPrompts?: string[];
  pills: string[];
  placeholder: string;
}

export interface SectionConfig {
  id: number;
  title: string;
  badge?: string;
  questions: QuestionItemConfig[];
}

export const HRIS_QUESTIONNAIRE_SECTIONS: SectionConfig[] = [
  {
    id: 1,
    title: "Company Structure & Users",
    questions: [
      {
        id: "q1_headcount",
        sectionId: 1,
        label: "Headcount & Growth",
        prompt:
          "How many employees do you have today, and how many do you expect in 1–2 years?",
        pills: [
          "1–25 Employees",
          "25–100 Employees",
          "100–300 Employees",
          "300–1,000 Employees",
          "1,000+ Enterprise",
          "2x Growth in 1–2 Yrs",
          "Steady Headcount",
        ],
        placeholder:
          "e.g., 85 employees today across 2 teams, scaling to ~160 in 18 months...",
      },
      {
        id: "q1_locations",
        sectionId: 1,
        label: "Locations & Entities",
        prompt:
          "Single office, multi-branch, remote, or multiple legal entities/countries?",
        pills: [
          "Single Office",
          "Multi-Branch (Same Country)",
          "Fully Remote",
          "Hybrid Workforce",
          "Multiple Legal Entities",
          "Multi-Country Operations",
        ],
        placeholder:
          "e.g., HQ in Dallas + 2 regional branches, 1 US LLC + 1 India Pvt Ltd entity...",
      },
      {
        id: "q1_roles",
        sectionId: 1,
        label: "User Roles & Approvals",
        prompt:
          "Who needs access (Super Admin, HR, Finance, IT, Reporting Managers, Employees), and who approves what (leave, expenses, payroll, offboarding)?",
        pills: [
          "Super Admin",
          "HR Admin",
          "Finance / Payroll",
          "IT Admin",
          "Reporting Managers",
          "Employees (Self-Service)",
          "Contractors / Vendors",
        ],
        placeholder:
          "e.g., Managers approve leave & OT; Finance approves expenses & payroll; IT signs off asset return...",
      },
      {
        id: "q1_hierarchy",
        sectionId: 1,
        label: "Org Hierarchy",
        prompt:
          "Can an employee have dotted-line managers, or strictly one reporting manager?",
        pills: [
          "Strictly One Reporting Manager",
          "Dotted-Line / Matrix Managers",
          "Project-Based Approvers",
          "Department Head Escalation",
        ],
        placeholder:
          "e.g., Strictly one primary manager, with HR able to override when manager is on leave...",
      },
    ],
  },
  {
    id: 2,
    title: "Onboarding & Employee Records",
    questions: [
      {
        id: "q2_fields",
        sectionId: 2,
        label: "Required Fields & IDs",
        prompt:
          "What employee data and ID formats do you track (e.g., EMP-001, national IDs/SSN/Aadhaar/PAN, emergency contacts, bank details)?",
        pills: [
          "Auto Employee ID (EMP-001)",
          "US SSN / W-4",
          "India Aadhaar & PAN",
          "Bank / Routing Details",
          "Emergency Contacts",
          "Blood Group / Medical",
          "Education & Past Employment",
        ],
        placeholder:
          "e.g., Custom prefix NHR-001, SSN masked after entry, direct deposit routing + account numbers...",
      },
      {
        id: "q2_offers",
        sectionId: 2,
        label: "Offer Letters & Contracts",
        prompt:
          "Do you need custom offer letter/contract templates, digital signatures (e.g., DocuSign), or just PDF generation?",
        pills: [
          "Auto PDF Generation Only",
          "Custom Letter Templates",
          "In-App E-Signature",
          "DocuSign / Adobe Sign API",
          "Manual Signed Upload",
        ],
        placeholder:
          "e.g., 3 dynamic templates (Full-time, Hourly, Contractor) with in-app digital acceptance...",
      },
      {
        id: "q2_vault",
        sectionId: 2,
        label: "Document Vault",
        prompt:
          "What documents must be collected (IDs, tax forms, NDAs, certificates), who is allowed to view/download them, and what retention rules apply?",
        pills: [
          "Gov IDs / Passports",
          "Tax Forms (W-4 / I-9 / Form 16)",
          "Signed NDAs & Contracts",
          "Certifications / Licenses",
          "HR & Super Admin Only",
          "Employee Self-Upload",
          "Expiry Alerts Needed",
        ],
        placeholder:
          "e.g., Nursing/clinical licenses with 30-day expiry reminders; only HR & Compliance can download...",
      },
      {
        id: "q2_migration",
        sectionId: 2,
        label: "Migration",
        prompt:
          "Where does employee data live right now (Excel/CSV, another HRIS like BambooHR/Zoho/Gusto) and does it need to be imported?",
        pills: [
          "Excel / Google Sheets / CSV",
          "BambooHR",
          "Zoho People",
          "Gusto / ADP / Paychex",
          "Keka / greytHR",
          "scattered Paper / Folders",
          "One-Time Bulk Import Needed",
        ],
        placeholder:
          "e.g., Currently juggling 6 messy Google Sheets and local PDF folders — need clean CSV migration...",
      },
    ],
  },
  {
    id: 3,
    title: "Attendance & Time Tracking",
    questions: [
      {
        id: "q3_capture",
        sectionId: 3,
        label: "How Attendance Is Captured",
        prompt:
          "Manual self-check-in via web/mobile, GPS/geofencing, or physical biometric/RFID scanners?",
        subPrompts: [
          "Manual self-check-in via web/mobile, GPS/geofencing, or physical biometric/RFID scanners?",
          "If biometric: What exact device brands/models are in the office, and are they networked?",
        ],
        pills: [
          "Web Self Check-In",
          "Mobile Check-In",
          "GPS / Geofencing",
          "IP / Wi-Fi Restriction",
          "Physical Biometric / Fingerprint",
          "RFID / Face Terminal",
          "Timesheet Hours Entry",
        ],
        placeholder:
          "e.g., Web/mobile check-in with geofence for field staff + eSSL/ZKTeco K40 networked over office LAN...",
      },
      {
        id: "q3_shifts",
        sectionId: 3,
        label: "Shifts & Work Rules",
        prompt:
          "Fixed 9-to-5, multiple/rotating shifts, or flexible hours? What defines Late, Half-Day, Absent, and Overtime?",
        subPrompts: [
          "Fixed 9-to-5, multiple/rotating shifts, or flexible hours?",
          "What defines Late, Half-Day, Absent, and Overtime (and does overtime feed into payroll)?",
        ],
        pills: [
          "Fixed 9-to-5 Shift",
          "Multiple / Rotating Shifts",
          "Night Shifts (Cross-Midnight)",
          "Flexible Hours",
          "Grace Period / Late Mark Rules",
          "Auto Half-Day Deduction",
          "Overtime Feeds Into Payroll",
        ],
        placeholder:
          "e.g., 15-min grace; 3 lates = 0.5 day LOP; >40 hrs/week triggers 1.5x overtime straight into payroll...",
      },
      {
        id: "q3_workmodes",
        sectionId: 3,
        label: "Work Modes",
        prompt: "Do you track Onsite / Remote / Hybrid separately?",
        pills: [
          "Track Onsite / Remote / Hybrid",
          "WFH Request & Approval",
          "Onsite Only",
          "100% Remote (No Mode Split)",
        ],
        placeholder:
          "e.g., Hybrid staff log WFH requests in advance so managers see daily office vs remote headcount...",
      },
    ],
  },
  {
    id: 4,
    title: "Leave & Holiday Policies",
    questions: [
      {
        id: "q4_types",
        sectionId: 4,
        label: "Leave Types & Quotas",
        prompt:
          "Which leave categories do you offer (PTO/Casual, Sick, Earned, Parental, Comp-Off, Unpaid) and how many days per year?",
        pills: [
          "PTO / Casual Leave",
          "Sick Leave",
          "Earned / Privilege Leave",
          "Parental / Maternity / Paternity",
          "Comp-Off",
          "Unpaid / LOP",
          "Bereavement / Floating Holiday",
        ],
        placeholder:
          "e.g., 12 Casual, 8 Sick, 15 Earned, Unlimited Unpaid LOP, plus manager-granted Comp-Off...",
      },
      {
        id: "q4_accrual",
        sectionId: 4,
        label: "Accrual & Carry-Forward",
        prompt:
          "Are balances granted upfront yearly or accrued monthly? Do unused days carry forward, expire, or get encashed at exit?",
        pills: [
          "Upfront Yearly Grant",
          "Monthly Accrual",
          "Pro-Rated for New Joins",
          "Probation Lock (First 3–6 Mo)",
          "Year-End Carry-Forward Cap",
          "Unused Expires Year-End",
          "Leave Encashment at Exit",
        ],
        placeholder:
          "e.g., Accrued 1.25 days/month; up to 10 Earned days carry forward; encashed on basic pay at FnF...",
      },
      {
        id: "q4_approval",
        sectionId: 4,
        label: "Approval & Rules",
        prompt:
          "Single-level manager approval or multi-level (Manager + HR)? Do weekends/holidays inside a leave range count or get excluded?",
        pills: [
          "Single-Level (Manager Only)",
          "Multi-Level (Manager → HR)",
          "Exclude Weekends & Holidays",
          "Sandwich Rule (Count Weekends)",
          "Half-Day Leave Allowed",
          "Medical Doc Required (>2 Days)",
        ],
        placeholder:
          "e.g., Manager approves <=3 days; Manager + HR required for >3 days; weekends excluded...",
      },
      {
        id: "q4_holidays",
        sectionId: 4,
        label: "Holiday Calendar",
        prompt: "Different holiday lists per office/state/country?",
        pills: [
          "Single Company-Wide Calendar",
          "Per Office / Branch Calendar",
          "Per State / Region",
          "Per Country (US / India / UK)",
          "Optional / Restricted Holidays",
        ],
        placeholder:
          "e.g., Separate US Federal calendar and India Maharashtra holiday calendar + 2 floating holidays...",
      },
    ],
  },
  {
    id: 5,
    title: "Payroll, Taxes & Banking",
    badge: "HIGHEST-RISK AREA",
    questions: [
      {
        id: "q5_statutory",
        sectionId: 5,
        label: "Country & Statutory Rules",
        prompt:
          "Which country/states are employees paid in? (US W-4/FICA/941/W-2 is completely different from India PF/ESI/TDS/PT, UK PAYE, UAE WPS, etc.)",
        pills: [
          "US Payroll (W-4 / FICA / W-2 / 1099)",
          "India Payroll (PF / ESI / PT / TDS)",
          "UK PAYE / NI",
          "UAE WPS",
          "Multi-State Tax Rules",
          "Gross-to-Net Calculator Only",
        ],
        placeholder:
          "e.g., US multi-state salaried + 1099 contractors (Texas & Florida) OR India PF/PT/TDS slabs...",
      },
      {
        id: "q5_cycle",
        sectionId: 5,
        label: "Pay Cycle & Employment Types",
        prompt:
          "Monthly, bi-weekly, semi-monthly, or weekly? Salaried full-time, hourly, and/or contractors?",
        pills: [
          "Monthly",
          "Bi-Weekly (Every 2 Weeks)",
          "Semi-Monthly (1st & 15th)",
          "Weekly",
          "Salaried Full-Time",
          "Hourly Staff",
          "1099 / Consultants / Contractors",
        ],
        placeholder:
          "e.g., Bi-weekly for hourly field staff, monthly on the last working day for salaried HQ...",
      },
      {
        id: "q5_components",
        sectionId: 5,
        label: "Salary Components",
        prompt:
          "Fixed base only, or bonuses, commissions, reimbursements, deductions, loans/advances, and attendance-based loss-of-pay (LOP)?",
        pills: [
          "Fixed Base / CTC Split",
          "Bonuses & Incentives",
          "Sales Commissions",
          "Expense Reimbursements",
          "Salary Advances / EMI Loans",
          "Auto Attendance LOP",
          "Overtime Payouts",
        ],
        placeholder:
          "e.g., Basic/HRA/Allowances + auto LOP from attendance + expense reimbursements approved by Finance...",
      },
      {
        id: "q5_payout",
        sectionId: 5,
        label: "Payout Method",
        prompt:
          "Do you just need bank export files (NACHA .ach, NEFT/RTGS Excel/CSV, WPS .sif) to upload manually, or automated API payouts?",
        subPrompts: [
          "Do you just need bank export files (e.g., NACHA .ach, NEFT/RTGS Excel/CSV, WPS .sif) to upload manually to your bank?",
          "Or automated API payouts (Stripe Treasury, Modern Treasury, RazorpayX, Wise, etc.)?",
        ],
        pills: [
          "Bank CSV / Excel Export (NEFT/RTGS)",
          "NACHA .ach Bank File",
          "UAE WPS .sif File",
          "RazorpayX Automated Payouts",
          "Wise / Stripe / Modern Treasury API",
          "PDF Payslips + Email Dispatch",
        ],
        placeholder:
          "e.g., Bank-ready CSV/ACH export for manual treasury upload + instant branded PDF payslips...",
      },
      {
        id: "q5_makerchecker",
        sectionId: 5,
        label: "Maker-Checker Controls",
        prompt:
          "Does Finance/CEO need a separate approval step (or 2FA) before payroll is finalized or disbursed?",
        pills: [
          "HR Prepares → Finance Approves",
          "CEO Final Sign-Off Required",
          "2FA Confirmation Before Lock",
          "Single Admin Finalizes",
          "Immutable Audit Log",
        ],
        placeholder:
          "e.g., HR runs draft payroll → Finance reviews variance report → CEO clicks final lock before bank file...",
      },
    ],
  },
  {
    id: 6,
    title: "IT Assets, Software & Offboarding",
    questions: [
      {
        id: "q6_inventory",
        sectionId: 6,
        label: "IT Inventory",
        prompt:
          "Do you want to track hardware (laptops, ID cards, monitors) and SaaS licenses, and do you use an MDM (Intune, Jamf, Google Workspace) that should sync?",
        pills: [
          "Laptops & Hardware Tracking",
          "ID Cards / Access Badges",
          "SaaS License Assignment",
          "Google Workspace Sync",
          "Microsoft Intune Sync",
          "Jamf (Apple MDM)",
          "Manual Asset Ledger Only",
        ],
        placeholder:
          "e.g., Track MacBooks, monitors & keycards assigned per employee with serial number & condition...",
      },
      {
        id: "q6_tagging",
        sectionId: 6,
        label: "Tagging",
        prompt:
          "Do you already have asset tag prefixes/barcodes, or should the system auto-generate them?",
        pills: [
          "Keep Existing Asset Tags",
          "Auto-Generate Asset IDs",
          "QR / Barcode Printable Labels",
        ],
        placeholder:
          "e.g., Auto-generate AEON-LAP-001 tags with printable QR codes for quick check-in/out...",
      },
      {
        id: "q6_offboarding",
        sectionId: 6,
        label: "Offboarding Workflow",
        prompt:
          "Which departments must sign off (IT, Finance, Admin), what settlement/FnF calculations are needed, and should login/SaaS access be revoked automatically?",
        pills: [
          "IT Clearance Sign-Off",
          "Finance / Loan Recovery Sign-Off",
          "Manager Handover Sign-Off",
          "Admin / ID Card Clearance",
          "Full & Final (FnF) Settlement",
          "Auto-Revoke Portal Login",
          "Exit Interview Form",
        ],
        placeholder:
          "e.g., Resignation notice tracker → IT/Finance/Manager checklist → FnF leave encashment + auto login lock...",
      },
    ],
  },
  {
    id: 7,
    title: "Security, Integrations & Hosting",
    questions: [
      {
        id: "q7_auth",
        sectionId: 7,
        label: "Authentication",
        prompt:
          "Email + password, mandatory 2FA, or SSO (Google Workspace, Microsoft Entra ID / Azure AD, Okta)?",
        pills: [
          "Email + Password",
          "Mandatory 2FA / OTP",
          "Google Workspace SSO",
          "Microsoft Entra ID / Azure AD",
          "Okta / SAML SSO",
          "Role-Based IP Allowlist",
        ],
        placeholder:
          "e.g., Google Workspace SSO for HQ staff + Email/OTP login for field employees without company email...",
      },
      {
        id: "q7_notifications",
        sectionId: 7,
        label: "Notifications",
        prompt:
          "Email only (SMTP/Resend/SES), or also Slack / Microsoft Teams / WhatsApp alerts?",
        pills: [
          "Email Notifications (SMTP / Resend)",
          "In-App Notification Bell",
          "Slack Alerts",
          "Microsoft Teams Alerts",
          "WhatsApp / SMS Alerts",
        ],
        placeholder:
          "e.g., Email + in-app notifications for all approvals, plus Slack webhook alerts for HR & managers...",
      },
      {
        id: "q7_hosting",
        sectionId: 7,
        label: "Hosting & Compliance",
        prompt:
          "Cloud-hosted (AWS/GCP/Azure) or on-premise in the office (often needed if linking local LAN biometric devices)? Any compliance requirements (SOC 2, GDPR, HIPAA, local data residency)?",
        pills: [
          "AEON Managed Cloud",
          "Client AWS / GCP / Azure",
          "On-Premise / Local LAN Bridge",
          "Custom Client Subdomain",
          "SOC 2 / Audit Logging",
          "HIPAA Compliance",
          "GDPR / Local Data Residency",
        ],
        placeholder:
          "e.g., Dedicated cloud instance on hr.clientdomain.com with encrypted S3 vault & full audit trail...",
      },
      {
        id: "q7_timeline",
        sectionId: 7,
        label: "Budget & Timeline",
        prompt:
          "Do they want a phased rollout (e.g., Phase 1: Directory + Attendance/Leave; Phase 2: Payroll + Biometrics) or everything at once?",
        pills: [
          "Phased Rollout (Recommended)",
          "Phase 1: Core HR + Leave + Attendance",
          "Phase 2: Payroll + Assets + Offboarding",
          "All-At-Once Full Launch",
          "Urgent Go-Live (<4 Weeks)",
          "Standard 4–8 Week Build",
        ],
        placeholder:
          "e.g., Phase 1 live in 3 weeks (Onboarding, Vault, Leave, Attendance); Phase 2 Payroll in Week 6...",
      },
    ],
  },
];

export const TOTAL_QUESTION_COUNT = HRIS_QUESTIONNAIRE_SECTIONS.reduce(
  (acc, s) => acc + s.questions.length,
  0
);

export interface SynthesizedReport {
  rolloutBadge: string;
  whatClientIsGoingThrough: string[];
  whatClientActuallyWants: string[];
  criticalSignOffLockdowns: {
    payroll: string;
    leaveMath: string;
    biometrics: string;
  };
  rbacAndPortalsNote: string;
}

function formatAnswerLine(ans?: QuestionAnswer): string {
  if (!ans) return "";
  const pillsPart = ans.pills && ans.pills.length > 0 ? ans.pills.join(", ") : "";
  const textPart = (ans.text || "").trim();
  if (pillsPart && textPart) return `${pillsPart} — ${textPart}`;
  return pillsPart || textPart;
}

export function synthesizeReviewExecutiveBrief(
  clientCompany: string,
  review: ClientReviewData,
  tree?: ClientTreeData | null
): SynthesizedReport {
  const a = review.answers || {};

  // 1. Rollout model badge for Cover Page
  const timelineAns = formatAnswerLine(a["q7_timeline"]);
  const rolloutBadge =
    a["q7_timeline"]?.pills?.[0] ||
    (timelineAns ? timelineAns.slice(0, 34) : "Custom Scoped Build");

  // 2. Synthesize "What the Client Is Currently Going Through"
  const goingThrough: string[] = [];
  if (review.current_pain_points.trim()) {
    review.current_pain_points
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((line) => goingThrough.push(line));
  }

  const mig = formatAnswerLine(a["q2_migration"]);
  if (mig) {
    goingThrough.push(
      `Current Data & Legacy Friction: Employee records currently sit in ${mig}, creating manual reconciliation overhead and fragmented visibility.`
    );
  }

  const scale = formatAnswerLine(a["q1_headcount"]);
  const locs = formatAnswerLine(a["q1_locations"]);
  if (scale || locs) {
    goingThrough.push(
      `Operational Scale & Footprint: Managing ${[scale, locs].filter(Boolean).join(" across ")} requires centralized policy enforcement instead of ad-hoc spreadsheets.`
    );
  }

  const att = formatAnswerLine(a["q3_capture"]);
  const shifts = formatAnswerLine(a["q3_shifts"]);
  if (att || shifts) {
    goingThrough.push(
      `Time, Shift & Attendance Bottlenecks: Need reliable tracking for ${[att, shifts].filter(Boolean).join(" | ")} without manual end-of-month chasing.`
    );
  }

  const pay = formatAnswerLine(a["q5_statutory"]);
  const comp = formatAnswerLine(a["q5_components"]);
  if (pay || comp) {
    goingThrough.push(
      `High-Risk Payroll & Compliance Exposure: Handling ${[pay, comp].filter(Boolean).join(" with ")} demands error-free calculations and maker-checker governance.`
    );
  }

  if (goingThrough.length === 0) {
    goingThrough.push(
      `${clientCompany} is transitioning from manual/disconnected HR operations to a unified, white-label custom HRIS tailored to its exact internal workflows.`
    );
  }

  // 3. Synthesize "What the Client Actually Wants Built"
  const wants: string[] = [];
  if (review.primary_goals.trim()) {
    review.primary_goals
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((line) => wants.push(line));
  }

  const roles = formatAnswerLine(a["q1_roles"]);
  const hier = formatAnswerLine(a["q1_hierarchy"]);
  if (roles || hier) {
    wants.push(
      `Role-Based Multi-Portal Architecture: Dedicated access for ${roles || "core stakeholders"}${hier ? ` (${hier})` : ""}.`
    );
  }

  const onb = [
    formatAnswerLine(a["q2_fields"]),
    formatAnswerLine(a["q2_offers"]),
    formatAnswerLine(a["q2_vault"]),
  ]
    .filter(Boolean)
    .join(" · ");
  if (onb) {
    wants.push(`Digital Onboarding & Document Vault: ${onb}.`);
  }

  const leave = [
    formatAnswerLine(a["q4_types"]),
    formatAnswerLine(a["q4_accrual"]),
    formatAnswerLine(a["q4_approval"]),
  ]
    .filter(Boolean)
    .join(" · ");
  if (leave) {
    wants.push(`Automated Leave & Holiday Engine: ${leave}.`);
  }

  const payrollWants = [
    formatAnswerLine(a["q5_cycle"]),
    formatAnswerLine(a["q5_payout"]),
    formatAnswerLine(a["q5_makerchecker"]),
  ]
    .filter(Boolean)
    .join(" · ");
  if (payrollWants) {
    wants.push(`End-to-End Payroll & Payout Workflow: ${payrollWants}.`);
  }

  const itOff = [
    formatAnswerLine(a["q6_inventory"]),
    formatAnswerLine(a["q6_offboarding"]),
  ]
    .filter(Boolean)
    .join(" · ");
  if (itOff) {
    wants.push(`IT Asset Ledger & Structured Offboarding: ${itOff}.`);
  }

  const secHost = [
    formatAnswerLine(a["q7_auth"]),
    formatAnswerLine(a["q7_notifications"]),
    formatAnswerLine(a["q7_hosting"]),
    timelineAns,
  ]
    .filter(Boolean)
    .join(" · ");
  if (secHost) {
    wants.push(`Security, Alerts & Rollout Strategy: ${secHost}.`);
  }

  if (wants.length === 0) {
    wants.push(
      "Complete custom white-label HRIS platform configured to the module selections documented in Sections 1–7 below."
    );
  }

  // 4. Discovery Tip High-Risk Lockdowns
  const criticalSignOffLockdowns = {
    payroll:
      [
        formatAnswerLine(a["q5_statutory"]),
        formatAnswerLine(a["q5_cycle"]),
        formatAnswerLine(a["q5_components"]),
        formatAnswerLine(a["q5_payout"]),
        formatAnswerLine(a["q5_makerchecker"]),
      ]
        .filter(Boolean)
        .join(" | ") || "Pending written sign-off during scoping review.",
    leaveMath:
      [
        formatAnswerLine(a["q4_types"]),
        formatAnswerLine(a["q4_accrual"]),
        formatAnswerLine(a["q4_approval"]),
        formatAnswerLine(a["q4_holidays"]),
      ]
        .filter(Boolean)
        .join(" | ") || "Pending written sign-off during scoping review.",
    biometrics:
      [
        formatAnswerLine(a["q3_capture"]),
        formatAnswerLine(a["q3_shifts"]),
        formatAnswerLine(a["q3_workmodes"]),
      ]
        .filter(Boolean)
        .join(" | ") || "Pending written sign-off during scoping review.",
  };

  // 5. Company Tree RBAC summary if mapped
  let rbacAndPortalsNote = "";
  if (tree && tree.role_count > 0) {
    rbacAndPortalsNote = `${tree.role_count} organizational roles mapped across ${
      tree.portal_count
    } distinct login ${tree.portal_count === 1 ? "portal" : "portals"} (${tree.portals.join(
      ", "
    )}) using ${
      tree.has_dotted_line
        ? "Matrix / Dotted-Line & Direct reporting"
        : "Direct single-manager reporting"
    }.`;
  }

  return {
    rolloutBadge,
    whatClientIsGoingThrough: goingThrough,
    whatClientActuallyWants: wants,
    criticalSignOffLockdowns,
    rbacAndPortalsNote,
  };
}
