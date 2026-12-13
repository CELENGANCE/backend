const db = require('../config/database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');

const googleClient = new OAuth2Client();

//Regis
exports.register = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false, 
                message: 'Please provide name, email, and password' 
            });
        }

        //cek email
        const [existingUser] = await db.query('SELECT * FROM users WHERE email = ?', [email]);

        if (existingUser.length > 0) {
            return res.status(400).json({
                success: false, 
                message: 'Email already registered' 
            });
        }

        // hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        const [result] = await db.query('INSERT INTO users (name, email, password, onboarding_completed, created_at, updated_at) VALUES (?, ?, ?, 0, NOW(), NOW())', [name, email, hashedPassword]);

        res.status(201).json({
            success: true,
            message: 'Registration Successful',
            data: {
                id: result.insertId,
                name,
                email
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    }
};

//Login
exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Email and password are required'
            });
        }

        const [users] = await db.query('SELECT * FROM users WHERE email = ?', [email]);

        if (users.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const user = users[0];

        const passwordMatch = await bcrypt.compare(password, user.password);

        if (!passwordMatch) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        if (user.status && user.status !== 'active') {
            return res.status(403).json({
                success: false,
                message: `This account is ${user.status}. Contact support for assistance.`
            });
        }

        const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' });
        await db.query(
            `INSERT INTO user_activity_daily (user_id, activity_date, last_seen_at)
             VALUES (?, CURDATE(), NOW())
             ON DUPLICATE KEY UPDATE last_seen_at = NOW()`,
            [user.id]
        );

        res.json({
            success: true,
            message: 'Login Successful',
            token,
            data: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role || 'user',
                onboarding_completed: Boolean(user.onboarding_completed)
            }
        });
    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    }
};

exports.googleLogin = async (req, res) => {
    try {
        const { idToken } = req.body;
        const clientId = process.env.GOOGLE_CLIENT_ID;

        if (!idToken) {
            return res.status(400).json({ success: false, message: 'Google ID token is required' });
        }
        if (!clientId) {
            return res.status(503).json({ success: false, message: 'Google Sign-In is not configured on the server' });
        }

        let ticket;
        try {
            ticket = await googleClient.verifyIdToken({ idToken, audience: clientId });
        } catch {
            return res.status(401).json({ success: false, message: 'Invalid or expired Google ID token' });
        }
        const payload = ticket.getPayload();
        if (!payload?.sub || !payload.email || payload.email_verified !== true) {
            return res.status(401).json({ success: false, message: 'Google account email is not verified' });
        }

        const email = payload.email.toLowerCase();
        const name = (payload.name || payload.given_name || email.split('@')[0]).slice(0, 100);
        let [users] = await db.query(
            'SELECT id, name, email, google_id, role, status, onboarding_completed FROM users WHERE google_id = ?',
            [payload.sub]
        );
        let user = users[0];

        if (!user) {
            [users] = await db.query(
                'SELECT id, name, email, google_id, role, status, onboarding_completed FROM users WHERE email = ?',
                [email]
            );
            user = users[0];

            if (user?.google_id && user.google_id !== payload.sub) {
                return res.status(409).json({ success: false, message: 'This email is linked to another Google account' });
            }

            if (user) {
                if (!user.google_id) {
                    try {
                        const [linkResult] = await db.query(
                            'UPDATE users SET google_id = ? WHERE id = ? AND google_id IS NULL',
                            [payload.sub, user.id]
                        );
                        if (linkResult.affectedRows === 1) {
                            user.google_id = payload.sub;
                        } else {
                            [users] = await db.query(
                                'SELECT id, name, email, google_id, role, status, onboarding_completed FROM users WHERE google_id = ?',
                                [payload.sub]
                            );
                            user = users[0];
                            if (!user) {
                                return res.status(409).json({ success: false, message: 'This email is linked to another Google account' });
                            }
                        }
                    } catch (linkError) {
                        if (linkError.code !== 'ER_DUP_ENTRY') throw linkError;
                        return res.status(409).json({ success: false, message: 'This Google account is already linked to another user' });
                    }
                }
            } else {
                const randomPassword = crypto.randomBytes(48).toString('hex');
                const passwordHash = await bcrypt.hash(randomPassword, 10);
                try {
                    const [result] = await db.query(
                        `INSERT INTO users (name, email, google_id, password, role, onboarding_completed, created_at, updated_at)
                         VALUES (?, ?, ?, ?, 'user', 0, NOW(), NOW())`,
                        [name, email, payload.sub, passwordHash]
                    );
                    user = {
                        id: result.insertId,
                        name,
                        email,
                        google_id: payload.sub,
                        role: 'user',
                        status: 'active',
                        onboarding_completed: 0
                    };
                } catch (insertError) {
                    // Handle another Google sign-up for this email arriving at the same time.
                    if (insertError.code !== 'ER_DUP_ENTRY') throw insertError;
                    [users] = await db.query(
                        'SELECT id, name, email, google_id, role, status, onboarding_completed FROM users WHERE google_id = ?',
                        [payload.sub]
                    );
                    user = users[0];
                    if (!user) {
                        return res.status(409).json({ success: false, message: 'This email is already linked to another account' });
                    }
                }
            }
        }

        if (!user) {
            return res.status(500).json({ success: false, message: 'Unable to load Google account' });
        }
        if (user.status && user.status !== 'active') {
            return res.status(403).json({ success: false, message: `This account is ${user.status}. Contact support for assistance.` });
        }

        const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' });
        await db.query(
            `INSERT INTO user_activity_daily (user_id, activity_date, last_seen_at)
             VALUES (?, CURDATE(), NOW())
             ON DUPLICATE KEY UPDATE last_seen_at = NOW()`,
            [user.id]
        );

        return res.json({
            success: true,
            message: 'Google Login Successful',
            token,
            data: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role || 'user',
                onboarding_completed: Boolean(user.onboarding_completed)
            }
        });
    } catch (error) {
        console.error('Google login failed:', error);
        return res.status(500).json({ success: false, message: 'Google login failed' });
    }
};
