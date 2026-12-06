from typing import Annotated, Literal

from fastapi import APIRouter, Request, Response, status
from pydantic import Field

from apps.api.discovery import MediumText, Pagination, Version
from apps.api.localization import request_locale
from apps.api.projects import Identifier, Input, Name
from core import reports
from apps.api.write_operations import write_transaction
from core.database import transaction
from core.localization import ENGLISH_LOCALE

router = APIRouter(prefix="/projects/{project_id}/exports")
FileFormat = Literal["csv", "md", "html"]
MEDIA_TYPES = {"csv": "text/csv", "md": "text/markdown", "html": "text/html"}


class ExportInput(Input):
    assessment_id: Identifier
    assessment_revision: Version
    scenario_id: Identifier
    scenario_revision: Version
    risks: Annotated[list[MediumText], Field(max_length=100)]


class ApprovalInput(Input):
    reviewer: Name
    reason: MediumText


@router.get("")
def list_exports(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return reports.list_exports(connection, project_id, page.limit, page.offset)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_export(project_id: str, payload: ExportInput, request: Request) -> dict:
    locale = request_locale(request, default=ENGLISH_LOCALE)
    with write_transaction(request, variant=locale) as (connection, write):
        return write.capture(reports.create_export(
            connection, project_id, payload.model_dump(exclude={"risks"}), payload.risks,
            locale=locale,
        ))


@router.get("/{export_id}")
def get_export(project_id: str, export_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return reports.get_export(connection, project_id, export_id)


@router.post("/{export_id}/approve", status_code=status.HTTP_201_CREATED)
def approve_export(project_id: str, export_id: str, payload: ApprovalInput, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(reports.approve_export(connection, project_id, export_id, payload.reviewer, payload.reason))


@router.get("/{export_id}/files/{format_name}")
def get_file(project_id: str, export_id: str, format_name: FileFormat, request: Request) -> Response:
    with transaction(request.app.state.settings.database) as connection:
        payload = reports.get_file(connection, project_id, export_id, format_name)
    return Response(payload, media_type=MEDIA_TYPES[format_name], headers={
        "Content-Disposition": f'attachment; filename="retail-workbench-report.{format_name}"',
    })
