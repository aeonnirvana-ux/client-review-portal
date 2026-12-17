from __future__ import annotations

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class AuthPasswordRequest(BaseModel):
    password: str = Field(..., min_length=1, max_length=200)


class QuestionAnswerPayload(BaseModel):
    pills: List[str] = Field(default_factory=list)
    text: str = ""
    checked: bool = False


class ReviewSavePayload(BaseModel):
    reference_code: str = ""
    review_date: str = ""
    representative_name: str = ""
    representative_role: str = ""
    current_pain_points: str = ""
    primary_goals: str = ""
    answers: Dict[str, QuestionAnswerPayload] = Field(default_factory=dict)
    answered_count: int = 0
    total_questions: int = 26
    status: str = "in_progress"
    mark_exported: bool = False


class TreeNodePayload(BaseModel):
    id: str
    title: str
    subtitle: str = ""
    portal: str = "Employee Portal"
    portalColor: str = "slate"
    headcount: str = ""
    permissions: List[str] = Field(default_factory=list)
    x: float
    y: float


class TreeEdgePayload(BaseModel):
    id: str
    fromNodeId: str
    toNodeId: str
    connectorType: str = "direct"  # "direct" | "dotted" | "approval"
    label: str = ""


class TreeSavePayload(BaseModel):
    nodes: List[TreeNodePayload] = Field(default_factory=list)
    edges: List[TreeEdgePayload] = Field(default_factory=list)
    notes: str = ""
