const jwt = require('jsonwebtoken');
const db = require('../config/database');

module.exports = async (req, res, next) => {
    const authorization = req.headers.authorization;
    const token = authorization && authorization.startsWith('Bearer ')
        ? authorization.slice(7)
        : null;

    if (!token) {
        return res.status(401).json({ success: false, message: 'Authentication token is required' });
    }

    let tokenUser;
    try {
        tokenUser = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: 'Invalid or expired authentication token'
        });
    }

    try {
        const [users] = await db.query(
            'SELECT id, name, email, role, status, status_reason FROM users WHERE id = ?',
            [tokenUser.id]
        );
        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'User account is no longer available'
            });
        }

        const user = users[0];
        if (user.status !== 'active') {
            return res.status(403).json({
                success: false,
                account_status: user.status,
                status_reason: user.status_reason || null,
                message: `Akun Anda ${user.status === 'suspended' ? 'ditangguhkan' : 'diblokir'}.${user.status_reason ? ` Alasan: ${user.status_reason}.` : ''} Hubungi dukungan untuk informasi lebih lanjut.`
            });
        }

        req.user = {
            ...tokenUser,
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role
        };
        await db.query(
            `INSERT INTO user_activity_daily (user_id, activity_date, last_seen_at)
             VALUES (?, CURDATE(), NOW())
             ON DUPLICATE KEY UPDATE last_seen_at = NOW()`,
            [user.id]
        );
    } catch (error) {
        console.error('Authentication middleware error:', error);
        res.status(500).json({
            success: false,
            message: 'Unable to verify the authenticated user'
        });
        return;
    }
    return next();
};
