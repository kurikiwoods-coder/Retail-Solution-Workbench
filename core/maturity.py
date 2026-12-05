import json
from fractions import Fraction
from uuid import uuid4

from core.discovery import require_evidence
from core.projects import RecordConflict, RecordNotFound, now, require_project


DIMENSION_PROMPTS = {
    "PROCUREMENT": "How consistently are supplier purchasing and terms managed across stores?",
    "INVENTORY": "How reliably can stores see available stock and act on replenishment needs?",
    "WAREHOUSE": "How consistently are warehouse receiving, picking, and dispatch tracked?",
    "STORE_OPERATIONS": "How consistently do stores execute and monitor operating procedures?",
    "CRM": "How consistently are customer records and loyalty activity linked across channels?",
    "FINANCE": "How reliably are retail transactions reconciled and reflected in financial reports?",
    "DATA_BI": "How reliably do teams use governed retail data and reports for decisions?",
    "INTEGRATION": "How reliably do critical systems exchange data, surface errors, and recover?",
}
DEFAULT_ANCHORS = {
    "anchor_1": "Manual, fragmented records or procedures.",
    "anchor_3": "Standardized procedures with partial system integration.",
    "anchor_5": "Integrated and measured processes with continuous improvement.",
}


class InvalidAssessment(ValueError):
    pass


def _default_rubric(project):
    return {
        "project_id": project["id"],
        "version": 1,
        "created_at": project["created_at"],
        "dimensions": [{"id": dimension_id, "weight": 1} for dimension_id in DIMENSION_PROMPTS],
        "questions": [
            {"id": f"{dimension_id}-1", "dimension_id": dimension_id, "prompt": prompt,
             "weight": 1, **DEFAULT_ANCHORS}
            for dimension_id, prompt in DIMENSION_PROMPTS.items()
        ],
    }


def _rubric_record(row):
    record = dict(row)
    record["dimensions"] = json.loads(record.pop("dimensions_json"))
    record["questions"] = json.loads(record.pop("questions_json"))
    return record


def require_rubric(connection, project_id, version):
    project = require_project(connection, project_id)
    record = connection.execute(
        "SELECT * FROM rubric_versions WHERE project_id = ? AND version = ?", (project_id, version)
    ).fetchone()
    if record is not None:
        return _rubric_record(record)
    if version == 1:
        return _default_rubric(project)
    raise RecordNotFound("Rubric version not found")


def list_rubrics(connection, project_id, limit, offset):
    project = require_project(connection, project_id)
    records = [
        _rubric_record(row) for row in connection.execute(
            "SELECT * FROM rubric_versions WHERE project_id = ? ORDER BY version DESC LIMIT ? OFFSET ?",
            (project_id, limit, offset),
        )
    ]
    if not records and not offset:
        return [_default_rubric(project)]
    return records


def _insert_rubric(connection, rubric, *, if_absent=False):
    on_conflict = "ON CONFLICT(project_id, version) DO NOTHING" if if_absent else ""
    connection.execute(
        f"""
        INSERT INTO rubric_versions (project_id, version, dimensions_json, questions_json, created_at)
        VALUES (?, ?, ?, ?, ?) {on_conflict}
        """,
        (
            rubric["project_id"], rubric["version"], json.dumps(rubric["dimensions"]),
            json.dumps(rubric["questions"]), rubric["created_at"],
        ),
    )


def missing_rubric_dimensions(questions):
    covered = {question["dimension_id"] for question in questions}
    return [dimension for dimension in DIMENSION_PROMPTS if dimension not in covered]


def revise_rubric(connection, project_id, version, dimensions, questions):
    project = require_project(connection, project_id, active=True)
    latest = connection.execute(
        "SELECT max(version) FROM rubric_versions WHERE project_id = ?", (project_id,)
    ).fetchone()[0] or 1
    if latest != version:
        raise RecordConflict("stale_revision", "The rubric changed. Reload it before saving.")
    if missing := missing_rubric_dimensions(questions):
        raise InvalidAssessment(f"Include at least one question for each dimension. Missing: {', '.join(missing)}.")
    if latest == 1:
        _insert_rubric(connection, _default_rubric(project), if_absent=True)
    rubric = {
        "project_id": project_id, "version": version + 1, "created_at": now(),
        "dimensions": dimensions, "questions": questions,
    }
    _insert_rubric(connection, rubric)
    return rubric


def _statistics(score, answered, applicable, not_applicable):
    return {
        "score": float(score) if score is not None else None,
        "answered": answered, "applicable": applicable,
        "unknown": applicable - answered, "not_applicable": not_applicable,
        "coverage": answered / applicable if applicable else None,
    }


def score_assessment(rubric, answers):
    dimensions = {}
    scores = []
    overall_answered = overall_applicable = overall_not_applicable = 0
    for dimension in rubric["dimensions"]:
        dimension_id = dimension["id"]
        items = [
            (answers.get(question["id"], {}).get("value", "UNKNOWN"), question["weight"])
            for question in rubric["questions"] if question["dimension_id"] == dimension_id
        ]
        valid = [(value, weight) for value, weight in items if type(value) is int and 1 <= value <= 5]
        weight_total = sum(weight for _, weight in valid)
        score = Fraction(sum(value * weight for value, weight in valid), weight_total) if weight_total else None
        if score is not None:
            scores.append((score, dimension["weight"]))
        answered = len(valid)
        not_applicable = sum(value == "N/A" for value, _ in items)
        applicable = len(items) - not_applicable
        dimensions[dimension_id] = _statistics(score, answered, applicable, not_applicable)
        overall_answered += answered
        overall_applicable += applicable
        overall_not_applicable += not_applicable
    overall = sum(score * weight for score, weight in scores) / sum(weight for _, weight in scores) if scores else None
    return {
        "overall": _statistics(overall, overall_answered, overall_applicable, overall_not_applicable),
        "dimensions": dimensions,
    }


def _assessment_row(connection, project_id, assessment_id):
    assessment = connection.execute(
        "SELECT * FROM assessments WHERE project_id = ? AND id = ?", (project_id, assessment_id)
    ).fetchone()
    if assessment is None:
        raise RecordNotFound("Assessment not found")
    return assessment


def _assessment_revision(row):
    record = dict(row)
    for key in ("answers", "priorities", "result"):
        record[key] = json.loads(record.pop(f"{key}_json"))
    return record


def _serialize_assessment(connection, assessment):
    record = dict(assessment)
    revision = record.pop("revision")
    record["current_revision"] = _assessment_revision(connection.execute(
        """
        SELECT * FROM assessment_revisions WHERE project_id = ? AND assessment_id = ? AND revision = ?
        """,
        (assessment["project_id"], assessment["id"], revision),
    ).fetchone())
    return record


def require_assessment(connection, project_id, assessment_id):
    return _serialize_assessment(connection, _assessment_row(connection, project_id, assessment_id))


def list_assessments(connection, project_id, limit, offset):
    require_project(connection, project_id)
    records = connection.execute(
        "SELECT * FROM assessments WHERE project_id = ? ORDER BY created_at DESC, id LIMIT ? OFFSET ?",
        (project_id, limit, offset),
    )
    return [_serialize_assessment(connection, assessment) for assessment in records]


def list_assessment_revisions(connection, project_id, assessment_id, limit, offset):
    _assessment_row(connection, project_id, assessment_id)
    return [
        _assessment_revision(row) for row in connection.execute(
            """
            SELECT * FROM assessment_revisions WHERE project_id = ? AND assessment_id = ?
            ORDER BY revision DESC LIMIT ? OFFSET ?
            """,
            (project_id, assessment_id, limit, offset),
        )
    ]


def _prepare_assessment_revision(connection, project_id, fields):
    rubric = require_rubric(connection, project_id, fields["rubric_version"])
    questions = {question["id"] for question in rubric["questions"]}
    if fields["answers"].keys() - questions:
        raise InvalidAssessment("An answer refers to a question outside the rubric version.")
    answers = {
        question["id"]: fields["answers"].get(question["id"], {"value": "UNKNOWN", "evidence_ids": []})
        for question in rubric["questions"]
    }
    evidence_links = []
    for question_id, answer in answers.items():
        for evidence_id in dict.fromkeys(answer.get("evidence_ids", [])):
            require_evidence(connection, project_id, evidence_id, active=True)
            evidence_links.append((question_id, evidence_id))
    return rubric, answers, evidence_links


def _insert_assessment_revision(connection, project_id, assessment_id, revision, timestamp, fields, prepared):
    rubric, answers, evidence_links = prepared
    _insert_rubric(connection, rubric, if_absent=True)
    connection.execute(
        """
        INSERT INTO assessment_revisions (
            project_id, assessment_id, revision, name, rubric_version, answers_json, priorities_json,
            result_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            project_id, assessment_id, revision, fields["name"], rubric["version"],
            json.dumps(answers), json.dumps(fields["priorities"]),
            json.dumps(score_assessment(rubric, answers)), timestamp,
        ),
    )
    connection.executemany(
        """
        INSERT INTO assessment_evidence (project_id, assessment_id, revision, question_id, evidence_id)
        VALUES (?, ?, ?, ?, ?)
        """,
        ((project_id, assessment_id, revision, question_id, evidence_id) for question_id, evidence_id in evidence_links),
    )


def create_assessment(connection, project_id, fields):
    require_project(connection, project_id, active=True)
    prepared = _prepare_assessment_revision(connection, project_id, fields)
    timestamp, assessment_id = now(), str(uuid4())
    connection.execute(
        "INSERT INTO assessments (project_id, id, revision, created_at, updated_at) VALUES (?, ?, 1, ?, ?)",
        (project_id, assessment_id, timestamp, timestamp),
    )
    _insert_assessment_revision(connection, project_id, assessment_id, 1, timestamp, fields, prepared)
    return require_assessment(connection, project_id, assessment_id)


def revise_assessment(connection, project_id, assessment_id, revision, fields):
    require_project(connection, project_id, active=True)
    assessment = _assessment_row(connection, project_id, assessment_id)
    if assessment["revision"] != revision:
        raise RecordConflict("stale_revision", "The assessment changed. Reload it before saving.")
    prepared = _prepare_assessment_revision(connection, project_id, fields)
    timestamp = now()
    _insert_assessment_revision(connection, project_id, assessment_id, revision + 1, timestamp, fields, prepared)
    connection.execute(
        "UPDATE assessments SET revision = ?, updated_at = ? WHERE project_id = ? AND id = ?",
        (revision + 1, timestamp, project_id, assessment_id),
    )
    return require_assessment(connection, project_id, assessment_id)
