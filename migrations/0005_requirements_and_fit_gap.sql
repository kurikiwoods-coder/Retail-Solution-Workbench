CREATE TABLE requirements (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    sequence INTEGER NOT NULL CHECK (sequence > 0),
    revision INTEGER NOT NULL CHECK (revision > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    UNIQUE (project_id, sequence)
) STRICT;

CREATE TABLE requirement_revisions (
    project_id TEXT NOT NULL,
    requirement_id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    statement TEXT NOT NULL,
    category TEXT NOT NULL,
    stakeholder_id TEXT,
    priority TEXT NOT NULL CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    acceptance_criterion TEXT NOT NULL,
    in_scope INTEGER NOT NULL CHECK (in_scope IN (0, 1)),
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, requirement_id, revision),
    FOREIGN KEY (project_id, requirement_id) REFERENCES requirements(project_id, id),
    FOREIGN KEY (project_id, stakeholder_id) REFERENCES stakeholders(project_id, id)
) STRICT;

CREATE TABLE requirement_evidence (
    project_id TEXT NOT NULL,
    requirement_id TEXT NOT NULL,
    requirement_revision INTEGER NOT NULL,
    evidence_id TEXT NOT NULL,
    PRIMARY KEY (project_id, requirement_id, requirement_revision, evidence_id),
    FOREIGN KEY (project_id, requirement_id, requirement_revision)
        REFERENCES requirement_revisions(project_id, requirement_id, revision),
    FOREIGN KEY (project_id, evidence_id) REFERENCES evidence_snippets(project_id, id)
) STRICT;

CREATE TABLE capabilities (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id)
) STRICT;

CREATE TABLE capability_revisions (
    project_id TEXT NOT NULL,
    capability_id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    product TEXT NOT NULL,
    module TEXT NOT NULL,
    product_version TEXT NOT NULL,
    statement TEXT NOT NULL,
    constraints TEXT NOT NULL,
    source_revision_id TEXT NOT NULL,
    validity TEXT NOT NULL CHECK (validity IN ('ACTIVE', 'RETIRED')),
    verification_state TEXT NOT NULL CHECK (verification_state IN ('UNVERIFIED', 'VERIFIED')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, capability_id, revision),
    FOREIGN KEY (project_id, capability_id) REFERENCES capabilities(project_id, id),
    FOREIGN KEY (project_id, source_revision_id) REFERENCES source_revisions(project_id, id)
) STRICT;

CREATE TABLE fit_gap_candidates (
    project_id TEXT NOT NULL,
    id TEXT NOT NULL,
    requirement_id TEXT NOT NULL,
    requirement_revision INTEGER NOT NULL,
    capability_id TEXT NOT NULL,
    capability_revision INTEGER NOT NULL,
    origin TEXT NOT NULL CHECK (origin IN ('MANUAL', 'RULE')),
    similarity REAL CHECK ((origin = 'MANUAL' AND similarity IS NULL) OR
                           (origin = 'RULE' AND similarity IS NOT NULL AND similarity BETWEEN 0 AND 1)),
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    UNIQUE (project_id, requirement_id, requirement_revision, id),
    UNIQUE (project_id, requirement_id, requirement_revision, capability_id, capability_revision),
    FOREIGN KEY (project_id, requirement_id, requirement_revision)
        REFERENCES requirement_revisions(project_id, requirement_id, revision),
    FOREIGN KEY (project_id, capability_id, capability_revision)
        REFERENCES capability_revisions(project_id, capability_id, revision)
) STRICT;

CREATE TABLE fit_gap_reviews (
    project_id TEXT NOT NULL,
    id TEXT NOT NULL,
    requirement_id TEXT NOT NULL,
    requirement_revision INTEGER NOT NULL,
    previous_review_id TEXT,
    status TEXT NOT NULL CHECK (status IN ('APPROVED', 'REJECTED')),
    category TEXT NOT NULL CHECK (category IN (
        'STANDARD', 'CONFIGURATION', 'INTEGRATION', 'CUSTOMIZATION', 'UNSUPPORTED', 'UNKNOWN'
    )),
    reviewer TEXT NOT NULL,
    rationale TEXT NOT NULL,
    assumptions TEXT NOT NULL,
    constraints TEXT NOT NULL,
    critical_blocker INTEGER NOT NULL CHECK (critical_blocker IN (0, 1)),
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    UNIQUE (project_id, requirement_id, id),
    UNIQUE (project_id, requirement_id, requirement_revision, id),
    FOREIGN KEY (project_id, requirement_id, requirement_revision)
        REFERENCES requirement_revisions(project_id, requirement_id, revision),
    FOREIGN KEY (project_id, requirement_id, previous_review_id)
        REFERENCES fit_gap_reviews(project_id, requirement_id, id)
) STRICT;

CREATE TABLE fit_gap_review_candidates (
    project_id TEXT NOT NULL,
    requirement_id TEXT NOT NULL,
    requirement_revision INTEGER NOT NULL,
    review_id TEXT NOT NULL,
    candidate_id TEXT NOT NULL,
    PRIMARY KEY (project_id, review_id, candidate_id),
    FOREIGN KEY (project_id, requirement_id, requirement_revision, review_id)
        REFERENCES fit_gap_reviews(project_id, requirement_id, requirement_revision, id),
    FOREIGN KEY (project_id, requirement_id, requirement_revision, candidate_id)
        REFERENCES fit_gap_candidates(project_id, requirement_id, requirement_revision, id)
) STRICT;

CREATE TABLE fit_gap_invalidations (
    project_id TEXT NOT NULL,
    review_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, review_id),
    FOREIGN KEY (project_id, review_id) REFERENCES fit_gap_reviews(project_id, id)
) STRICT;

CREATE INDEX requirement_evidence_snippet ON requirement_evidence(project_id, evidence_id);
CREATE INDEX capabilities_project_order ON capabilities(project_id, created_at DESC, id);
CREATE INDEX capability_revisions_source ON capability_revisions(project_id, source_revision_id);
CREATE INDEX fit_gap_candidates_capability ON fit_gap_candidates(project_id, capability_id, capability_revision);
CREATE INDEX fit_gap_reviews_requirement ON fit_gap_reviews(project_id, requirement_id, created_at DESC, id);
CREATE INDEX fit_gap_review_candidates_candidate ON fit_gap_review_candidates(project_id, candidate_id);

CREATE VIEW fit_gap_review_evidence AS
SELECT review.project_id, review.id AS review_id, evidence.evidence_id, snippet.source_revision_id
FROM fit_gap_reviews AS review
JOIN requirement_evidence AS evidence ON evidence.project_id = review.project_id
    AND evidence.requirement_id = review.requirement_id
    AND evidence.requirement_revision = review.requirement_revision
JOIN evidence_snippets AS snippet ON snippet.project_id = evidence.project_id AND snippet.id = evidence.evidence_id
WHERE review.status = 'APPROVED';

CREATE VIEW fit_gap_review_capabilities AS
SELECT review.project_id, review.id AS review_id, candidate.capability_id, candidate.capability_revision,
       capability.source_revision_id
FROM fit_gap_reviews AS review
JOIN fit_gap_review_candidates AS chosen ON chosen.project_id = review.project_id AND chosen.review_id = review.id
JOIN fit_gap_candidates AS candidate ON candidate.project_id = chosen.project_id AND candidate.id = chosen.candidate_id
JOIN capability_revisions AS capability ON capability.project_id = candidate.project_id
    AND capability.capability_id = candidate.capability_id AND capability.revision = candidate.capability_revision
WHERE review.status = 'APPROVED';

CREATE TRIGGER fit_gap_requirement_revision AFTER UPDATE OF revision ON requirements
WHEN NEW.revision <> OLD.revision
BEGIN
    INSERT OR IGNORE INTO fit_gap_invalidations
    SELECT NEW.project_id, id, 'REQUIREMENT_REVISED', NEW.updated_at
    FROM fit_gap_reviews WHERE project_id = NEW.project_id AND requirement_id = NEW.id AND status = 'APPROVED';
END;

CREATE TRIGGER fit_gap_capability_revision AFTER UPDATE OF revision ON capabilities
WHEN NEW.revision <> OLD.revision
BEGIN
    INSERT OR IGNORE INTO fit_gap_invalidations
    SELECT NEW.project_id, review_id, 'CAPABILITY_REVISED', NEW.updated_at
    FROM fit_gap_review_capabilities WHERE project_id = NEW.project_id AND capability_id = NEW.id;
END;

CREATE TRIGGER fit_gap_evidence_archive AFTER UPDATE OF status ON evidence_snippets
WHEN NEW.status = 'ARCHIVED' AND OLD.status <> NEW.status
BEGIN
    INSERT OR IGNORE INTO fit_gap_invalidations
    SELECT NEW.project_id, review_id, 'EVIDENCE_ARCHIVED', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    FROM fit_gap_review_evidence WHERE project_id = NEW.project_id AND evidence_id = NEW.id;
END;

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
