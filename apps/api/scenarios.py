from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Query, Request, status
from pydantic import Field, StringConstraints

from apps.api.projects import Input, Name, Page, RevisionInput, Text
from core import scenarios
from apps.api.write_operations import write_transaction
from core.database import transaction

router = APIRouter(prefix="/projects/{project_id}")
Currency = Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")]
Amount = Annotated[str, StringConstraints(min_length=1, max_length=40)]
LineId = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=128)]
LineText = Annotated[str, StringConstraints(max_length=400)]
Horizon = Annotated[int, Field(strict=True, ge=1, le=50)]


class Line(Input):
    id: LineId
    label: Name
    currency: Currency
    amounts: list[Amount] = Field(min_length=1, max_length=50)
    assumption: LineText = ""


class Inventory(Input):
    annual_cogs: Amount
    days_reduced: Amount


class Variant(Input):
    initial_cost: Amount = "0"
    recurring_costs: list[Line] = Field(default_factory=list, max_length=100)
    recurring_benefits: list[Line] = Field(default_factory=list, max_length=100)
    inventory: Inventory | None = None


class ScenarioInput(Input):
    name: Name
    currency: Currency
    horizon_years: Horizon
    assumptions: Text = ""
    risks: Text = ""
    variants: dict[Literal["LOW", "BASE", "HIGH"], Variant]


class ScenarioRevisionInput(ScenarioInput, RevisionInput):
    pass


Pagination = Annotated[Page, Query()]
PathRevision = Annotated[int, Path(ge=1, le=2**63 - 1)]


@router.get("/scenarios")
def list_scenarios(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return scenarios.list_scenarios(connection, project_id, page.limit, page.offset)


@router.post("/scenarios", status_code=status.HTTP_201_CREATED)
def create_scenario(project_id: str, payload: ScenarioInput, request: Request) -> dict:
    try:
        with write_transaction(request) as (connection, write):
            return write.capture(scenarios.create_scenario(connection, project_id, payload.model_dump()))
    except scenarios.InvalidScenario as exception:
        raise HTTPException(422, str(exception)) from exception


@router.get("/scenarios/{scenario_id}")
def get_scenario(project_id: str, scenario_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return scenarios.require_scenario(connection, project_id, scenario_id)


@router.get("/scenarios/{scenario_id}/revisions")
def list_scenario_revisions(project_id: str, scenario_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return scenarios.list_scenario_revisions(connection, project_id, scenario_id, page.limit, page.offset)


@router.get("/scenarios/{scenario_id}/revisions/{revision}")
def get_scenario_revision(project_id: str, scenario_id: str, revision: PathRevision, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return scenarios.require_scenario_revision(connection, project_id, scenario_id, revision)


@router.post("/scenarios/{scenario_id}/revisions", status_code=status.HTTP_201_CREATED)
def revise_scenario(project_id: str, scenario_id: str, payload: ScenarioRevisionInput, request: Request) -> dict:
    try:
        with write_transaction(request) as (connection, write):
            return write.capture(scenarios.revise_scenario(
                connection, project_id, scenario_id, payload.revision, payload.model_dump(exclude={"revision"}),
            ))
    except scenarios.InvalidScenario as exception:
        raise HTTPException(422, str(exception)) from exception
