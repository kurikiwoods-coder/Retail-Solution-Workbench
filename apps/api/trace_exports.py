from fastapi import APIRouter, Request, Response, status

from apps.api.discovery import Pagination
from apps.api.projects import Input
from core import trace_exports
from apps.api.write_operations import write_transaction
from core.database import transaction


router = APIRouter(prefix="/projects/{project_id}/traceability/exports")


@router.get("")
def list_exports(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return trace_exports.list_exports(connection, project_id, page.limit, page.offset)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_export(project_id: str, payload: Input, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(trace_exports.create_export(connection, project_id))


@router.get("/{export_id}/file")
def get_file(project_id: str, export_id: str, request: Request) -> Response:
    with transaction(request.app.state.settings.database) as connection:
        data = trace_exports.get_file(connection, project_id, export_id)
    return Response(data, media_type="text/plain", headers={
        "Content-Disposition": 'attachment; filename="retail-workbench-trace.sdoc"',
        "Cache-Control": "no-store",
    })
