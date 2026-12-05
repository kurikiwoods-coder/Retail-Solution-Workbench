from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Query, Request, status
from pydantic import Field, StringConstraints, model_validator

from apps.api.projects import Identifier, Input, Name, Page, RevisionInput, Text
from core import discovery, maturity
from core.database import transaction

router = APIRouter(prefix="/projects/{project_id}")
Pagination = Annotated[Page, Query()]
MediumText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=400)]
Content = Annotated[str, StringConstraints(min_length=1, max_length=100_000)]
Excerpt = Annotated[str, StringConstraints(min_length=1, max_length=4000)]
Weight = Annotated[int, Field(strict=True, ge=1, le=100)]
Version = Annotated[int, Field(strict=True, ge=1, le=2**63 - 1)]
PathVersion = Annotated[int, Path(ge=1, le=2**63 - 1)]
Dimension = Literal[
    "PROCUREMENT", "INVENTORY", "WAREHOUSE", "STORE_OPERATIONS", "CRM", "FINANCE", "DATA_BI", "INTEGRATION"
]
Rating = Annotated[int, Field(strict=True, ge=1, le=5)] | Literal["UNKNOWN", "N/A"]
Priority = Literal["LOW", "MEDIUM", "HIGH", "UNKNOWN"]


class SourceInput(Input):
    title: Name
    type: Literal["INTERVIEW", "NOTE", "REPORT", "OTHER"]
    origin: MediumText
    authorization: Literal["UNREVIEWED", "LOCAL_ONLY", "EXTERNAL_APPROVED"] = "UNREVIEWED"
    content: Content
    stakeholder_id: Identifier | None = None

    @model_validator(mode="after")
    def require_text(self):
        if not self.content.strip():
            raise ValueError("Source content is required")
        return self


class SourceRevisionInput(SourceInput, RevisionInput):
    pass


class EvidenceInput(Input):
    source_revision_id: Identifier
    locator: MediumText
    excerpt: Excerpt

    @model_validator(mode="after")
    def require_text(self):
        if not self.excerpt.strip():
            raise ValueError("Evidence excerpt is required")
        return self


class RubricDimension(Input):
    id: Dimension
    weight: Weight


class RubricQuestion(Input):
    id: Identifier
    dimension_id: Dimension
    prompt: MediumText
    weight: Weight
    anchor_1: MediumText
    anchor_3: MediumText
    anchor_5: MediumText


class RubricInput(Input):
    version: Version
    dimensions: Annotated[list[RubricDimension], Field(min_length=8, max_length=8)]
    questions: Annotated[list[RubricQuestion], Field(min_length=1, max_length=100)]

    @model_validator(mode="after")
    def require_unique_identifiers(self):
        if {dimension.id for dimension in self.dimensions} != maturity.DIMENSION_PROMPTS.keys():
            raise ValueError("Include each dimension exactly once")
        if len({question.id for question in self.questions}) != len(self.questions):
            raise ValueError("Each question ID must be unique")
        return self


class Answer(Input):
    value: Rating
    evidence_ids: Annotated[list[Identifier], Field(max_length=30)] = Field(default_factory=list)

    @model_validator(mode="after")
    def require_unique_evidence(self):
        if len(set(self.evidence_ids)) != len(self.evidence_ids):
            raise ValueError("Each evidence ID must be unique")
        return self


class DimensionPriority(Input):
    impact: Priority = "UNKNOWN"
    feasibility: Priority = "UNKNOWN"
    rationale: Text = ""


class AssessmentInput(Input):
    name: Name
    rubric_version: Version
    answers: Annotated[dict[Identifier, Answer], Field(max_length=100)] = Field(default_factory=dict)
    priorities: dict[Dimension, DimensionPriority] = Field(default_factory=dict)


class AssessmentRevisionInput(AssessmentInput, RevisionInput):
    pass


@router.get("/sources")
def list_sources(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return discovery.list_sources(connection, project_id, page.limit, page.offset, page.include_archived)


@router.post("/sources", status_code=status.HTTP_201_CREATED)
def create_source(project_id: str, payload: SourceInput, request: Request) -> dict:
    with transaction(request.app.state.settings.database, write=True) as connection:
        return discovery.create_source(connection, project_id, payload.model_dump())


@router.get("/sources/{source_id}")
def get_source(project_id: str, source_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return discovery.require_source(connection, project_id, source_id)


@router.get("/sources/{source_id}/revisions")
def list_source_revisions(project_id: str, source_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return discovery.list_source_revisions(connection, project_id, source_id, page.limit, page.offset)


@router.get("/sources/{source_id}/revisions/{revision}")
def get_source_revision(project_id: str, source_id: str, revision: PathVersion, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return discovery.require_source_revision(connection, project_id, source_id, revision)


@router.post("/sources/{source_id}/revisions", status_code=status.HTTP_201_CREATED)
def revise_source(project_id: str, source_id: str, payload: SourceRevisionInput, request: Request) -> dict:
    with transaction(request.app.state.settings.database, write=True) as connection:
        return discovery.revise_source(connection, project_id, source_id, payload.revision,
                                       payload.model_dump(exclude={"revision"}))


@router.post("/sources/{source_id}/archive")
def archive_source(project_id: str, source_id: str, payload: RevisionInput, request: Request) -> dict:
    with transaction(request.app.state.settings.database, write=True) as connection:
        return discovery.archive_source(connection, project_id, source_id, payload.revision)


@router.get("/evidence")
def list_evidence(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return discovery.list_evidence(
            connection, project_id, page.limit, page.offset, page.include_archived, include_provenance=True,
        )


@router.post("/evidence", status_code=status.HTTP_201_CREATED)
def create_evidence(project_id: str, payload: EvidenceInput, request: Request) -> dict:
    try:
        with transaction(request.app.state.settings.database, write=True) as connection:
            return discovery.create_evidence(connection, project_id, **payload.model_dump())
    except discovery.InvalidExcerpt as exception:
        raise HTTPException(422, str(exception)) from exception


@router.get("/evidence/{evidence_id}")
def get_evidence(project_id: str, evidence_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return discovery.require_evidence(connection, project_id, evidence_id)


@router.post("/evidence/{evidence_id}/archive")
def archive_evidence(project_id: str, evidence_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database, write=True) as connection:
        return discovery.archive_evidence(connection, project_id, evidence_id)


@router.get("/rubric/versions")
def list_rubrics(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        return [_rubric_view(rubric) for rubric in maturity.list_rubrics(connection, project_id, page.limit, page.offset)]


@router.get("/rubric/versions/{version}")
def get_rubric(project_id: str, version: PathVersion, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return _rubric_view(maturity.require_rubric(connection, project_id, version))


@router.post("/rubric/versions", status_code=status.HTTP_201_CREATED)
def revise_rubric(project_id: str, payload: RubricInput, request: Request) -> dict:
    try:
        with transaction(request.app.state.settings.database, write=True) as connection:
            return _rubric_view(maturity.revise_rubric(connection, project_id, **payload.model_dump()))
    except maturity.InvalidAssessment as exception:
        raise HTTPException(422, str(exception)) from exception


def _rubric_view(rubric):
    return {**rubric, "missing_dimensions": maturity.missing_rubric_dimensions(rubric["questions"])}


def _assessment_revision_view(connection, project_id, revision, coverage_by_version):
    version = revision["rubric_version"]
    if version not in coverage_by_version:
        rubric = maturity.require_rubric(connection, project_id, version)
        coverage_by_version[version] = maturity.missing_rubric_dimensions(rubric["questions"])
    missing = coverage_by_version[version]
    if not missing:
        return revision
    result = revision["result"]
    return {
        **revision, "missing_dimensions": missing,
        "result": {**result, "overall": {**result["overall"], "coverage": None}},
    }


def _assessment_view(connection, project_id, assessment, coverage_by_version):
    return {
        **assessment, "current_revision": _assessment_revision_view(
            connection, project_id, assessment["current_revision"], coverage_by_version,
        ),
    }


@router.get("/assessments")
def list_assessments(project_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        coverage_by_version = {}
        assessments = maturity.list_assessments(connection, project_id, page.limit, page.offset)
        return [_assessment_view(connection, project_id, assessment, coverage_by_version) for assessment in assessments]


@router.get("/assessments/{assessment_id}")
def get_assessment(project_id: str, assessment_id: str, request: Request) -> dict:
    with transaction(request.app.state.settings.database) as connection:
        return _assessment_view(connection, project_id, maturity.require_assessment(connection, project_id, assessment_id), {})


@router.get("/assessments/{assessment_id}/revisions")
def list_assessment_revisions(project_id: str, assessment_id: str, request: Request, page: Pagination) -> list[dict]:
    with transaction(request.app.state.settings.database) as connection:
        coverage_by_version = {}
        revisions = maturity.list_assessment_revisions(connection, project_id, assessment_id, page.limit, page.offset)
        return [_assessment_revision_view(connection, project_id, revision, coverage_by_version) for revision in revisions]


@router.post("/assessments", status_code=status.HTTP_201_CREATED)
def create_assessment(project_id: str, payload: AssessmentInput, request: Request) -> dict:
    try:
        with transaction(request.app.state.settings.database, write=True) as connection:
            assessment = maturity.create_assessment(connection, project_id, payload.model_dump())
            return _assessment_view(connection, project_id, assessment, {})
    except maturity.InvalidAssessment as exception:
        raise HTTPException(422, str(exception)) from exception


@router.post("/assessments/{assessment_id}/revisions", status_code=status.HTTP_201_CREATED)
def revise_assessment(project_id: str, assessment_id: str, payload: AssessmentRevisionInput, request: Request) -> dict:
    try:
        with transaction(request.app.state.settings.database, write=True) as connection:
            assessment = maturity.revise_assessment(connection, project_id, assessment_id, payload.revision,
                                                     payload.model_dump(exclude={"revision"}))
            return _assessment_view(connection, project_id, assessment, {})
    except maturity.InvalidAssessment as exception:
        raise HTTPException(422, str(exception)) from exception
