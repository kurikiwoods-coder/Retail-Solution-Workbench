CREATE TABLE customers (
    id TEXT NOT NULL PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
) STRICT;

ALTER TABLE projects ADD COLUMN customer_id TEXT REFERENCES customers(id);
ALTER TABLE projects ADD COLUMN scope TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN exclusions TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN store_count INTEGER CHECK (store_count > 0);
ALTER TABLE projects ADD COLUMN systems TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN assumptions TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED'));

CREATE TABLE stakeholders (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
    role TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id)
) STRICT;

CREATE INDEX projects_customer ON projects(customer_id);
CREATE INDEX projects_status_order ON projects(status, created_at DESC, id);
CREATE INDEX customers_creation_order ON customers(created_at DESC, id);
CREATE INDEX stakeholders_project_order ON stakeholders(project_id, created_at DESC, id);
