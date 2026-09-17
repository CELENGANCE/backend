const db = require('../config/database');

exports.getCategories = async (req, res) => {
    try {
        const type = req.query.type;
        const params = [];
        let query = 'SELECT id, name, type FROM categories';

        if (type) {
            if (!['income', 'expense'].includes(type)) {
                return res.status(400).json({ success: false, message: 'Type must be either income or expense' });
            }
            query += ' WHERE type = ?';
            params.push(type);
        }

        query += ' ORDER BY type ASC, name ASC';
        const [categories] = await db.query(query, params);
        res.json({ success: true, data: categories });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};