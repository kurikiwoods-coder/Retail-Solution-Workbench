CREATE TABLE solution_proposals (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    version INTEGER NOT NULL CHECK (version > 0),
    status TEXT NOT NULL CHECK (status IN ('DRAFT', 'APPROVED')),
    parent_id TEXT,
    title TEXT NOT NULL,
    as_is_kind TEXT NOT NULL DEFAULT 'AS_IS' CHECK (as_is_kind = 'AS_IS'),
    as_is_revision INTEGER NOT NULL,
    to_be_kind TEXT NOT NULL DEFAULT 'TO_BE' CHECK (to_be_kind = 'TO_BE'),
    to_be_revision INTEGER NOT NULL,
    snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
    reviewer TEXT,
    rationale TEXT,
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    UNIQUE (project_id, version),
    UNIQUE (project_id, parent_id),
    FOREIGN KEY (project_id, parent_id) REFERENCES solution_proposals(project_id, id),
    FOREIGN KEY (project_id, as_is_kind, as_is_revision) REFERENCES process_revisions(project_id, kind, revision),
    FOREIGN KEY (project_id, to_be_kind, to_be_revision) REFERENCES process_revisions(project_id, kind, revision),
    CHECK ((status = 'APPROVED' AND parent_id IS NOT NULL AND reviewer IS NOT NULL AND rationale IS NOT NULL)
        OR (status = 'DRAFT' AND parent_id IS NULL AND reviewer IS NULL AND rationale IS NULL))
) STRICT;

CREATE TABLE solution_proposal_files (
    project_id TEXT NOT NULL,
    proposal_id TEXT NOT NULL,
    format TEXT NOT NULL CHECK (format IN ('DOCX', 'HTML', 'AS_IS_SVG', 'TO_BE_SVG')),
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
    content BLOB NOT NULL,
    PRIMARY KEY (project_id, proposal_id, format),
    FOREIGN KEY (project_id, proposal_id) REFERENCES solution_proposals(project_id, id)
) STRICT;

CREATE TRIGGER solution_proposal_no_replace BEFORE INSERT ON solution_proposals
WHEN EXISTS (SELECT 1 FROM solution_proposals WHERE project_id = NEW.project_id
    AND (id = NEW.id OR version = NEW.version OR parent_id = NEW.parent_id))
BEGIN SELECT RAISE(ABORT, 'Proposals are immutable'); END;
CREATE TRIGGER solution_proposal_no_update BEFORE UPDATE ON solution_proposals
BEGIN SELECT RAISE(ABORT, 'Proposals are immutable'); END;
CREATE TRIGGER solution_proposal_no_delete BEFORE DELETE ON solution_proposals
BEGIN SELECT RAISE(ABORT, 'Proposals are immutable'); END;
CREATE TRIGGER solution_file_no_replace BEFORE INSERT ON solution_proposal_files
WHEN EXISTS (SELECT 1 FROM solution_proposal_files WHERE project_id = NEW.project_id
    AND proposal_id = NEW.proposal_id AND format = NEW.format)
BEGIN SELECT RAISE(ABORT, 'Proposal files are immutable'); END;
CREATE TRIGGER solution_file_no_update BEFORE UPDATE ON solution_proposal_files
BEGIN SELECT RAISE(ABORT, 'Proposal files are immutable'); END;
CREATE TRIGGER solution_file_no_delete BEFORE DELETE ON solution_proposal_files
BEGIN SELECT RAISE(ABORT, 'Proposal files are immutable'); END;
