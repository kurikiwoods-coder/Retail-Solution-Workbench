CREATE TABLE scenarios (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id)
) STRICT;

CREATE TABLE scenario_revisions (
    project_id TEXT NOT NULL,
    scenario_id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    name TEXT NOT NULL,
    currency TEXT NOT NULL CHECK (length(currency) = 3),
    horizon_years INTEGER NOT NULL CHECK (horizon_years BETWEEN 1 AND 50),
    assumptions TEXT NOT NULL,
    risks TEXT NOT NULL,
    variants_json TEXT NOT NULL,
    results_json TEXT NOT NULL,
    formula_version TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, scenario_id, revision),
    FOREIGN KEY (project_id, scenario_id) REFERENCES scenarios(project_id, id)
) STRICT;

CREATE INDEX scenarios_project_order ON scenarios(project_id, created_at DESC, id);
CREATE INDEX scenario_revisions_order ON scenario_revisions(project_id, scenario_id, revision DESC);
