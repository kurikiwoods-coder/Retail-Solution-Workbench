from typing import Annotated, Literal

from fastapi import APIRouter, Request, status
from pydantic import StrictBool, StringConstraints, model_validator

from apps.api.discovery import Dimension, MediumText, Pagination, Version
from apps.api.localization import request_locale
from apps.api.projects import Identifier, Input, Name
from core import knowledge_candidates, knowledge_provider
from apps.api.write_operations import request_operation, write_transaction
from core.database import transaction
from core.projects import require_project


router = APIRouter(prefix="/projects/{project_id}/knowledge")


class RunInput(Input):
    task: Literal["REQUIREMENT", "FIT_GAP"]
    query: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    authorized: StrictBool
    requirement_id: Identifier | None = None
    requirement_revision: Version | None = None

    @model_validator(mode="after")
    def validate_requirement_pin(self):
        pins = (self.requirement_id, self.requirement_revision)
        if any((pin is not None) != (self.task == "FIT_GAP") for pin in pins):
            raise ValueError("Fit-Gap runs require a pinned requirement revision.")
        if "\x00" in self.query:
            raise ValueError("Invalid query.")
        return self


class CandidateReviewInput(Input):
    decision: Literal["APPROVED", "EDITED", "REJECTED"]
    reviewer: Name
    rationale: MediumText
    statement: MediumText | None = None
    category: Dimension | None = None
    priority: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] | None = None
    acceptance_criterion: MediumText | None = None


@router.get("/provider")
def provider_info(project_id: str, request: Request) -> dict:
    settings = request.app.state.settings
    with transaction(settings.database) as connection:
        require_project(connection, project_id)
        kind = knowledge_provider.provider_kind(settings.provider_mode, settings.provider_model)
        return {"enabled": kind is not None, "kind": kind}


@router.get("/runs")
def list_runs(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return knowledge_candidates.list_runs(connection, project_id, page.limit, page.offset)


@router.post("/runs", status_code=status.HTTP_201_CREATED)
def run_provider(project_id: str, payload: RunInput, request: Request) -> dict:
    settings = request.app.state.settings
    kind = knowledge_provider.provider_kind(settings.provider_mode, settings.provider_model)
    locale = request_locale(request)
    return knowledge_candidates.run(
        settings.database, project_id, payload.model_dump(), kind, settings.provider_model,
        locale=locale, operation=request_operation(request, variant=locale),
    )


@router.get("/candidates")
def list_candidates(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return knowledge_candidates.list_candidates(connection, project_id, page.limit, page.offset)


@router.post("/candidates/{candidate_id}/review", status_code=status.HTTP_201_CREATED)
def review_candidate(project_id: str, candidate_id: str, payload: CandidateReviewInput, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(knowledge_candidates.review(connection, project_id, candidate_id, payload.model_dump()))
