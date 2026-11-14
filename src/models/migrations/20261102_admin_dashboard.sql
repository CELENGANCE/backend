ALTER TABLE users
    ADD COLUMN status ENUM('active', 'suspended', 'blocked') NOT NULL DEFAULT 'active',
    ADD COLUMN status_reason VARCHAR(255) NULL,
    ADD COLUMN status_changed_by BIGINT UNSIGNED NULL,
    ADD COLUMN status_changed_at TIMESTAMP NULL DEFAULT NULL,
    ADD CONSTRAINT fk_users_status_changed_by
        FOREIGN KEY (status_changed_by) REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE user_activity_daily (
    user_id BIGINT UNSIGNED NOT NULL,
    activity_date DATE NOT NULL,
    last_seen_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, activity_date),
    CONSTRAINT fk_user_activity_daily_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

ALTER TABLE ai_monthly_allocations
    ADD COLUMN review_status ENUM('pending', 'approved', 'flagged') NOT NULL DEFAULT 'pending',
    ADD COLUMN review_note VARCHAR(500) NULL,
    ADD COLUMN reviewed_by BIGINT UNSIGNED NULL,
    ADD COLUMN reviewed_at TIMESTAMP NULL DEFAULT NULL,
    ADD CONSTRAINT fk_ai_monthly_allocations_reviewed_by
        FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL;
