const db = require('../config/database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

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
                account_status: user.status,
                status_reason: user.status_reason || null,
                message: `Akun Anda ${user.status === 'suspended' ? 'ditangguhkan' : 'diblokir'}.${user.status_reason ? ` Alasan: ${user.status_reason}.` : ''} Hubungi dukungan untuk informasi lebih lanjut.`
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

