const db = require('../config/database');

async function ensureNotificationsTable() {
    await db.query(
        `CREATE TABLE IF NOT EXISTS notifications (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            title VARCHAR(150) NOT NULL,
            body VARCHAR(500) NOT NULL,
            source ENUM('announcement', 'system') NOT NULL,
            target VARCHAR(50) NOT NULL DEFAULT 'all_users',
            category VARCHAR(50) NULL,
            action VARCHAR(50) NULL,
            user_id BIGINT UNSIGNED NULL,
            created_by BIGINT UNSIGNED NULL,
            created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
            KEY idx_notifications_created (created_at),
            KEY idx_notifications_source (source),
            KEY idx_notifications_user (user_id)
        )`
    );

    const [columns] = await db.query(
        `SELECT COLUMN_NAME
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'notifications'`
    );
    const existing = new Set(columns.map((column) => column.COLUMN_NAME));
    if (!existing.has('category')) {
        await db.query('ALTER TABLE notifications ADD COLUMN category VARCHAR(50) NULL');
    }
    if (!existing.has('action')) {
        await db.query('ALTER TABLE notifications ADD COLUMN action VARCHAR(50) NULL');
    }
    if (!existing.has('user_id')) {
        await db.query('ALTER TABLE notifications ADD COLUMN user_id BIGINT UNSIGNED NULL');
        await db.query('ALTER TABLE notifications ADD INDEX idx_notifications_user (user_id)');
    }
}

async function createUserNotification(userId, { title, body, category, action }) {
    await ensureNotificationsTable();
    await db.query(
        `INSERT INTO notifications
            (title, body, source, target, category, action, user_id)
         VALUES (?, ?, 'system', ?, ?, ?, ?)`,
        [title, body, `user:${userId}`, category, action, userId]
    );
}

module.exports = {
    ensureNotificationsTable,
    createUserNotification
};
