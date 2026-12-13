ALTER TABLE users
    ADD KEY idx_users_role_status (role, status);

ALTER TABLE user_activity_daily
    ADD KEY idx_user_activity_date (activity_date, user_id);

ALTER TABLE ai_monthly_allocations
    ADD KEY idx_ai_monthly_review_queue
        (ai_source, review_status, allocation_year, allocation_month);
