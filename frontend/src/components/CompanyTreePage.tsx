import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  GitBranch,
  GripVertical,
  KeyRound,
  LayoutGrid,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Users,
  Wand2,
} from "lucide-react";
import { fetchClientTree, saveClientTree } from "../api";
import {
  ClientRecord,
  ConnectorType,
  PortalColorKey,
  TreeEdge,
  TreeNode,
} from "../types";

interface CompanyTreePageProps {
  client: ClientRecord | null;
  clients: ClientRecord[];
  onSelectClient: (clientId: number) => void;
  onGoToClientsTab: () => void;
  onTreeSaved: () => void;
  onNotify: (message: string, type?: "success" | "error") => void;
}

const NODE_WIDTH = 228;
const NODE_HEIGHT = 128;

interface RolePreset {
  id: string;
  label: string;
  defaultTitle: string;
  defaultSubtitle: string;
  portal: string;
  portalColor: PortalColorKey;
  headcount: string;
  permissions: string[];
}

const ROLE_PRESETS: RolePreset[] = [
  {
    id: "blank",
    label: "Blank Role / Text Box",
    defaultTitle: "Custom Role / Dept",
    defaultSubtitle: "Type responsibilities or approval scope...",
    portal: "Custom Portal",
    portalColor: "blue",
    headcount: "1",
    permissions: [],
  },
  {
    id: "ceo",
    label: "CEO / Super Admin",
    defaultTitle: "CEO / Founder",
    defaultSubtitle: "Full platform oversight & final payroll lock",
    portal: "Super Admin Portal",
    portalColor: "blue",
    headcount: "1",
    permissions: ["Full System Config", "Finalize Payouts"],
  },
  {
    id: "hr",
    label: "HR Admin / People Ops",
    defaultTitle: "HR Director / Admin",
    defaultSubtitle: "Onboarding, doc vault, leave policies & draft payroll",
    portal: "HR Admin Portal",
    portalColor: "indigo",
    headcount: "2",
    permissions: ["Manage Onboarding", "View Doc Vault", "Approve Leave"],
  },
  {
    id: "finance",
    label: "Finance / Payroll",
    defaultTitle: "Finance & Payroll Lead",
    defaultSubtitle: "Expenses, statutory taxes, loans & bank payouts",
    portal: "Finance Portal",
    portalColor: "emerald",
    headcount: "2",
    permissions: ["Run Payroll", "Finalize Payouts"],
  },
  {
    id: "it",
    label: "IT / Asset Admin",
    defaultTitle: "IT & Security Admin",
    defaultSubtitle: "Hardware inventory, SSO/MDM & offboarding revoke",
    portal: "IT Admin Portal",
    portalColor: "violet",
    headcount: "1",
    permissions: ["Assign IT Assets"],
  },
  {
    id: "manager",
    label: "Reporting Manager",
    defaultTitle: "Department Manager",
    defaultSubtitle: "Approves team leave, shift schedules & overtime",
    portal: "Manager Portal",
    portalColor: "amber",
    headcount: "6",
    permissions: ["Approve Leave"],
  },
  {
    id: "employee",
    label: "Employee (Self-Service)",
    defaultTitle: "Full-Time Employees",
    defaultSubtitle: "Check-in, apply leave, upload docs & download payslips",
    portal: "Employee Self-Service Portal",
    portalColor: "slate",
    headcount: "50+",
    permissions: [],
  },
  {
    id: "contractor",
    label: "Contractor / Consultant",
    defaultTitle: "1099 / External Contractors",
    defaultSubtitle: "Log timesheets, invoices & signed contracts",
    portal: "Contractor Portal",
    portalColor: "rose",
    headcount: "10",
    permissions: [],
  },
];

const STANDARD_PORTALS: { name: string; color: PortalColorKey }[] = [
  { name: "Super Admin Portal", color: "blue" },
  { name: "HR Admin Portal", color: "indigo" },
  { name: "Finance Portal", color: "emerald" },
  { name: "IT Admin Portal", color: "violet" },
  { name: "Manager Portal", color: "amber" },
  { name: "Employee Self-Service Portal", color: "slate" },
  { name: "Contractor Portal", color: "rose" },
];

const RBAC_PERMISSION_OPTIONS = [
  "Full System Config",
  "Manage Onboarding",
  "View Doc Vault",
  "Approve Leave",
  "Run Payroll",
  "Finalize Payouts",
  "Assign IT Assets",
];

const PORTAL_BADGE_STYLES: Record<
  PortalColorKey,
  { badge: string; border: string; dot: string; ring: string }
> = {
  blue: {
    badge: "bg-blue-50 text-[#0B4FD9] ring-blue-200/80",
    border: "border-blue-300/90",
    dot: "bg-[#0B4FD9]",
    ring: "ring-[#0B4FD9]",
  },
  indigo: {
    badge: "bg-indigo-50 text-indigo-700 ring-indigo-200/80",
    border: "border-indigo-300/90",
    dot: "bg-indigo-600",
    ring: "ring-indigo-600",
  },
  emerald: {
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    border: "border-emerald-300/90",
    dot: "bg-emerald-600",
    ring: "ring-emerald-600",
  },
  amber: {
    badge: "bg-amber-50 text-amber-800 ring-amber-200/80",
    border: "border-amber-300/90",
    dot: "bg-amber-500",
    ring: "ring-amber-500",
  },
  violet: {
    badge: "bg-violet-50 text-violet-700 ring-violet-200/80",
    border: "border-violet-300/90",
    dot: "bg-violet-600",
    ring: "ring-violet-600",
  },
  rose: {
    badge: "bg-rose-50 text-rose-700 ring-rose-200/80",
    border: "border-rose-300/90",
    dot: "bg-rose-600",
    ring: "ring-rose-600",
  },
  slate: {
    badge: "bg-slate-100 text-slate-700 ring-slate-200/90",
    border: "border-slate-300/90",
    dot: "bg-slate-600",
    ring: "ring-slate-700",
  },
};

const CONNECTOR_META: Record<
  ConnectorType,
  {
    label: string;
    shortTag: string;
    desc: string;
    stroke: string;
    dash?: string;
    badgeCls: string;
  }
> = {
  direct: {
    label: "Direct Hierarchy Arrow",
    shortTag: "Direct",
    desc: "Solid line · Primary manager & direct reporting",
    stroke: "#0B4FD9",
    badgeCls: "bg-blue-50 text-[#0B4FD9] border-blue-200",
  },
  dotted: {
    label: "Dotted-Line / Matrix Arrow",
    shortTag: "Dotted-Line",
    desc: "Dashed line · Secondary / matrix project manager",
    stroke: "#6366F1",
    dash: "6 5",
    badgeCls: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  approval: {
    label: "Maker-Checker Approval Arrow",
    shortTag: "Approval Sign-Off",
    desc: "Emerald flow · Finance / HR / CEO sign-off chain",
    stroke: "#059669",
    dash: "2 0",
    badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

function snap(val: number, step = 16): number {
  return Math.round(val / step) * step;
}

export const CompanyTreePage: React.FC<CompanyTreePageProps> = ({
  client,
  clients,
  onSelectClient,
  onGoToClientsTab,
  onTreeSaved,
  onNotify,
}) => {
  const [nodes, setNodes] = useState<TreeNode[]>([]);
  const [edges, setEdges] = useState<TreeEdge[]>([]);
  const [notes, setNotes] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [savingState, setSavingState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );

  // Studio interaction state
  const [activeConnectorType, setActiveConnectorType] =
    useState<ConnectorType>("direct");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Dragging a node across canvas
  const [draggingNode, setDraggingNode] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Panning empty canvas background
  const [panningCanvas, setPanningCanvas] = useState<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  // Connecting from bottom base port of upper box -> top port of lower box
  const [connectingFromId, setConnectingFromId] = useState<string | null>(null);
  const [pointerCanvasPos, setPointerCanvasPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [hoveredTargetTopId, setHoveredTargetTopId] = useState<string | null>(
    null
  );

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!client) {
      setNodes([]);
      setEdges([]);
      setNotes("");
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchClientTree(client.id)
      .then((data) => {
        if (cancelled) return;
        setNodes(data.nodes || []);
        setEdges(data.edges || []);
        setNotes(data.notes || "");
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
        setConnectingFromId(null);
        setSavingState("idle");
      })
      .catch((err) => {
        if (!cancelled) {
          onNotify(
            err instanceof Error
              ? err.message
              : "Failed to load Company Tree studio.",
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

  const persistTree = useCallback(
    async (
      nextNodes: TreeNode[],
      nextEdges: TreeEdge[],
      nextNotes: string,
      showToast = false
    ) => {
      if (!client) return;
      setSavingState("saving");
      try {
        await saveClientTree(client.id, {
          nodes: nextNodes,
          edges: nextEdges,
          notes: nextNotes,
        });
        setSavingState("saved");
        onTreeSaved();
        if (showToast) {
          onNotify("Company Tree & RBAC portals saved.");
        }
      } catch (err) {
        setSavingState("idle");
        if (showToast) {
          onNotify(
            err instanceof Error ? err.message : "Could not save tree.",
            "error"
          );
        }
      }
    },
    [client, onNotify, onTreeSaved]
  );

  const scheduleSave = useCallback(
    (nextNodes: TreeNode[], nextEdges: TreeEdge[], nextNotes: string) => {
      setNodes(nextNodes);
      setEdges(nextEdges);
      setNotes(nextNotes);
      setSavingState("saving");
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        persistTree(nextNodes, nextEdges, nextNotes, false);
      }, 700);
    },
    [persistTree]
  );

  const clientToCanvasCoords = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { x: 200, y: 120 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  // Add node from sidebar preset (either dropped at x,y or clicked)
  const addNodeFromPreset = (
    preset: RolePreset,
    dropPos?: { x: number; y: number }
  ) => {
    const idx = nodes.length;
    const x = dropPos
      ? snap(Math.max(24, dropPos.x - NODE_WIDTH / 2))
      : snap(140 + (idx % 3) * 270);
    const y = dropPos
      ? snap(Math.max(24, dropPos.y - 36))
      : snap(70 + Math.floor(idx / 3) * 185);

    const newNode: TreeNode = {
      id: `node_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: preset.defaultTitle,
      subtitle: preset.defaultSubtitle,
      portal: preset.portal,
      portalColor: preset.portalColor,
      headcount: preset.headcount,
      permissions: [...preset.permissions],
      x,
      y,
    };

    const nextNodes = [...nodes, newNode];
    setSelectedNodeId(newNode.id);
    setSelectedEdgeId(null);
    scheduleSave(nextNodes, edges, notes);
  };

  const completeConnection = useCallback(
    (fromId: string, toId: string) => {
      if (!fromId || !toId || fromId === toId) return;
      const duplicate = edges.some(
        (e) =>
          e.fromNodeId === fromId &&
          e.toNodeId === toId &&
          e.connectorType === activeConnectorType
      );
      if (duplicate) {
        setConnectingFromId(null);
        setPointerCanvasPos(null);
        return;
      }

      const newEdge: TreeEdge = {
        id: `edge_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        fromNodeId: fromId,
        toNodeId: toId,
        connectorType: activeConnectorType,
        label: CONNECTOR_META[activeConnectorType].shortTag,
      };
      const nextEdges = [...edges, newEdge];
      setConnectingFromId(null);
      setPointerCanvasPos(null);
      setHoveredTargetTopId(null);
      setSelectedEdgeId(newEdge.id);
      setSelectedNodeId(null);
      scheduleSave(nodes, nextEdges, notes);
    },
    [activeConnectorType, edges, nodes, notes, scheduleSave]
  );

  // Global mousemove/mouseup for smooth node dragging, canvas panning, & wire dragging
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (draggingNode) {
        const dx = (e.clientX - draggingNode.startClientX) / zoom;
        const dy = (e.clientY - draggingNode.startClientY) / zoom;
        const nx = snap(Math.max(16, draggingNode.origX + dx));
        const ny = snap(Math.max(16, draggingNode.origY + dy));
        setNodes((prev) =>
          prev.map((n) => (n.id === draggingNode.id ? { ...n, x: nx, y: ny } : n))
        );
      } else if (panningCanvas) {
        setPan({
          x: panningCanvas.origPanX + (e.clientX - panningCanvas.startClientX),
          y: panningCanvas.origPanY + (e.clientY - panningCanvas.startClientY),
        });
      } else if (connectingFromId) {
        setPointerCanvasPos(clientToCanvasCoords(e.clientX, e.clientY));
      }
    };

    const handleMouseUp = () => {
      if (draggingNode) {
        setDraggingNode(null);
        // Save final dragged position
        setNodes((latestNodes) => {
          scheduleSave(latestNodes, edges, notes);
          return latestNodes;
        });
      }
      if (panningCanvas) {
        setPanningCanvas(null);
      }
      if (connectingFromId && hoveredTargetTopId) {
        completeConnection(connectingFromId, hoveredTargetTopId);
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [
    clientToCanvasCoords,
    completeConnection,
    connectingFromId,
    draggingNode,
    edges,
    hoveredTargetTopId,
    notes,
    panningCanvas,
    scheduleSave,
    zoom,
  ]);

  // Keyboard Delete / Escape shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape") {
        setConnectingFromId(null);
        setPointerCanvasPos(null);
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedNodeId) {
          const nextNodes = nodes.filter((n) => n.id !== selectedNodeId);
          const nextEdges = edges.filter(
            (ed) =>
              ed.fromNodeId !== selectedNodeId && ed.toNodeId !== selectedNodeId
          );
          setSelectedNodeId(null);
          scheduleSave(nextNodes, nextEdges, notes);
        } else if (selectedEdgeId) {
          const nextEdges = edges.filter((ed) => ed.id !== selectedEdgeId);
          setSelectedEdgeId(null);
          scheduleSave(nodes, nextEdges, notes);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [edges, nodes, notes, scheduleSave, selectedEdgeId, selectedNodeId]);

  const updateSelectedNode = (patch: Partial<TreeNode>) => {
    if (!selectedNodeId) return;
    const nextNodes = nodes.map((n) =>
      n.id === selectedNodeId ? { ...n, ...patch } : n
    );
    scheduleSave(nextNodes, edges, notes);
  };

  const deleteSelectedNode = () => {
    if (!selectedNodeId) return;
    const nextNodes = nodes.filter((n) => n.id !== selectedNodeId);
    const nextEdges = edges.filter(
      (e) => e.fromNodeId !== selectedNodeId && e.toNodeId !== selectedNodeId
    );
    setSelectedNodeId(null);
    scheduleSave(nextNodes, nextEdges, notes);
  };

  const deleteSelectedEdge = () => {
    if (!selectedEdgeId) return;
    const nextEdges = edges.filter((e) => e.id !== selectedEdgeId);
    setSelectedEdgeId(null);
    scheduleSave(nodes, nextEdges, notes);
  };

  const handleLoadStarterHierarchy = () => {
    const ceoId = `node_${Date.now()}_ceo`;
    const hrId = `node_${Date.now()}_hr`;
    const finId = `node_${Date.now()}_fin`;
    const mgrId = `node_${Date.now()}_mgr`;
    const empId = `node_${Date.now()}_emp`;

    const starterNodes: TreeNode[] = [
      {
        id: ceoId,
        title: "CEO / Managing Partner",
        subtitle: "Executive oversight & final payroll sign-off",
        portal: "Super Admin Portal",
        portalColor: "blue",
        headcount: "1",
        permissions: ["Full System Config", "Finalize Payouts"],
        x: 352,
        y: 32,
      },
      {
        id: hrId,
        title: "HR & People Operations",
        subtitle: "Onboarding, document vault, leave policies & attendance",
        portal: "HR Admin Portal",
        portalColor: "indigo",
        headcount: "2",
        permissions: ["Manage Onboarding", "View Doc Vault", "Approve Leave"],
        x: 80,
        y: 224,
      },
      {
        id: mgrId,
        title: "Department Managers",
        subtitle: "Approves team leave, shift schedules & overtime",
        portal: "Manager Portal",
        portalColor: "amber",
        headcount: "5",
        permissions: ["Approve Leave"],
        x: 352,
        y: 224,
      },
      {
        id: finId,
        title: "Finance & Payroll",
        subtitle: "Runs payroll, tax deductions, loans & bank files",
        portal: "Finance Portal",
        portalColor: "emerald",
        headcount: "2",
        permissions: ["Run Payroll", "Finalize Payouts"],
        x: 624,
        y: 224,
      },
      {
        id: empId,
        title: "Employees (Self-Service)",
        subtitle: "Web/mobile check-in, leave requests & payslips",
        portal: "Employee Self-Service Portal",
        portalColor: "slate",
        headcount: "60",
        permissions: [],
        x: 352,
        y: 416,
      },
    ];

    const starterEdges: TreeEdge[] = [
      {
        id: `edge_${Date.now()}_1`,
        fromNodeId: ceoId,
        toNodeId: hrId,
        connectorType: "direct",
        label: "Direct",
      },
      {
        id: `edge_${Date.now()}_2`,
        fromNodeId: ceoId,
        toNodeId: mgrId,
        connectorType: "direct",
        label: "Direct",
      },
      {
        id: `edge_${Date.now()}_3`,
        fromNodeId: ceoId,
        toNodeId: finId,
        connectorType: "direct",
        label: "Direct",
      },
      {
        id: `edge_${Date.now()}_4`,
        fromNodeId: mgrId,
        toNodeId: empId,
        connectorType: "direct",
        label: "Direct",
      },
      {
        id: `edge_${Date.now()}_5`,
        fromNodeId: hrId,
        toNodeId: empId,
        connectorType: "dotted",
        label: "Dotted-Line",
      },
      {
        id: `edge_${Date.now()}_6`,
        fromNodeId: finId,
        toNodeId: ceoId,
        connectorType: "approval",
        label: "Approval Sign-Off",
      },
    ];

    setPan({ x: 0, y: 0 });
    setZoom(1);
    scheduleSave(starterNodes, starterEdges, notes);
    onNotify("Loaded starter 4-portal company hierarchy — customize freely!");
  };

  const handleAutoArrange = () => {
    if (nodes.length === 0) return;
    // Compute depth via BFS from root nodes (nodes with 0 incoming direct edges)
    const incomingCount: Record<string, number> = {};
    nodes.forEach((n) => {
      incomingCount[n.id] = 0;
    });
    edges
      .filter((e) => e.connectorType === "direct")
      .forEach((e) => {
        if (incomingCount[e.toNodeId] !== undefined) {
          incomingCount[e.toNodeId] += 1;
        }
      });

    const depth: Record<string, number> = {};
    const queue: string[] = nodes
      .filter((n) => incomingCount[n.id] === 0)
      .map((n) => n.id);
    if (queue.length === 0) queue.push(nodes[0].id);
    queue.forEach((id) => {
      depth[id] = 0;
    });

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const d = depth[curr] ?? 0;
      edges
        .filter((e) => e.fromNodeId === curr && e.connectorType === "direct")
        .forEach((e) => {
          if (depth[e.toNodeId] === undefined) {
            depth[e.toNodeId] = d + 1;
            queue.push(e.toNodeId);
          }
        });
    }

    nodes.forEach((n) => {
      if (depth[n.id] === undefined) depth[n.id] = 0;
    });

    const levels: Record<number, TreeNode[]> = {};
    nodes.forEach((n) => {
      const lv = depth[n.id];
      if (!levels[lv]) levels[lv] = [];
      levels[lv].push(n);
    });

    const maxRowWidth = Math.max(
      ...Object.values(levels).map((arr) => arr.length * 272)
    );
    const centerAxis = Math.max(460, maxRowWidth / 2 + 48);

    const arranged = nodes.map((n) => {
      const lv = depth[n.id];
      const siblings = levels[lv];
      const idx = siblings.findIndex((s) => s.id === n.id);
      const rowW = siblings.length * NODE_WIDTH + (siblings.length - 1) * 48;
      const startX = centerAxis - rowW / 2;
      return {
        ...n,
        x: snap(Math.max(32, startX + idx * (NODE_WIDTH + 48))),
        y: snap(40 + lv * 192),
      };
    });

    setPan({ x: 0, y: 0 });
    scheduleSave(arranged, edges, notes);
    onNotify("Auto-aligned hierarchy tiers.");
  };

  // Live RBAC & Login Portal Architecture metrics
  const rbacSummary = useMemo(() => {
    const portalMap = new Map<
      string,
      { name: string; color: PortalColorKey; roles: string[] }
    >();
    for (const n of nodes) {
      const key = (n.portal || "Employee Self-Service Portal").trim();
      if (!key) continue;
      const lower = key.toLowerCase();
      if (!portalMap.has(lower)) {
        portalMap.set(lower, {
          name: key,
          color: n.portalColor || "slate",
          roles: [n.title],
        });
      } else {
        portalMap.get(lower)!.roles.push(n.title);
      }
    }
    const portals = Array.from(portalMap.values());
    const hasDotted = edges.some((e) => e.connectorType === "dotted");
    const approvalFlows = edges.filter(
      (e) => e.connectorType === "approval"
    ).length;

    return {
      roleCount: nodes.length,
      edgeCount: edges.length,
      portalCount: portals.length,
      portals,
      hasDotted,
      approvalFlows,
    };
  }, [nodes, edges]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) || null,
    [edges, selectedEdgeId]
  );

  if (!client) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white px-6 py-16 text-center shadow-card">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <Users className="h-6 w-6" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">
          Select an Accepted Client First
        </h2>
        <p className="mt-1 max-w-md text-xs text-slate-500">
          Choose an accepted client in the <strong>Accepted Clients</strong> tab
          to map their Company Hierarchy, RBAC permissions, and required Login
          Portals.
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

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-slate-200/80 bg-white py-20 text-xs font-medium text-slate-500">
        Loading Company Tree &amp; RBAC Studio for {client.company_name}...
      </div>
    );
  }

  // Helper to compute smooth vertical Bezier SVG path from bottom base of fromNode -> top socket of toNode
  const buildConnectorPath = (
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): string => {
    const dy = Math.max(48, Math.abs(y2 - y1) * 0.55);
    return `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`;
  };

  const connectingFromNode = connectingFromId
    ? nodes.find((n) => n.id === connectingFromId) || null
    : null;

  return (
    <div className="space-y-4">
      {/* Top RBAC & Login Portal Architecture HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200/80 bg-white px-5 py-4 shadow-card">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0B4FD9] to-[#002B7A] text-white shadow-sm">
            <GitBranch className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-slate-900">
                {client.company_name} · Company Tree &amp; RBAC Studio
              </h1>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0B4FD9] ring-1 ring-blue-200/70">
                {rbacSummary.portalCount} Login{" "}
                {rbacSummary.portalCount === 1 ? "Portal" : "Portals"} to Build
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Drag role boxes onto the blank studio, then plug arrows from a top
              box&apos;s bottom socket into a lower box&apos;s top socket.
            </p>
          </div>
        </div>

        {/* Live RBAC Summary Pills + Save */}
        <div className="flex flex-wrap items-center gap-2">
          {clients.length > 1 && (
            <select
              value={client.id}
              onChange={(e) => onSelectClient(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company_name}
                </option>
              ))}
            </select>
          )}

          <div className="hidden items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 sm:inline-flex">
            <Shield className="h-3.5 w-3.5 text-indigo-600" />
            <span>{rbacSummary.roleCount} Roles</span>
            <span className="text-slate-300">·</span>
            <span>
              {rbacSummary.hasDotted ? "Matrix / Dotted-Line" : "Direct RBAC"}
            </span>
          </div>

          <button
            type="button"
            onClick={handleAutoArrange}
            disabled={nodes.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Auto-Align
          </button>

          <button
            type="button"
            onClick={() => persistTree(nodes, edges, notes, true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
          >
            {savingState === "saving" ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>
              {savingState === "saving"
                ? "Saving..."
                : savingState === "saved"
                  ? "Saved"
                  : "Save Tree"}
            </span>
          </button>
        </div>
      </div>

      {/* Live Login Portals Breakdown Strip */}
      {rbacSummary.portals.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-blue-200/70 bg-white px-4 py-2.5 shadow-sm">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <KeyRound className="h-3.5 w-3.5 text-[#0B4FD9]" />
            Detected Login Portals ({rbacSummary.portalCount}):
          </span>
          {rbacSummary.portals.map((p) => {
            const style = PORTAL_BADGE_STYLES[p.color] || PORTAL_BADGE_STYLES.slate;
            return (
              <span
                key={p.name}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${style.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                <span>{p.name}</span>
                <span className="opacity-70">({p.roles.length})</span>
              </span>
            );
          })}
        </div>
      )}

      {/* Main Studio Workspace: Left Toolbox Sidebar + Full Blank Canvas */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT STUDIO SIDEBAR */}
        <aside className="space-y-4 lg:col-span-3">
          {/* 1. Draggable Text / Role Boxes */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-card">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                1. Drag Role / Text Boxes
              </h2>
              <span className="text-[10px] font-medium text-slate-400">
                Drag or click +
              </span>
            </div>

            <div className="space-y-1.5">
              {ROLE_PRESETS.map((preset) => {
                const style = PORTAL_BADGE_STYLES[preset.portalColor];
                return (
                  <div
                    key={preset.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("application/aeon-preset", preset.id);
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onClick={() => addNodeFromPreset(preset)}
                    className="group flex cursor-grab items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-left transition hover:border-blue-300 hover:bg-blue-50/40 active:cursor-grabbing"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-blue-600" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900">
                          {preset.label}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-slate-500">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${style.dot}`}
                          />
                          <span className="truncate">{preset.portal}</span>
                        </div>
                      </div>
                    </div>
                    <span className="ml-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200/80 group-hover:bg-[#0B4FD9] group-hover:text-white group-hover:ring-[#0B4FD9]">
                      <Plus className="h-3.5 w-3.5" />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Connector Arrow Types (Plug Base -> Top) */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-card">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                2. Connector Arrow Style
              </h2>
              <ArrowDown className="h-3.5 w-3.5 text-[#0B4FD9]" />
            </div>

            <div className="space-y-2">
              {(Object.keys(CONNECTOR_META) as ConnectorType[]).map((type) => {
                const meta = CONNECTOR_META[type];
                const active = activeConnectorType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setActiveConnectorType(type)}
                    className={`w-full rounded-2xl border p-2.5 text-left transition ${
                      active
                        ? "border-[#0B4FD9] bg-blue-50/70 shadow-sm ring-1 ring-[#0B4FD9]/30"
                        : "border-slate-200/80 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">
                        {meta.label}
                      </span>
                      <svg className="h-3.5 w-12" viewBox="0 0 48 14">
                        <line
                          x1="2"
                          y1="7"
                          x2="38"
                          y2="7"
                          stroke={meta.stroke}
                          strokeWidth="2.4"
                          strokeDasharray={meta.dash}
                        />
                        <polygon
                          points="38,3 46,7 38,11"
                          fill={meta.stroke}
                        />
                      </svg>
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-slate-500">
                      {meta.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600 ring-1 ring-slate-200/70">
              <strong>How to connect:</strong> Drag (or click) the{" "}
              <span className="font-semibold text-[#0B4FD9]">
                bottom circle
              </span>{" "}
              at the base of an upper box and plug it into the{" "}
              <span className="font-semibold text-[#0B4FD9]">top circle</span>{" "}
              of the box below it.
            </div>
          </div>

          {/* 3. Selected Box / Arrow Inspector */}
          {selectedNode && (
            <div className="space-y-3 rounded-3xl border border-blue-200 bg-white p-4 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#0B4FD9]">
                  Edit Selected Box &amp; Portal
                </h2>
                <button
                  type="button"
                  onClick={deleteSelectedNode}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-100"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>

              <div>
                <label className="label-apple">Role / Department Title</label>
                <input
                  type="text"
                  value={selectedNode.title}
                  onChange={(e) =>
                    updateSelectedNode({ title: e.target.value })
                  }
                  className="input-apple py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="label-apple">
                  Login Portal Assigned (Counts Toward Portals)
                </label>
                <select
                  value={
                    STANDARD_PORTALS.some(
                      (p) => p.name === selectedNode.portal
                    )
                      ? selectedNode.portal
                      : "__custom__"
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "__custom__") return;
                    const found = STANDARD_PORTALS.find((p) => p.name === val);
                    updateSelectedNode({
                      portal: val,
                      portalColor: found?.color || selectedNode.portalColor,
                    });
                  }}
                  className="input-apple mb-1.5 py-1.5 text-xs"
                >
                  {STANDARD_PORTALS.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                  <option value="__custom__">Custom Portal Name...</option>
                </select>
                <input
                  type="text"
                  value={selectedNode.portal}
                  onChange={(e) =>
                    updateSelectedNode({ portal: e.target.value })
                  }
                  placeholder="Or type custom login portal name..."
                  className="input-apple py-1.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label-apple">Headcount</label>
                  <input
                    type="text"
                    value={selectedNode.headcount}
                    onChange={(e) =>
                      updateSelectedNode({ headcount: e.target.value })
                    }
                    placeholder="e.g., 12"
                    className="input-apple py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="label-apple">Badge Color</label>
                  <select
                    value={selectedNode.portalColor}
                    onChange={(e) =>
                      updateSelectedNode({
                        portalColor: e.target.value as PortalColorKey,
                      })
                    }
                    className="input-apple py-1.5 text-xs"
                  >
                    <option value="blue">Royal Blue</option>
                    <option value="indigo">Indigo</option>
                    <option value="emerald">Emerald</option>
                    <option value="amber">Amber</option>
                    <option value="violet">Violet</option>
                    <option value="rose">Rose</option>
                    <option value="slate">Slate</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="label-apple">Approval / Scope Notes</label>
                <textarea
                  rows={2}
                  value={selectedNode.subtitle}
                  onChange={(e) =>
                    updateSelectedNode({ subtitle: e.target.value })
                  }
                  className="input-apple resize-y py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="label-apple">RBAC Permissions</label>
                <div className="flex flex-wrap gap-1">
                  {RBAC_PERMISSION_OPTIONS.map((perm) => {
                    const active = selectedNode.permissions.includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        onClick={() => {
                          const nextPerms = active
                            ? selectedNode.permissions.filter((p) => p !== perm)
                            : [...selectedNode.permissions, perm];
                          updateSelectedNode({ permissions: nextPerms });
                        }}
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition ${
                          active
                            ? "bg-[#0B4FD9] text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {perm}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {selectedEdge && (
            <div className="space-y-3 rounded-3xl border border-indigo-200 bg-white p-4 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  Edit Connector Arrow
                </h2>
                <button
                  type="button"
                  onClick={deleteSelectedEdge}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-100"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove Arrow
                </button>
              </div>

              <div>
                <label className="label-apple">Arrow Relationship Type</label>
                <select
                  value={selectedEdge.connectorType}
                  onChange={(e) => {
                    const nextType = e.target.value as ConnectorType;
                    const nextEdges = edges.map((ed) =>
                      ed.id === selectedEdge.id
                        ? {
                            ...ed,
                            connectorType: nextType,
                            label: CONNECTOR_META[nextType].shortTag,
                          }
                        : ed
                    );
                    scheduleSave(nodes, nextEdges, notes);
                  }}
                  className="input-apple py-1.5 text-xs"
                >
                  <option value="direct">Direct Hierarchy (Solid)</option>
                  <option value="dotted">Dotted-Line / Matrix (Dashed)</option>
                  <option value="approval">Maker-Checker Approval</option>
                </select>
              </div>

              <div>
                <label className="label-apple">Arrow Label</label>
                <input
                  type="text"
                  value={selectedEdge.label}
                  onChange={(e) => {
                    const nextEdges = edges.map((ed) =>
                      ed.id === selectedEdge.id
                        ? { ...ed, label: e.target.value }
                        : ed
                    );
                    scheduleSave(nodes, nextEdges, notes);
                  }}
                  placeholder="e.g., Approves Leave & OT"
                  className="input-apple py-1.5 text-xs"
                />
              </div>
            </div>
          )}
        </aside>

        {/* RIGHT FULL BLANK STUDIO CANVAS */}
        <div className="lg:col-span-9">
          <div
            ref={canvasRef}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }}
            onDrop={(e) => {
              e.preventDefault();
              const presetId = e.dataTransfer.getData("application/aeon-preset");
              const preset =
                ROLE_PRESETS.find((p) => p.id === presetId) || ROLE_PRESETS[0];
              const coords = clientToCanvasCoords(e.clientX, e.clientY);
              addNodeFromPreset(preset, coords);
            }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedNodeId(null);
                setSelectedEdgeId(null);
                if (connectingFromId) {
                  setConnectingFromId(null);
                  setPointerCanvasPos(null);
                  return;
                }
                setPanningCanvas({
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  origPanX: pan.x,
                  origPanY: pan.y,
                });
              }
            }}
            className="relative h-[700px] w-full select-none overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-card"
            style={{
              backgroundImage:
                "radial-gradient(circle, #CBD5E1 1.15px, transparent 1.15px)",
              backgroundSize: `${22 * zoom}px ${22 * zoom}px`,
              backgroundPosition: `${pan.x}px ${pan.y}px`,
            }}
          >
            {/* Floating Canvas Controls (Top Right) */}
            <div className="absolute right-4 top-4 z-20 flex items-center gap-1.5 rounded-2xl border border-slate-200/90 bg-white/90 p-1.5 shadow-sm backdrop-blur-md">
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.max(0.55, Number((z - 0.1).toFixed(2))))
                }
                className="rounded-xl p-1.5 text-slate-600 hover:bg-slate-100"
                title="Zoom Out"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[44px] text-center text-[11px] font-semibold text-slate-700">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.min(1.45, Number((z + 0.1).toFixed(2))))
                }
                className="rounded-xl p-1.5 text-slate-600 hover:bg-slate-100"
                title="Zoom In"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <div className="h-4 w-px bg-slate-200" />
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="rounded-xl p-1.5 text-slate-600 hover:bg-slate-100"
                title="Reset View"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              {nodes.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Clear all boxes and connector arrows on this canvas?"
                      )
                    ) {
                      setSelectedNodeId(null);
                      setSelectedEdgeId(null);
                      scheduleSave([], [], notes);
                    }
                  }}
                  className="rounded-xl p-1.5 text-rose-500 hover:bg-rose-50"
                  title="Clear Studio Canvas"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Active Connecting Mode Pill Banner */}
            {connectingFromNode && (
              <div className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full bg-[#0B4FD9] px-4 py-1.5 text-xs font-semibold text-white shadow-lg">
                Plugging{" "}
                <strong>
                  {CONNECTOR_META[activeConnectorType].shortTag} Arrow
                </strong>{" "}
                from <strong>{connectingFromNode.title}</strong> — drop onto the
                top circle of the box below (Esc to cancel)
              </div>
            )}

            {/* Empty Studio Hint Overlay */}
            {nodes.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                <div className="pointer-events-auto max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-7 shadow-soft backdrop-blur-sm">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#0B4FD9]">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    Blank Company Hierarchy &amp; RBAC Studio
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                    Drag any <strong>Role / Text Box</strong> from the left
                    sidebar onto this studio space, then plug connector arrows
                    from a top box&apos;s base into a lower box&apos;s top to
                    discover their exact <strong>RBAC &amp; Login Portals</strong>.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleLoadStarterHierarchy}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Load Starter Hierarchy Template
                    </button>
                    <button
                      type="button"
                      onClick={() => addNodeFromPreset(ROLE_PRESETS[0])}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Drop Blank Box
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Transformed Pan & Zoom Layer */}
            <div
              className="pointer-events-none absolute inset-0 origin-top-left"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              }}
            >
              {/* SVG Connector Arrows Layer */}
              <svg
                className="pointer-events-none overflow-visible"
                width="4000"
                height="3000"
              >
                <defs>
                  <marker
                    id="arrow-direct"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0B4FD9" />
                  </marker>
                  <marker
                    id="arrow-dotted"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#6366F1" />
                  </marker>
                  <marker
                    id="arrow-approval"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#059669" />
                  </marker>
                </defs>

                {edges.map((edge) => {
                  const fromNode = nodes.find((n) => n.id === edge.fromNodeId);
                  const toNode = nodes.find((n) => n.id === edge.toNodeId);
                  if (!fromNode || !toNode) return null;

                  // Base of top box -> Top of lower box
                  const x1 = fromNode.x + NODE_WIDTH / 2;
                  const y1 = fromNode.y + NODE_HEIGHT;
                  const x2 = toNode.x + NODE_WIDTH / 2;
                  const y2 = toNode.y;

                  const d = buildConnectorPath(x1, y1, x2, y2);
                  const meta =
                    CONNECTOR_META[edge.connectorType] || CONNECTOR_META.direct;
                  const isSelected = selectedEdgeId === edge.id;
                  const midX = (x1 + x2) / 2;
                  const midY = (y1 + y2) / 2;

                  return (
                    <g
                      key={edge.id}
                      className="pointer-events-auto cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEdgeId(edge.id);
                        setSelectedNodeId(null);
                      }}
                    >
                      {/* Wide transparent hit target */}
                      <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={16}
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={meta.stroke}
                        strokeWidth={isSelected ? 3.4 : 2.3}
                        strokeDasharray={meta.dash}
                        markerEnd={`url(#arrow-${edge.connectorType})`}
                      />
                      {edge.label && (
                        <foreignObject
                          x={midX - 64}
                          y={midY - 12}
                          width={128}
                          height={24}
                        >
                          <div className="flex items-center justify-center">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[9.5px] font-bold shadow-xs ${
                                meta.badgeCls
                              } ${isSelected ? "ring-2 ring-slate-900" : ""}`}
                            >
                              {edge.label}
                            </span>
                          </div>
                        </foreignObject>
                      )}
                    </g>
                  );
                })}

                {/* Live Wire Preview While Dragging from Base Port */}
                {connectingFromNode && pointerCanvasPos && (
                  <path
                    d={buildConnectorPath(
                      connectingFromNode.x + NODE_WIDTH / 2,
                      connectingFromNode.y + NODE_HEIGHT,
                      pointerCanvasPos.x,
                      pointerCanvasPos.y
                    )}
                    fill="none"
                    stroke={CONNECTOR_META[activeConnectorType].stroke}
                    strokeWidth={2.5}
                    strokeDasharray={
                      CONNECTOR_META[activeConnectorType].dash || "4 3"
                    }
                    markerEnd={`url(#arrow-${activeConnectorType})`}
                  />
                )}
              </svg>

              {/* Draggable Role / Text Boxes */}
              {nodes.map((node) => {
                const isSelected = selectedNodeId === node.id;
                const style =
                  PORTAL_BADGE_STYLES[node.portalColor] ||
                  PORTAL_BADGE_STYLES.slate;
                const isTopSocketHighlighted =
                  connectingFromId !== null &&
                  connectingFromId !== node.id &&
                  hoveredTargetTopId === node.id;

                return (
                  <div
                    key={node.id}
                    style={{
                      left: node.x,
                      top: node.y,
                      width: NODE_WIDTH,
                      height: NODE_HEIGHT,
                    }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setSelectedNodeId(node.id);
                      setSelectedEdgeId(null);
                      const targetTag = (e.target as HTMLElement).tagName;
                      if (targetTag === "INPUT" || targetTag === "BUTTON") {
                        return;
                      }
                      setDraggingNode({
                        id: node.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: node.x,
                        origY: node.y,
                      });
                    }}
                    className={`pointer-events-auto absolute flex flex-col justify-between rounded-2xl border bg-white p-3.5 transition-shadow ${
                      isSelected
                        ? `border-[#0B4FD9] shadow-lg ring-2 ${style.ring}`
                        : `${style.border} shadow-card hover:shadow-md`
                    }`}
                  >
                    {/* TOP INPUT SOCKET (Receives arrow from upper box's base) */}
                    <button
                      type="button"
                      title="Top Input Port — Plug arrow from upper box here"
                      onMouseEnter={() => {
                        if (connectingFromId && connectingFromId !== node.id) {
                          setHoveredTargetTopId(node.id);
                        }
                      }}
                      onMouseLeave={() => {
                        if (hoveredTargetTopId === node.id) {
                          setHoveredTargetTopId(null);
                        }
                      }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        if (connectingFromId && connectingFromId !== node.id) {
                          completeConnection(connectingFromId, node.id);
                        }
                      }}
                      className={`absolute -top-2.5 left-1/2 z-10 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border-2 bg-white transition ${
                        isTopSocketHighlighted
                          ? "scale-125 border-[#0B4FD9] bg-blue-100 ring-4 ring-blue-400/30"
                          : connectingFromId && connectingFromId !== node.id
                            ? "border-[#0B4FD9] ring-2 ring-blue-200"
                            : "border-slate-300 hover:border-[#0B4FD9]"
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                    </button>

                    {/* Login Portal Pill + Headcount */}
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`inline-flex max-w-[155px] items-center gap-1 truncate rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${style.badge}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`}
                        />
                        <span className="truncate">{node.portal}</span>
                      </span>
                      {node.headcount && (
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          ×{node.headcount}
                        </span>
                      )}
                    </div>

                    {/* Inline Editable Role Title & Scope Subtitle */}
                    <div className="my-1">
                      <input
                        type="text"
                        value={node.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          const nextNodes = nodes.map((n) =>
                            n.id === node.id ? { ...n, title: val } : n
                          );
                          scheduleSave(nextNodes, edges, notes);
                        }}
                        className="w-full truncate bg-transparent text-xs font-bold text-slate-900 outline-none focus:rounded focus:bg-slate-50 focus:px-1"
                      />
                      <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-slate-500">
                        {node.subtitle || "Click to configure RBAC & portal..."}
                      </p>
                    </div>

                    {/* RBAC Permission Micro-Tags */}
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex flex-wrap gap-1 overflow-hidden">
                        {node.permissions.slice(0, 2).map((p) => (
                          <span
                            key={p}
                            className="truncate rounded bg-slate-100 px-1.5 py-0.2 text-[9px] font-medium text-slate-600"
                          >
                            {p}
                          </span>
                        ))}
                        {node.permissions.length > 2 && (
                          <span className="rounded bg-slate-100 px-1 text-[9px] font-semibold text-slate-500">
                            +{node.permissions.length - 2}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* BOTTOM BASE OUTPUT PORT (Plug arrow out of base -> lower box's top) */}
                    <button
                      type="button"
                      title="Base Output Port — Drag or click to connect to a lower box's top"
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setConnectingFromId(node.id);
                        setPointerCanvasPos({
                          x: node.x + NODE_WIDTH / 2,
                          y: node.y + NODE_HEIGHT + 12,
                        });
                      }}
                      className={`absolute -bottom-2.5 left-1/2 z-10 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border-2 shadow-xs transition ${
                        connectingFromId === node.id
                          ? "scale-125 border-[#0B4FD9] bg-[#0B4FD9] text-white ring-4 ring-blue-400/30"
                          : "border-[#0B4FD9] bg-white text-[#0B4FD9] hover:scale-110 hover:bg-[#0B4FD9] hover:text-white"
                      }`}
                    >
                      <Plus className="h-2.5 w-2.5 stroke-[3]" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom RBAC & Login Portal Architecture Notes */}
          <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
            <label className="label-apple">
              RBAC &amp; Login Portal Architecture Notes for {client.company_name}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => scheduleSave(nodes, edges, e.target.value)}
              placeholder="e.g., Super Admin & HR share unified Admin shell with role-gated payroll tab; Managers & Employees share Self-Service portal with conditional Team Approvals tab..."
              className="input-apple resize-y text-xs"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
