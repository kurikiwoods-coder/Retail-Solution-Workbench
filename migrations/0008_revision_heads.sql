CREATE TABLE new_sources (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    FOREIGN KEY (project_id, id, revision)
        REFERENCES source_revisions(project_id, source_id, revision)
        DEFERRABLE INITIALLY DEFERRED
) STRICT;

INSERT INTO new_sources (project_id, id, revision, status, created_at, updated_at)
SELECT project_id, id, revision, status, created_at, updated_at FROM sources;

DROP TABLE sources;
ALTER TABLE new_sources RENAME TO sources;

CREATE INDEX sources_project_order ON sources(project_id, created_at DESC, id);

CREATE TRIGGER fit_gap_source_change AFTER UPDATE OF revision, status ON sources
WHEN NEW.revision <> OLD.revision OR (NEW.status = 'ARCHIVED' AND OLD.status <> NEW.status)
BEGIN
    INSERT OR IGNORE INTO fit_gap_invalidations
    SELECT NEW.project_id, affected.review_id,
           CASE WHEN NEW.status = 'ARCHIVED' THEN 'SOURCE_ARCHIVED' ELSE 'SOURCE_REVISED' END, NEW.updated_at
    FROM (
        SELECT project_id, review_id, source_revision_id FROM fit_gap_review_evidence
        UNION ALL
        SELECT project_id, review_id, source_revision_id FROM fit_gap_review_capabilities
    ) AS affected
    JOIN source_revisions AS revision
        ON revision.project_id = affected.project_id AND revision.id = affected.source_revision_id
    WHERE affected.project_id = NEW.project_id AND revision.source_id = NEW.id;
END;

CREATE TABLE new_assessments (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    FOREIGN KEY (project_id, id, revision)
        REFERENCES assessment_revisions(project_id, assessment_id, revision)
        DEFERRABLE INITIALLY DEFERRED
) STRICT;

INSERT INTO new_assessments (project_id, id, revision, created_at, updated_at)
SELECT project_id, id, revision, created_at, updated_at FROM assessments;

DROP TABLE assessments;
ALTER TABLE new_assessments RENAME TO assessments;

CREATE INDEX assessments_project_order ON assessments(project_id, created_at DESC, id);

CREATE TABLE new_requirements (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    sequence INTEGER NOT NULL CHECK (sequence > 0),
    revision INTEGER NOT NULL CHECK (revision > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    UNIQUE (project_id, sequence),
    FOREIGN KEY (project_id, id, revision)
        REFERENCES requirement_revisions(project_id, requirement_id, revision)
        DEFERRABLE INITIALLY DEFERRED
) STRICT;

INSERT INTO new_requirements (project_id, id, sequence, revision, created_at, updated_at)
SELECT project_id, id, sequence, revision, created_at, updated_at FROM requirements;

DROP TABLE requirements;
ALTER TABLE new_requirements RENAME TO requirements;

CREATE TRIGGER fit_gap_requirement_revision AFTER UPDATE OF revision ON requirements
WHEN NEW.revision <> OLD.revision
BEGIN
    INSERT OR IGNORE INTO fit_gap_invalidations
    SELECT NEW.project_id, id, 'REQUIREMENT_REVISED', NEW.updated_at
    FROM fit_gap_reviews WHERE project_id = NEW.project_id AND requirement_id = NEW.id AND status = 'APPROVED';
END;

CREATE TABLE new_capabilities (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    FOREIGN KEY (project_id, id, revision)
        REFERENCES capability_revisions(project_id, capability_id, revision)
        DEFERRABLE INITIALLY DEFERRED
) STRICT;

INSERT INTO new_capabilities (project_id, id, revision, created_at, updated_at)
SELECT project_id, id, revision, created_at, updated_at FROM capabilities;

DROP TABLE capabilities;
ALTER TABLE new_capabilities RENAME TO capabilities;

CREATE INDEX capabilities_project_order ON capabilities(project_id, created_at DESC, id);

CREATE TRIGGER fit_gap_capability_revision AFTER UPDATE OF revision ON capabilities
WHEN NEW.revision <> OLD.revision
BEGIN
    INSERT OR IGNORE INTO fit_gap_invalidations
    SELECT NEW.project_id, review_id, 'CAPABILITY_REVISED', NEW.updated_at
    FROM fit_gap_review_capabilities WHERE project_id = NEW.project_id AND capability_id = NEW.id;
END;
