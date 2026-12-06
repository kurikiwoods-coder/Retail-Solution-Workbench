from typing import Annotated, Literal

from fastapi import APIRouter, Request, Response, status
from pydantic import Field, StrictBool, StringConstraints, model_validator

from apps.api.discovery import MediumText, Pagination, Version
from apps.api.localization import request_locale
from apps.api.projects import Identifier, Input, Name
from core import solutions
from apps.api.write_operations import write_transaction
from core.database import transaction
from core.localization import ENGLISH_LOCALE


router = APIRouter(prefix="/projects/{project_id}/solutions/proposals")
FileFormat = Literal["DOCX", "HTML", "AS_IS_SVG", "TO_BE_SVG"]
Prose = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000, pattern=r"^[^\x00]+$")]
FILES = {
    "DOCX": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "retail-proposal.docx"),
    "HTML": ("text/html", "retail-proposal.html"),
    "AS_IS_SVG": ("image/svg+xml", "as-is.svg"),
    "TO_BE_SVG": ("image/svg+xml", "to-be.svg"),
}


class Pin(Input):
    id: Identifier
    revision: Version


class Option(Input):
    title: Name
    description: Prose
    selected: StrictBool
    capabilities: Annotated[list[Pin], Field(max_length=20)]
    requirements: Annotated[list[Pin], Field(max_length=20)]
    evidence_ids: Annotated[list[Identifier], Field(max_length=20)]

    @model_validator(mode="after")
    def unique_references(self):
        for pins in (self.capabilities, self.requirements):
            if len({pin.id for pin in pins}) != len(pins):
                raise ValueError("Each entity can be referenced once per option.")
        if len(set(self.evidence_ids)) != len(self.evidence_ids):
            raise ValueError("Each evidence item can be referenced once per option.")
        return self


class ProposalInput(Input):
    title: Name
    as_is_revision: Version
    to_be_revision: Version
    options: Annotated[list[Option], Field(min_length=1, max_length=8)]
    scope: Prose
    exclusions: Prose
    assumptions: Prose
    dependencies: Prose
    risks: Prose
    roadmap: Prose
    acceptance_criteria: Prose

    @model_validator(mode="after")
    def select_option(self):
        if sum(option.selected for option in self.options) != 1:
            raise ValueError("Select exactly one proposed option.")
        return self


class ApprovalInput(Input):
    reviewer: Name
    rationale: MediumText


@router.get("")
def list_proposals(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return solutions.list_proposals(connection, project_id, page.limit, page.offset)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_proposal(project_id: str, payload: ProposalInput, request: Request) -> dict:
    locale = request_locale(request, default=ENGLISH_LOCALE)
    with write_transaction(request, variant=locale) as (connection, write):
        return write.capture(solutions.create(
            connection, project_id, payload.model_dump(),
            locale=locale,
        ))


@router.get("/{proposal_id}")
def get_proposal(project_id: str, proposal_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return solutions.get_proposal(connection, project_id, proposal_id)


@router.post("/{proposal_id}/approve", status_code=status.HTTP_201_CREATED)
def approve_proposal(project_id: str, proposal_id: str, payload: ApprovalInput, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(solutions.approve(connection, project_id, proposal_id, payload.reviewer, payload.rationale))


@router.get("/{proposal_id}/files/{format_name}")
def get_file(project_id: str, proposal_id: str, format_name: FileFormat, request: Request) -> Response:
    with transaction(request.app.state.settings.database) as connection:
        content = solutions.get_file(connection, project_id, proposal_id, format_name)
    media_type, filename = FILES[format_name]
    disposition = "inline" if format_name == "HTML" else "attachment"
    return Response(content, media_type=media_type, headers={
        "Content-Disposition": f'{disposition}; filename="{filename}"',
    })
