from typing import Annotated, Literal

from fastapi import APIRouter, Query, Request, status
from pydantic import Field, StrictBool

from apps.api.discovery import Dimension, MediumText, Pagination, Version
from apps.api.projects import Identifier, Input, Name, RevisionInput, Text
from core import fit_gap, requirements
from core.database import transaction

router = APIRouter(prefix="/projects/{project_id}")
Category = Literal["STANDARD", "CONFIGURATION", "INTEGRATION", "CUSTOMIZATION", "UNSUPPORTED", "UNKNOWN"]
Identifiers = Annotated[list[Identifier], Field(max_length=50)]


class RequirementInput(Input):
    statement: MediumText
    category: Dimension
    stakeholder_id: Identifier | None = None
    priority: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    acceptance_criterion: MediumText
    in_scope: StrictBool
    evidence_ids: Identifiers


class RequirementRevisionInput(RequirementInput, RevisionInput):
    pass


class CapabilityInput(Input):
    product: Name
    module: Name
    product_version: Name
    statement: MediumText
    constraints: Text
    source_revision_id: Identifier
    validity: Literal["ACTIVE", "RETIRED"]
    verification_state: Literal["UNVERIFIED", "VERIFIED"]


class CapabilityRevisionInput(CapabilityInput, RevisionInput):
    pass


class CandidateInput(RevisionInput):
    capability_id: Identifier
    capability_revision: Version


class ReviewInput(RevisionInput):
    previous_review_id: Identifier | None
    candidate_ids: Identifiers
    status: Literal["APPROVED", "REJECTED"]
    category: Category
    reviewer: Name
    rationale: MediumText
    assumptions: Text
    constraints: Text
    critical_blocker: StrictBool


@router.get("/requirements")
def list_requirements(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return requirements.list_requirements(connection, project_id, page.limit, page.offset)


@router.post("/requirements", status_code=status.HTTP_201_CREATED)
def create_requirement(project_id: str, payload: RequirementInput, request: Request) -> dict:
    with transaction(request.app.state.settings.database, write=True) as connection:
        return requirements.create_requirement(connection, project_id, payload.model_dump())


@router.get("/requirements/{requirement_id}")
def get_requirement(project_id: str, requirement_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return requirements.require_requirement(connection, project_id, requirement_id)


@router.get("/requirements/{requirement_id}/revisions")
def list_requirement_revisions(project_id: str, requirement_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return requirements.list_requirement_revisions(connection, project_id, requirement_id, page.limit, page.offset)


@router.post("/requirements/{requirement_id}/revisions", status_code=status.HTTP_201_CREATED)
def revise_requirement(project_id: str, requirement_id: str, payload: RequirementRevisionInput, request: Request) -> dict:
    with transaction(request.app.state.settings.database, write=True) as connection:
        return requirements.revise_requirement(
            connection, project_id, requirement_id, payload.revision, payload.model_dump(exclude={"revision"}),
        )


@router.get("/capabilities")
def list_capabilities(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return requirements.list_capabilities(connection, project_id, page.limit, page.offset)


@router.post("/capabilities", status_code=status.HTTP_201_CREATED)
def create_capability(project_id: str, payload: CapabilityInput, request: Request) -> dict:
    with transaction(request.app.state.settings.database, write=True) as connection:
        return requirements.create_capability(connection, project_id, payload.model_dump())


@router.get("/capabilities/{capability_id}")
def get_capability(project_id: str, capability_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return requirements.require_capability(connection, project_id, capability_id)


@router.get("/capabilities/{capability_id}/revisions")
def list_capability_revisions(project_id: str, capability_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return requirements.list_capability_revisions(connection, project_id, capability_id, page.limit, page.offset)


@router.post("/capabilities/{capability_id}/revisions", status_code=status.HTTP_201_CREATED)
def revise_capability(project_id: str, capability_id: str, payload: CapabilityRevisionInput, request: Request) -> dict:
    with transaction(request.app.state.settings.database, write=True) as connection:
        return requirements.revise_capability(
            connection, project_id, capability_id, payload.revision, payload.model_dump(exclude={"revision"}),
        )


@router.get("/requirements/{requirement_id}/candidates")
def list_candidates(
    project_id: str, requirement_id: str, request: Request,
    revision: Annotated[int | None, Query(ge=1, le=2**63 - 1)] = None,
) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return fit_gap.list_candidates(connection, project_id, requirement_id, revision)


@router.post("/requirements/{requirement_id}/candidates", status_code=status.HTTP_201_CREATED)
def create_candidate(project_id: str, requirement_id: str, payload: CandidateInput, request: Request) -> dict:
    with transaction(request.app.state.settings.database, write=True) as connection:
        return fit_gap.create_candidate(connection, project_id, requirement_id, payload.model_dump())


@router.post("/requirements/{requirement_id}/candidates/suggest")
def suggest_candidates(project_id: str, requirement_id: str, payload: RevisionInput, request: Request) -> list[dict]:
    with transaction(request.app.state.settings.database, write=True) as connection:
        return fit_gap.suggest_candidates(connection, project_id, requirement_id, payload.revision)


@router.get("/requirements/{requirement_id}/reviews")
def list_reviews(project_id: str, requirement_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return fit_gap.list_reviews(connection, project_id, requirement_id, page.limit, page.offset)


@router.post("/requirements/{requirement_id}/reviews", status_code=status.HTTP_201_CREATED)
def create_review(project_id: str, requirement_id: str, payload: ReviewInput, request: Request) -> dict:
    with transaction(request.app.state.settings.database, write=True) as connection:
        return fit_gap.create_review(connection, project_id, requirement_id, payload.model_dump())


@router.get("/fit-gap")
def fit_gap_matrix(project_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return fit_gap.matrix(connection, project_id)
