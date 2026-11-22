const db = require('../config/database');
const { ensureNotificationsTable } = require('../services/notificationService');

exports.listNotifications = async (req, res) => {
    try {
        await ensureNotificationsTable();
        const [notifications] = await db.query(
            `SELECT id, title, body, source, target, category, action, created_at
             FROM notifications
             WHERE target = 'all_users'
                OR target = ?
             ORDER BY created_at DESC
             LIMIT 100`,
            [`user:${req.user.id}`]
        );
        res.json({ success: true, data: notifications });
    } catch (error) {
        console.error('Notification list error:', error);
        res.status(500).json({ success: false, message: 'Failed to load notifications' });
    }
};

exports.createAnnouncement = async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const message = typeof body.body === 'string' ? body.body.trim() : '';
    if (!title || title.length > 150) {
        return res.status(400).json({
            success: false,
            message: 'Notification title must contain 1 to 150 characters'
        });
    }
    if (!message || message.length > 500) {
        return res.status(400).json({
            success: false,
            message: 'Notification body must contain 1 to 500 characters'
        });
    }
    try {
        await ensureNotificationsTable();
        const [result] = await db.query(
            `INSERT INTO notifications
                (title, body, source, target, created_by)
             VALUES (?, ?, 'announcement', 'all_users', ?)`,
            [title, message, req.user.id]
        );
        res.status(201).json({
            success: true,
            data: {
                id: result.insertId,
                title,
                body: message,
                source: 'announcement',
                target: 'all_users'
            }
        });
    } catch (error) {
        console.error('Announcement create error:', error);
        res.status(500).json({ success: false, message: 'Failed to send announcement' });
    }
};

exports.listAdminNotifications = async (req, res) => {
    try {
        await ensureNotificationsTable();
        const [notifications] = await db.query(
            `SELECT id, title, body, source, target, category, action, created_at
             FROM notifications
             ORDER BY created_at DESC
             LIMIT 100`
        );
        res.json({ success: true, data: notifications });
    } catch (error) {
        console.error('Admin notification history error:', error);
        res.status(500).json({ success: false, message: 'Failed to load notification history' });
    }
};
