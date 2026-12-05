CREATE TABLE sources (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id)
) STRICT;

CREATE TABLE source_revisions (
    project_id TEXT NOT NULL,
    id TEXT NOT NULL,
    source_id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    title TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('INTERVIEW', 'NOTE', 'REPORT', 'OTHER')),
    origin TEXT NOT NULL,
    authorization TEXT NOT NULL CHECK (authorization IN ('UNREVIEWED', 'LOCAL_ONLY', 'EXTERNAL_APPROVED')),
    content TEXT NOT NULL,
    stakeholder_id TEXT,
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    UNIQUE (project_id, source_id, revision),
    FOREIGN KEY (project_id, source_id) REFERENCES sources(project_id, id),
    FOREIGN KEY (project_id, stakeholder_id) REFERENCES stakeholders(project_id, id)
) STRICT;

CREATE TABLE evidence_snippets (
    project_id TEXT NOT NULL,
    id TEXT NOT NULL,
    source_revision_id TEXT NOT NULL,
    locator TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    FOREIGN KEY (project_id, source_revision_id) REFERENCES source_revisions(project_id, id)
) STRICT;

CREATE TABLE rubric_versions (
    project_id TEXT NOT NULL REFERENCES projects(id),
    version INTEGER NOT NULL CHECK (version > 0),
    dimensions_json TEXT NOT NULL,
    questions_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, version)
) STRICT;

CREATE TABLE assessments (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id)
) STRICT;

CREATE TABLE assessment_revisions (
    project_id TEXT NOT NULL,
    assessment_id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    name TEXT NOT NULL,
    rubric_version INTEGER NOT NULL,
    answers_json TEXT NOT NULL,
    priorities_json TEXT NOT NULL,
    result_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, assessment_id, revision),
    FOREIGN KEY (project_id, assessment_id) REFERENCES assessments(project_id, id),
    FOREIGN KEY (project_id, rubric_version) REFERENCES rubric_versions(project_id, version)
) STRICT;

CREATE TABLE assessment_evidence (
    project_id TEXT NOT NULL,
    assessment_id TEXT NOT NULL,
    revision INTEGER NOT NULL,
    question_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    PRIMARY KEY (project_id, assessment_id, revision, question_id, evidence_id),
    FOREIGN KEY (project_id, assessment_id, revision)
        REFERENCES assessment_revisions(project_id, assessment_id, revision),
    FOREIGN KEY (project_id, evidence_id) REFERENCES evidence_snippets(project_id, id)
) STRICT;

CREATE INDEX sources_project_order ON sources(project_id, created_at DESC, id);
CREATE INDEX source_revisions_stakeholder ON source_revisions(project_id, stakeholder_id);
CREATE INDEX evidence_source_revision ON evidence_snippets(project_id, source_revision_id);
CREATE INDEX evidence_project_order ON evidence_snippets(project_id, created_at DESC, id);
CREATE INDEX assessments_project_order ON assessments(project_id, created_at DESC, id);
CREATE INDEX assessment_revisions_rubric ON assessment_revisions(project_id, rubric_version);
CREATE INDEX assessment_evidence_snippet ON assessment_evidence(project_id, evidence_id);
