CREATE TABLE report_exports (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    series_id TEXT NOT NULL,
    version INTEGER NOT NULL CHECK (version IN (1, 2)),
    status TEXT NOT NULL CHECK (status IN ('DRAFT', 'APPROVED')),
    created_at TEXT NOT NULL,
    assessment_id TEXT NOT NULL,
    assessment_revision INTEGER NOT NULL,
    scenario_id TEXT NOT NULL,
    scenario_revision INTEGER NOT NULL,
    reviewer TEXT,
    reason TEXT,
    snapshot_json TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    UNIQUE (project_id, series_id, version),
    FOREIGN KEY (project_id, assessment_id, assessment_revision)
        REFERENCES assessment_revisions(project_id, assessment_id, revision),
    FOREIGN KEY (project_id, scenario_id, scenario_revision)
        REFERENCES scenario_revisions(project_id, scenario_id, revision),
    CHECK ((version = 1 AND status = 'DRAFT' AND reviewer IS NULL AND reason IS NULL)
        OR (version = 2 AND status = 'APPROVED' AND reviewer IS NOT NULL AND reason IS NOT NULL))
) STRICT;

CREATE TABLE report_files (
    project_id TEXT NOT NULL,
    export_id TEXT NOT NULL,
    format TEXT NOT NULL CHECK (format IN ('csv', 'md', 'html')),
    content BLOB NOT NULL,
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
    PRIMARY KEY (project_id, export_id, format),
    FOREIGN KEY (project_id, export_id) REFERENCES report_exports(project_id, id)
) STRICT;

CREATE INDEX report_exports_project_order ON report_exports(project_id, created_at DESC, id);
