from hashlib import sha256
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, status
from fastapi.exceptions import RequestValidationError
from pydantic import StrictBool, StringConstraints, ValidationError

from apps.api.discovery import Pagination
from apps.api.projects import Identifier, Input, Name, RevisionInput
from core import knowledge
from apps.api.write_operations import write_transaction
from core.database import transaction


router = APIRouter(prefix="/projects/{project_id}/knowledge")
ChunkId = Annotated[str, Path(pattern=r"^[0-9a-f]{64}$")]
_MAX_UPLOAD_BODY = knowledge.MAX_BASE64_CHARS + 4096


class DocumentInput(Input):
    title: Name
    file_name: Annotated[str, StringConstraints(min_length=1, max_length=255)]
    file_base64: Annotated[str, StringConstraints(min_length=1, max_length=knowledge.MAX_BASE64_CHARS)]
    provider_eligible: StrictBool = False


class DocumentRevisionInput(DocumentInput, RevisionInput):
    pass


async def _read_upload(request, model):
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > _MAX_UPLOAD_BODY:
            raise HTTPException(413, "Upload a document no larger than 2 MiB.")
        body.extend(chunk)
    try:
        payload = model.model_validate_json(body)
    except ValidationError:
        raise RequestValidationError([]) from None
    if "write-operation-id" in request.headers:
        request.state.write_body_digest = sha256(body).hexdigest()
    return payload


async def _document_payload(request: Request) -> DocumentInput:
    return await _read_upload(request, DocumentInput)


async def _revision_payload(request: Request) -> DocumentRevisionInput:
    return await _read_upload(request, DocumentRevisionInput)


@router.get("/documents")
def list_documents(project_id: Identifier, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return knowledge.list_documents(connection, project_id, page.limit, page.offset, page.include_archived)


@router.post("/documents", status_code=status.HTTP_201_CREATED)
def create_document(project_id: Identifier, payload: Annotated[DocumentInput, Depends(_document_payload)], request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(knowledge.create_document(connection, project_id, payload.model_dump()))


@router.get("/documents/{source_id}/revisions")
def list_revisions(project_id: Identifier, source_id: Identifier, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return knowledge.list_revisions(connection, project_id, source_id, page.limit, page.offset)


@router.post("/documents/{source_id}/revisions", status_code=status.HTTP_201_CREATED)
def revise_document(
    project_id: Identifier, source_id: Identifier, request: Request,
    payload: Annotated[DocumentRevisionInput, Depends(_revision_payload)],
) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(knowledge.revise_document(
            connection, project_id, source_id, payload.revision, payload.model_dump(exclude={"revision"}),
        ))


@router.post("/documents/{source_id}/archive")
def archive_document(project_id: Identifier, source_id: Identifier, payload: RevisionInput, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(knowledge.archive_document(connection, project_id, source_id, payload.revision))


@router.get("/search")
def search(
    project_id: Identifier, request: Request, q: Annotated[str, Query(min_length=1, max_length=knowledge.MAX_QUERY_CHARS)],
    limit: Annotated[int, Query(ge=1, le=50)] = 10, source_id: Annotated[str | None, Query(min_length=1, max_length=128)] = None,
    revision: Annotated[int | None, Query(ge=1, le=2**63 - 1)] = None,
) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return knowledge.search(connection, project_id, q, limit, source_id=source_id, revision=revision)


@router.post("/citations/{chunk_id}/evidence", status_code=status.HTTP_201_CREATED)
def create_evidence(project_id: Identifier, chunk_id: ChunkId, payload: Input, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(knowledge.create_evidence(connection, project_id, chunk_id))
