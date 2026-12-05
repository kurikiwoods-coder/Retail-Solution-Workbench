CREATE TABLE trace_edges (
    project_id TEXT NOT NULL REFERENCES projects(id),
    id TEXT NOT NULL,
    source_requirement_id TEXT NOT NULL,
    source_revision INTEGER NOT NULL,
    target_requirement_id TEXT NOT NULL,
    target_revision INTEGER NOT NULL,
    relation TEXT NOT NULL CHECK (relation IN ('DEPENDS_ON', 'REFINES')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, id),
    UNIQUE (project_id, source_requirement_id, source_revision, target_requirement_id, target_revision, relation),
    CHECK (source_requirement_id <> target_requirement_id),
    FOREIGN KEY (project_id, source_requirement_id, source_revision)
        REFERENCES requirement_revisions(project_id, requirement_id, revision),
    FOREIGN KEY (project_id, target_requirement_id, target_revision)
        REFERENCES requirement_revisions(project_id, requirement_id, revision)
) STRICT;

CREATE INDEX trace_edges_target ON trace_edges(project_id, target_requirement_id, target_revision);

CREATE VIEW trace_requirement_state AS
SELECT requirement.project_id, requirement.id, requirement.sequence, requirement.revision,
       revision.statement, revision.in_scope,
       CASE WHEN EXISTS (
           SELECT 1 FROM requirement_evidence AS evidence
           JOIN evidence_snippets AS snippet ON snippet.project_id = evidence.project_id AND snippet.id = evidence.evidence_id
           JOIN source_revisions AS provenance ON provenance.project_id = snippet.project_id
               AND provenance.id = snippet.source_revision_id
           JOIN sources AS source ON source.project_id = provenance.project_id AND source.id = provenance.source_id
           WHERE evidence.project_id = requirement.project_id AND evidence.requirement_id = requirement.id
               AND evidence.requirement_revision = requirement.revision
               AND (snippet.status <> 'ACTIVE' OR source.status <> 'ACTIVE' OR source.revision <> provenance.revision)
       ) THEN 'STALE' ELSE 'CURRENT' END AS provenance_status
FROM requirements AS requirement
JOIN requirement_revisions AS revision ON revision.project_id = requirement.project_id
    AND revision.requirement_id = requirement.id AND revision.revision = requirement.revision;

CREATE VIEW trace_edge_state AS
SELECT edge.*,
       CASE WHEN source.revision = edge.source_revision AND target.revision = edge.target_revision
           AND source.provenance_status = 'CURRENT' AND target.provenance_status = 'CURRENT'
           THEN 'ACTIVE' ELSE 'STALE' END AS status
FROM trace_edges AS edge
JOIN trace_requirement_state AS source ON source.project_id = edge.project_id AND source.id = edge.source_requirement_id
JOIN trace_requirement_state AS target ON target.project_id = edge.project_id AND target.id = edge.target_requirement_id;

CREATE TRIGGER trace_edges_insert BEFORE INSERT ON trace_edges
BEGIN
    SELECT RAISE(ABORT, 'stale_trace_endpoint')
    WHERE (SELECT status FROM projects WHERE id = NEW.project_id) IS NOT 'ACTIVE'
        OR (SELECT revision FROM trace_requirement_state
            WHERE project_id = NEW.project_id AND id = NEW.source_requirement_id
                AND provenance_status = 'CURRENT') IS NOT NEW.source_revision
        OR (SELECT revision FROM trace_requirement_state
            WHERE project_id = NEW.project_id AND id = NEW.target_requirement_id
                AND provenance_status = 'CURRENT') IS NOT NEW.target_revision;

    SELECT RAISE(ABORT, 'duplicate_trace_link')
    WHERE EXISTS (SELECT 1 FROM trace_edges WHERE project_id = NEW.project_id AND id = NEW.id)
        OR EXISTS (
            SELECT 1 FROM trace_edges
            WHERE project_id = NEW.project_id AND source_requirement_id = NEW.source_requirement_id
                AND source_revision = NEW.source_revision AND target_requirement_id = NEW.target_requirement_id
                AND target_revision = NEW.target_revision AND relation = NEW.relation
        );

    SELECT RAISE(ABORT, 'trace_cycle')
    WHERE EXISTS (
        WITH RECURSIVE reachable(id, revision) AS (
            SELECT NEW.target_requirement_id, NEW.target_revision
            UNION
            SELECT target.id, target.revision FROM reachable
            CROSS JOIN trace_edges AS edge ON edge.project_id = NEW.project_id
                AND edge.source_requirement_id = reachable.id AND edge.source_revision = reachable.revision
            CROSS JOIN trace_requirement_state AS target ON target.project_id = edge.project_id
                AND target.id = edge.target_requirement_id AND target.revision = edge.target_revision
                AND target.provenance_status = 'CURRENT'
        )
        SELECT 1 FROM reachable WHERE id = NEW.source_requirement_id
    );
END;

CREATE TRIGGER trace_edges_no_update BEFORE UPDATE ON trace_edges
BEGIN
    SELECT RAISE(ABORT, 'Trace links are immutable');
END;

CREATE TRIGGER trace_edges_no_delete BEFORE DELETE ON trace_edges
BEGIN
    SELECT RAISE(ABORT, 'Trace links are immutable');
END;
