const db = require('../config/database');

const getSummary = async (userId) => {
    const [rows] = await db.query(
        'SELECT type, COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? GROUP BY type',
        [userId]
    );

    const income = Number(rows.find((row) => row.type === 'income')?.total || 0);
    const expense = Number(rows.find((row) => row.type === 'expense')?.total || 0);
    return { income, expense, balance: income - expense };
};

module.exports = { getSummary };