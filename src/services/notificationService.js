const db = require('../config/database');

const notificationClients = new Map();

function subscribeToNotifications(userId, response) {
    const normalizedUserId = String(userId);
    const clients = notificationClients.get(normalizedUserId) || new Set();
    clients.add(response);
    notificationClients.set(normalizedUserId, clients);

    const heartbeat = setInterval(() => {
        if (!response.writableEnded && !response.destroyed) response.write(': keep-alive\n\n');
    }, 25000);

    response.on('close', () => {
        clearInterval(heartbeat);
        clients.delete(response);
        if (clients.size === 0) notificationClients.delete(normalizedUserId);
    });
}

function publishNotification(userId, notification) {
    const recipients = userId == null
        ? [...notificationClients.values()].flatMap((clients) => [...clients])
        : [...(notificationClients.get(String(userId)) || [])];
    const event = `data: ${JSON.stringify(notification)}\n\n`;

    for (const response of recipients) {
        if (!response.writableEnded && !response.destroyed) response.write(event);
    }
}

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
    const [result] = await db.query(
        `INSERT INTO notifications
            (title, body, source, target, category, action, user_id)
         VALUES (?, ?, 'system', ?, ?, ?, ?)`,
        [title, body, `user:${userId}`, category, action, userId]
    );
    publishNotification(userId, {
        id: result.insertId,
        title,
        body,
        source: 'system',
        target: `user:${userId}`,
        category,
        action,
        created_at: new Date().toISOString()
    });
}

module.exports = {
    ensureNotificationsTable,
    createUserNotification,
    subscribeToNotifications,
    publishNotification
};
