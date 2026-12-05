CREATE TABLE process_revisions (
    project_id TEXT NOT NULL REFERENCES projects(id),
    kind TEXT NOT NULL CHECK (kind IN ('AS_IS', 'TO_BE')),
    revision INTEGER NOT NULL CHECK (revision > 0),
    snapshot_json TEXT NOT NULL CHECK (json_valid(snapshot_json)),
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
    diagram BLOB NOT NULL,
    diagram_sha256 TEXT NOT NULL CHECK (length(diagram_sha256) = 64),
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, kind, revision)
) STRICT;

CREATE TABLE process_revision_evidence (
    project_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    process_revision INTEGER NOT NULL,
    evidence_id TEXT NOT NULL,
    PRIMARY KEY (project_id, kind, process_revision, evidence_id),
    FOREIGN KEY (project_id, kind, process_revision) REFERENCES process_revisions(project_id, kind, revision)
        DEFERRABLE INITIALLY DEFERRED,
    FOREIGN KEY (project_id, evidence_id) REFERENCES evidence_snippets(project_id, id)
) STRICT;

CREATE TABLE process_revision_requirements (
    project_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    process_revision INTEGER NOT NULL,
    requirement_id TEXT NOT NULL,
    requirement_revision INTEGER NOT NULL,
    PRIMARY KEY (project_id, kind, process_revision, requirement_id),
    FOREIGN KEY (project_id, kind, process_revision) REFERENCES process_revisions(project_id, kind, revision)
        DEFERRABLE INITIALLY DEFERRED,
    FOREIGN KEY (project_id, requirement_id, requirement_revision)
        REFERENCES requirement_revisions(project_id, requirement_id, revision)
) STRICT;

CREATE TRIGGER process_revisions_append BEFORE INSERT ON process_revisions
WHEN NEW.revision IS NOT (
    SELECT coalesce(max(revision), 0) + 1 FROM process_revisions WHERE project_id = NEW.project_id AND kind = NEW.kind
)
BEGIN
    SELECT RAISE(ABORT, 'Process revision must follow its current head');
END;

CREATE TRIGGER process_revisions_no_update BEFORE UPDATE ON process_revisions
BEGIN
    SELECT RAISE(ABORT, 'Process revision is immutable');
END;

CREATE TRIGGER process_revisions_no_delete BEFORE DELETE ON process_revisions
BEGIN
    SELECT RAISE(ABORT, 'Process revision is immutable');
END;

CREATE TRIGGER process_revision_evidence_no_append BEFORE INSERT ON process_revision_evidence
WHEN EXISTS (
    SELECT 1 FROM process_revisions WHERE project_id = NEW.project_id AND kind = NEW.kind AND revision = NEW.process_revision
)
BEGIN
    SELECT RAISE(ABORT, 'Published process evidence is immutable');
END;

CREATE TRIGGER process_revision_evidence_no_update BEFORE UPDATE ON process_revision_evidence
BEGIN
    SELECT RAISE(ABORT, 'Process evidence is immutable');
END;

CREATE TRIGGER process_revision_evidence_no_delete BEFORE DELETE ON process_revision_evidence
BEGIN
    SELECT RAISE(ABORT, 'Process evidence is immutable');
END;

CREATE TRIGGER process_revision_requirements_no_append BEFORE INSERT ON process_revision_requirements
WHEN EXISTS (
    SELECT 1 FROM process_revisions WHERE project_id = NEW.project_id AND kind = NEW.kind AND revision = NEW.process_revision
)
BEGIN
    SELECT RAISE(ABORT, 'Published process requirements are immutable');
END;

CREATE TRIGGER process_revision_requirements_no_update BEFORE UPDATE ON process_revision_requirements
BEGIN
    SELECT RAISE(ABORT, 'Process requirements are immutable');
END;

CREATE TRIGGER process_revision_requirements_no_delete BEFORE DELETE ON process_revision_requirements
BEGIN
    SELECT RAISE(ABORT, 'Process requirements are immutable');
END;
