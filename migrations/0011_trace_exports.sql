CREATE TABLE trace_exports (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    version INTEGER NOT NULL CHECK (version > 0),
    format_version TEXT NOT NULL,
    created_at TEXT NOT NULL,
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
    content BLOB NOT NULL,
    PRIMARY KEY (project_id, id),
    UNIQUE (project_id, version)
) STRICT;

CREATE TRIGGER trace_exports_no_replace BEFORE INSERT ON trace_exports
WHEN EXISTS (
    SELECT 1 FROM trace_exports
    WHERE project_id = NEW.project_id AND (id = NEW.id OR version = NEW.version)
)
BEGIN
    SELECT RAISE(ABORT, 'Trace exports are immutable');
END;

CREATE TRIGGER trace_exports_no_update BEFORE UPDATE ON trace_exports
BEGIN
    SELECT RAISE(ABORT, 'Trace exports are immutable');
END;

CREATE TRIGGER trace_exports_no_delete BEFORE DELETE ON trace_exports
BEGIN
    SELECT RAISE(ABORT, 'Trace exports are immutable');
END;
