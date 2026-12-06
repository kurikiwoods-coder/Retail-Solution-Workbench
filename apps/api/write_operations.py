import json
from collections.abc import Iterator
from contextlib import contextmanager
from hashlib import sha256
from sqlite3 import Connection
from typing import Literal

from fastapi import APIRouter, Request
from fastapi.exceptions import RequestValidationError
from pydantic import UUID4, BaseModel, TypeAdapter, ValidationError

from core.database import transaction
from core.write_operations import WriteOperation, get_receipt


router = APIRouter()
_uuid4 = TypeAdapter(UUID4)


class WriteReceipt(BaseModel):
    state: Literal["pending", "committed"]
    resource_id: str | None
    revision: int | None


def request_operation(request: Request, *, variant: str | None = None) -> WriteOperation | None:
    headers = request.headers.getlist("write-operation-id")
    if not headers:
        return None
    if len(headers) != 1:
        raise RequestValidationError([])
    try:
        operation_id = _uuid4.validate_python(headers[0])
    except ValidationError:
        raise RequestValidationError([]) from None
    envelope = json.dumps([request.method, request.scope["path"], request.state.write_body_digest, variant])
    return WriteOperation(str(operation_id), sha256(envelope.encode("utf-8")).hexdigest())


class WriteResult:
    def __init__(self, connection: Connection, operation: WriteOperation | None):
        self.connection = connection
        self.operation = operation
        self.captured = False

    def capture(self, result: dict | list) -> dict | list:
        if self.operation is not None:
            self.operation.complete(self.connection, result)
        self.captured = True
        return result


@contextmanager
def write_transaction(
    request: Request, *, variant: str | None = None,
) -> Iterator[tuple[Connection, WriteResult]]:
    operation = request_operation(request, variant=variant)
    with transaction(request.app.state.settings.database, write=True) as connection:
        if operation is not None:
            operation.reserve(connection)
        result = WriteResult(connection, operation)
        yield connection, result
        if not result.captured:
            raise RuntimeError("Write handler did not capture its result")


@router.get("/write-operations/{operation_id}", response_model=WriteReceipt)
def get_write_operation(operation_id: UUID4, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return get_receipt(connection, str(operation_id))
