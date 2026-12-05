ALTER TABLE fit_gap_reviews ADD COLUMN review_sequence INTEGER CHECK (review_sequence > 0);

CREATE UNIQUE INDEX fit_gap_reviews_single_successor
ON fit_gap_reviews(project_id, requirement_id, previous_review_id)
WHERE previous_review_id IS NOT NULL;

CREATE TEMP TABLE fit_gap_review_order (
    project_id TEXT NOT NULL,
    id TEXT NOT NULL,
    review_sequence INTEGER NOT NULL CONSTRAINT fit_gap_review_history_matches_legacy_order CHECK (review_sequence > 0),
    PRIMARY KEY (project_id, id)
) STRICT;

WITH RECURSIVE chain(project_id, requirement_id, id, requirement_revision, review_sequence) AS (
    SELECT project_id, requirement_id, id, requirement_revision, 1
    FROM fit_gap_reviews
    WHERE previous_review_id IS NULL
    UNION ALL
    SELECT review.project_id, review.requirement_id, review.id, review.requirement_revision, chain.review_sequence + 1
    FROM chain
    JOIN fit_gap_reviews AS review ON review.project_id = chain.project_id
        AND review.requirement_id = chain.requirement_id
        AND review.previous_review_id = chain.id
        AND review.requirement_revision >= chain.requirement_revision
),
legacy_order AS (
    SELECT project_id, id, row_number() OVER (PARTITION BY project_id, requirement_id ORDER BY rowid) AS review_sequence
    FROM fit_gap_reviews
)
INSERT INTO temp.fit_gap_review_order
SELECT legacy_order.project_id, legacy_order.id,
       CASE WHEN chain.review_sequence = legacy_order.review_sequence THEN chain.review_sequence ELSE 0 END
FROM legacy_order
LEFT JOIN chain ON chain.project_id = legacy_order.project_id AND chain.id = legacy_order.id;

UPDATE fit_gap_reviews
SET review_sequence = fit_gap_review_order.review_sequence
FROM temp.fit_gap_review_order
WHERE fit_gap_reviews.project_id = fit_gap_review_order.project_id AND fit_gap_reviews.id = fit_gap_review_order.id;

DROP TABLE temp.fit_gap_review_order;

CREATE UNIQUE INDEX fit_gap_reviews_sequence
ON fit_gap_reviews(project_id, requirement_id, review_sequence);

CREATE TRIGGER fit_gap_reviews_append BEFORE INSERT ON fit_gap_reviews
WHEN NEW.review_sequence IS NOT (
    SELECT coalesce(max(review_sequence), 0) + 1 FROM fit_gap_reviews
    WHERE project_id = NEW.project_id AND requirement_id = NEW.requirement_id
) OR NEW.previous_review_id IS NOT (
    SELECT id FROM fit_gap_reviews
    WHERE project_id = NEW.project_id AND requirement_id = NEW.requirement_id
    ORDER BY review_sequence DESC LIMIT 1
) OR NEW.requirement_revision IS NOT (
    SELECT revision FROM requirements WHERE project_id = NEW.project_id AND id = NEW.requirement_id
) OR EXISTS (
    SELECT 1 FROM fit_gap_reviews WHERE project_id = NEW.project_id AND id = NEW.id
)
BEGIN
    SELECT RAISE(ABORT, 'Fit-Gap review must append to the current requirement and review');
END;

CREATE TRIGGER fit_gap_reviews_no_update BEFORE UPDATE ON fit_gap_reviews
BEGIN
    SELECT RAISE(ABORT, 'Fit-Gap review history is immutable');
END;

CREATE TRIGGER fit_gap_reviews_no_delete BEFORE DELETE ON fit_gap_reviews
BEGIN
    SELECT RAISE(ABORT, 'Fit-Gap review history is immutable');
END;
