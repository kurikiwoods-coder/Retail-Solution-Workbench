from typing import Annotated, Literal

from fastapi import APIRouter, Header, Query, Request, status
from pydantic import UUID4, BaseModel, ConfigDict, Field, StringConstraints, model_validator

from core import projects
from apps.api.write_operations import write_transaction
from core.database import transaction

router = APIRouter()
Name = Annotated[str, StringConstraints(
    strip_whitespace=True, min_length=1, max_length=100, pattern=r"^[^\x00]+$",
)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)]
Role = Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]
Identifier = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=128)]
StoreCount = Annotated[int, Field(strict=True, ge=1, le=1_000_000)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Page(BaseModel):
    limit: Annotated[int, Field(ge=1, le=200)] = 100
    offset: Annotated[int, Field(ge=0, le=2**63 - 1)] = 0
    include_archived: bool = False


class CustomerInput(Input):
    name: Name


class RevisionInput(Input):
    revision: Annotated[int, Field(strict=True, ge=1, le=2**63 - 1)]


class CustomerEdit(RevisionInput):
    name: Name


class ProjectFields(Input):
    customer_id: Identifier | None = None
    scope: Text = ""
    exclusions: Text = ""
    store_count: StoreCount | None = None
    systems: Text = ""
    assumptions: Text = ""


class ProjectInput(ProjectFields):
    name: Name


class EditInput(RevisionInput):
    name: Name | None = None

    @model_validator(mode="after")
    def require_changes(self):
        if self.model_fields_set == {"revision"}:
            raise ValueError("Provide one or more changes to update the record")
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("Name is required when changing the record name")
        return self

    def changes(self) -> dict:
        return self.model_dump(exclude={"revision"}, exclude_unset=True)


class ProjectEdit(ProjectFields, EditInput):
    pass


class StakeholderFields(Input):
    role: Role = ""
    notes: Text = ""


class StakeholderInput(StakeholderFields):
    name: Name


class StakeholderEdit(StakeholderFields, EditInput):
    pass


class Customer(BaseModel):
    id: str
    name: str
    status: Literal["ACTIVE", "ARCHIVED"]
    revision: int
    created_at: str
    updated_at: str


class Project(Customer):
    customer_id: str | None
    scope: str
    exclusions: str
    store_count: int | None
    systems: str
    assumptions: str


class Stakeholder(Customer):
    project_id: str
    role: str
    notes: str


@router.get("/customers", response_model=list[Customer])
def list_customers(request: Request, page: Annotated[Page, Query()]) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return [dict(record) for record in projects.list_customers(
            connection, page.limit, page.offset, page.include_archived
        )]


@router.post("/customers", response_model=Customer, status_code=status.HTTP_201_CREATED)
def create_customer(payload: CustomerInput, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(dict(projects.create_customer(connection, payload.name)))


@router.get("/customers/{customer_id}", response_model=Customer)
def get_customer(customer_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return dict(projects.require_customer(connection, customer_id))


@router.patch("/customers/{customer_id}", response_model=Customer)
def edit_customer(customer_id: str, payload: CustomerEdit, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(dict(projects.edit_customer(connection, customer_id, payload.revision, payload.name)))


@router.post("/customers/{customer_id}/archive", response_model=Customer)
def archive_customer(customer_id: str, payload: RevisionInput, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(dict(projects.archive_customer(connection, customer_id, payload.revision)))


@router.get("/projects", response_model=list[Project])
def list_projects(request: Request, page: Annotated[Page, Query()]) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return [dict(record) for record in projects.list_projects(
            connection, page.limit, page.offset, page.include_archived
        )]


@router.post("/projects", response_model=Project, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectInput, request: Request,
    project_create_id: Annotated[UUID4 | None, Header(include_in_schema=False)] = None,
) -> dict:
    with write_transaction(request, variant=str(project_create_id) if project_create_id is not None else None) as (connection, write):
        return write.capture(dict(projects.create_project(
            connection, **payload.model_dump(),
            creation_id=str(project_create_id) if project_create_id is not None else None,
        )))


@router.get("/projects/{project_id}", response_model=Project)
def get_project(project_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return dict(projects.require_project(connection, project_id))


@router.patch("/projects/{project_id}", response_model=Project)
def edit_project(project_id: str, payload: ProjectEdit, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(dict(projects.edit_project(connection, project_id, payload.revision, payload.changes())))


@router.post("/projects/{project_id}/archive", response_model=Project)
def archive_project(project_id: str, payload: RevisionInput, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(dict(projects.archive_project(connection, project_id, payload.revision)))


@router.get("/projects/{project_id}/stakeholders", response_model=list[Stakeholder])
def list_stakeholders(project_id: str, request: Request, page: Annotated[Page, Query()]) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return [dict(record) for record in projects.list_stakeholders(
            connection, project_id, page.limit, page.offset, page.include_archived
        )]


@router.post("/projects/{project_id}/stakeholders", response_model=Stakeholder, status_code=status.HTTP_201_CREATED)
def create_stakeholder(project_id: str, payload: StakeholderInput, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(dict(projects.create_stakeholder(connection, project_id, **payload.model_dump())))


@router.get("/projects/{project_id}/stakeholders/{stakeholder_id}", response_model=Stakeholder)
def get_stakeholder(project_id: str, stakeholder_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return dict(projects.require_stakeholder(connection, project_id, stakeholder_id))


@router.patch("/projects/{project_id}/stakeholders/{stakeholder_id}", response_model=Stakeholder)
def edit_stakeholder(project_id: str, stakeholder_id: str, payload: StakeholderEdit, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(dict(projects.edit_stakeholder(
            connection, project_id, stakeholder_id, payload.revision, payload.changes()
        )))


@router.post("/projects/{project_id}/stakeholders/{stakeholder_id}/archive", response_model=Stakeholder)
def archive_stakeholder(project_id: str, stakeholder_id: str, payload: RevisionInput, request: Request) -> dict:
    with write_transaction(request) as (connection, write):
        return write.capture(dict(projects.archive_stakeholder(connection, project_id, stakeholder_id, payload.revision)))
