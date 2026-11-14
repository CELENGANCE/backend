ALTER TABLE ai_monthly_allocations
    ADD COLUMN ai_source ENUM('ai', 'fallback', 'legacy') NOT NULL DEFAULT 'legacy',
    ADD COLUMN raw_needs_percent DECIMAL(8, 2) NULL,
    ADD COLUMN raw_savings_percent DECIMAL(8, 2) NULL,
    ADD COLUMN raw_invest_percent DECIMAL(8, 2) NULL,
    ADD COLUMN raw_percentages_valid TINYINT(1) NOT NULL DEFAULT 0,
    MODIFY COLUMN review_status
        ENUM('not_applicable', 'pending', 'approved', 'flagged')
        NOT NULL DEFAULT 'not_applicable';

UPDATE ai_monthly_allocations
SET review_status = 'not_applicable'
WHERE ai_source = 'legacy';
