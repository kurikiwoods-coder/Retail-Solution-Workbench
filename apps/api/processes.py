from typing import Annotated, Literal

from fastapi import APIRouter, Request, Response, status
from pydantic import Field, StringConstraints

from apps.api.discovery import Pagination, PathVersion, Version
from apps.api.projects import Identifier, Input, Name
from core import processes
from apps.api.write_operations import write_transaction
from core.database import transaction


router = APIRouter(prefix="/projects/{project_id}/processes")
Kind = Literal["AS_IS", "TO_BE"]
NodeID = Annotated[str, StringConstraints(pattern=processes.NODE_ID_PATTERN)]
EdgeLabel = Annotated[str, StringConstraints(strip_whitespace=True, max_length=processes.LABEL_LIMIT)]
ExpectedVersion = Annotated[int, Field(strict=True, ge=0, le=2**63 - 1)]


class RequirementPin(Input):
    requirement_id: Identifier
    revision: Version


class ProcessNode(Input):
    id: NodeID
    label: Name
    evidence_ids: Annotated[list[Identifier], Field(max_length=processes.MAX_NODE_REFERENCES)] = Field(default_factory=list)
    requirements: Annotated[list[RequirementPin], Field(max_length=processes.MAX_NODE_REFERENCES)] = Field(default_factory=list)


class ProcessEdge(Input):
    source: NodeID
    target: NodeID
    label: EdgeLabel = ""


class RevisionInput(Input):
    revision: ExpectedVersion
    title: Name
    nodes: Annotated[list[ProcessNode], Field(min_length=1, max_length=processes.MAX_NODES)]
    edges: Annotated[list[ProcessEdge], Field(max_length=processes.MAX_EDGES)]


@router.get("/{kind}/revisions")
def list_revisions(project_id: Identifier, kind: Kind, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return processes.list_revisions(connection, project_id, kind, page.limit, page.offset)


@router.post("/{kind}/revisions", status_code=status.HTTP_201_CREATED)
def create_revision(project_id: Identifier, kind: Kind, payload: RevisionInput, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(processes.create_revision(connection, project_id, kind, payload.revision, payload.model_dump(exclude={"revision"})))


@router.get("/{kind}/revisions/{revision}")
def get_revision(project_id: Identifier, kind: Kind, revision: PathVersion, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return processes.require_revision(connection, project_id, kind, revision)


@router.get("/{kind}/revisions/{revision}/diagram.svg")
def get_diagram(project_id: Identifier, kind: Kind, revision: PathVersion, request: Request) -> Response:
    with transaction(request.app.state.settings.database) as connection:
        diagram = processes.get_diagram(connection, project_id, kind, revision)
    return Response(diagram, media_type="image/svg+xml", headers={
        "Content-Disposition": f'inline; filename="{kind.lower().replace("_", "-")}-v{revision}.svg"',
    })
