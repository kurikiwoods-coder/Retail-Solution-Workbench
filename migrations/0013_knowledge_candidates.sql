CREATE TABLE knowledge_runs (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    task TEXT NOT NULL CHECK (task IN ('REQUIREMENT', 'FIT_GAP')),
    query TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'ABSTAINED', 'FAILED', 'DISABLED')),
    reason TEXT,
    requirement_id TEXT,
    requirement_revision INTEGER,
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    FOREIGN KEY (project_id, requirement_id, requirement_revision)
        REFERENCES requirement_revisions(project_id, requirement_id, revision),
    CHECK ((task = 'REQUIREMENT' AND requirement_id IS NULL AND requirement_revision IS NULL)
        OR (task = 'FIT_GAP' AND requirement_id IS NOT NULL AND requirement_revision IS NOT NULL))
) STRICT;

CREATE TABLE knowledge_candidates (
    project_id TEXT NOT NULL,
    id TEXT NOT NULL,
    run_id TEXT NOT NULL,
    chunk_id TEXT NOT NULL,
    source_revision_id TEXT NOT NULL,
    statement TEXT NOT NULL,
    capability_id TEXT,
    capability_revision INTEGER,
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    UNIQUE (project_id, run_id, chunk_id),
    FOREIGN KEY (project_id, run_id) REFERENCES knowledge_runs(project_id, id),
    FOREIGN KEY (project_id, chunk_id, source_revision_id) REFERENCES knowledge_chunks(project_id, id, source_revision_id),
    FOREIGN KEY (project_id, capability_id, capability_revision)
        REFERENCES capability_revisions(project_id, capability_id, revision),
    CHECK ((capability_id IS NULL) = (capability_revision IS NULL))
) STRICT;

CREATE TABLE knowledge_candidate_reviews (
    project_id TEXT NOT NULL,
    candidate_id TEXT NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('APPROVED', 'EDITED', 'REJECTED')),
    reviewer TEXT NOT NULL,
    rationale TEXT NOT NULL,
    statement TEXT NOT NULL,
    result_id TEXT,
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, candidate_id),
    FOREIGN KEY (project_id, candidate_id) REFERENCES knowledge_candidates(project_id, id),
    CHECK ((decision = 'REJECTED') = (result_id IS NULL))
) STRICT;

CREATE INDEX knowledge_runs_order ON knowledge_runs(project_id, created_at DESC, id);
CREATE INDEX knowledge_candidates_order ON knowledge_candidates(project_id, created_at DESC, id);
CREATE TRIGGER knowledge_run_immutable_insert BEFORE INSERT ON knowledge_runs
WHEN EXISTS (SELECT 1 FROM knowledge_runs WHERE project_id = NEW.project_id AND id = NEW.id)
BEGIN SELECT RAISE(ABORT, 'Knowledge runs are immutable'); END;
CREATE TRIGGER knowledge_run_immutable_update BEFORE UPDATE ON knowledge_runs
BEGIN SELECT RAISE(ABORT, 'Knowledge runs are immutable'); END;
CREATE TRIGGER knowledge_run_immutable_delete BEFORE DELETE ON knowledge_runs
BEGIN SELECT RAISE(ABORT, 'Knowledge runs are immutable'); END;
CREATE TRIGGER knowledge_candidate_immutable_insert BEFORE INSERT ON knowledge_candidates
WHEN EXISTS (SELECT 1 FROM knowledge_candidates WHERE project_id = NEW.project_id
    AND (id = NEW.id OR (run_id = NEW.run_id AND chunk_id = NEW.chunk_id)))
BEGIN SELECT RAISE(ABORT, 'Knowledge candidates are immutable'); END;
CREATE TRIGGER knowledge_candidate_immutable_update BEFORE UPDATE ON knowledge_candidates
BEGIN SELECT RAISE(ABORT, 'Knowledge candidates are immutable'); END;
CREATE TRIGGER knowledge_candidate_immutable_delete BEFORE DELETE ON knowledge_candidates
BEGIN SELECT RAISE(ABORT, 'Knowledge candidates are immutable'); END;
CREATE TRIGGER knowledge_review_immutable_insert BEFORE INSERT ON knowledge_candidate_reviews
WHEN EXISTS (SELECT 1 FROM knowledge_candidate_reviews WHERE project_id = NEW.project_id AND candidate_id = NEW.candidate_id)
BEGIN SELECT RAISE(ABORT, 'Knowledge reviews are immutable'); END;
CREATE TRIGGER knowledge_review_immutable_update BEFORE UPDATE ON knowledge_candidate_reviews
BEGIN SELECT RAISE(ABORT, 'Knowledge reviews are immutable'); END;
CREATE TRIGGER knowledge_review_immutable_delete BEFORE DELETE ON knowledge_candidate_reviews
BEGIN SELECT RAISE(ABORT, 'Knowledge reviews are immutable'); END;
