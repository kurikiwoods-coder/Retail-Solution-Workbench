from typing import Literal

from fastapi import APIRouter, Request, status

from apps.api.discovery import Version
from apps.api.projects import Identifier, Input
from core import traceability
from apps.api.write_operations import write_transaction
from core.database import transaction


router = APIRouter(prefix="/projects/{project_id}/traceability")


class TraceEdgeInput(Input):
    source_requirement_id: Identifier
    source_revision: Version
    target_requirement_id: Identifier
    target_revision: Version
    relation: Literal["DEPENDS_ON", "REFINES"]


@router.get("")
def graph(project_id: Identifier, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return traceability.graph(connection, project_id)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_edge(project_id: Identifier, payload: TraceEdgeInput, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(traceability.create_edge(connection, project_id, payload.model_dump()))


@router.get("/impact/{requirement_id}")
def change_impact(project_id: Identifier, requirement_id: Identifier, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return traceability.impact(connection, project_id, requirement_id)
