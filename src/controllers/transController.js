const db = require('../config/database');
const { createUserNotification } = require('../services/notificationService');

//create transaction
exports.createTransaction = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming you have user ID in the request object
        const { category_id, type, amount, description, transaction_date } = req.body;

        if (!category_id || !type || !amount) {
            return res.status(400).json({
                success: false,
                message: 'Category, type, and amount are required'
            });
        }

        if (!['income', 'expense'].includes(type)) {
            return res.status(400).json({
                success: false,
                message: 'Type must be either income or expense'
            });
        }

        // mastiin kategori ama tipe exist
        const [category] = await db.query('SELECT * FROM categories WHERE id = ? AND type = ?', [category_id, type]);

        if (category.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid category for the specified type'
            });
        }

        const [results] = await db.query('INSERT INTO transactions (user_id, category_id, type, amount, description, transaction_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())',
            [userId, category_id, type, amount, description || null, transaction_date || new Date()]);

        await createUserNotification(userId, {
            title: type === 'income' ? 'Pemasukan berhasil dicatat' : 'Pengeluaran berhasil dicatat',
            body: `${type === 'income' ? 'Pemasukan' : 'Pengeluaran'} sebesar Rp${Number(amount).toLocaleString('id-ID')} untuk kategori ${category[0].name} berhasil dicatat.`,
            category: 'Transaksi',
            action: 'transactions'
        });

        res.status(201).json({
            success: true,
            message: 'Transaction created successfully',
            data: {
                id: results.insertId,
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

// get all transactions
exports.getTransactions = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming you have user ID in the request object

        const [transactions] = await db.query('SELECT t.id, t.type, t.amount, t.description, t.transaction_date, c.name AS category_name FROM transactions t JOIN categories c ON t.category_id = c.id WHERE t.user_id = ? ORDER BY t.transaction_date DESC', [userId]);

        res.json({
            success: true,
            data: transactions
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    }   
};

// GET TRANSACTION BY ID
exports.getTransactionById = async (req, res) => {
    try {
        const userId = req.user.id;
        const transactionId = req.params.id;

        const [transactions] = await db.query(
            `SELECT
                t.id,
                t.type,
                t.amount,
                t.description,
                t.transaction_date,
                c.id AS category_id,
                c.name AS category_name
             FROM transactions t
             JOIN categories c
                ON t.category_id = c.id
             WHERE t.id = ?
             AND t.user_id = ?`,
            [transactionId, userId]
        );

        if (transactions.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Transaction not found"
            });
        }

        res.json({
            success: true,
            data: transactions[0]
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
};

//update transaction
exports.updateTransaction = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming you have user ID in the request object
        const transactionId = req.params.id;
        const { category_id, type, amount, description, transaction_date } = req.body;

        const [result] = await db.query('UPDATE transactions SET category_id = ?, type = ?, amount = ?, description = ?, transaction_date = ?, updated_at = NOW() WHERE id = ? AND user_id = ?', 
            [category_id, type, amount, description || null, transaction_date || new Date(), transactionId, userId]);

        res.json({
            success: true,
            message: 'Transaction updated successfully'
        }); 
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    }
};

// delete
exports.deleteTransaction = async (req, res) => {
    try {
        const userId = req.user.id;
        const transactionId = req.params.id;

        const [result] = await db.query('DELETE FROM transactions WHERE id = ? AND user_id = ?', [transactionId, userId]);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Transaction not found"
            });
        }

        res.json({
            success: true,
            message: 'Transaction deleted successfully'
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    }
};

// summary
exports.getSummary = async (req, res) => {
    try {
        const userId = req.user.id;

        const [summary] = await db.query(`SELECT type, COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? GROUP BY type`, [userId]);

        let income = 0;
        let expense = 0;

        summary.forEach(item => {
            if (item.type === 'income') {
                income = Number(item.total);
            }

            if (item.type === 'expense') {
                expense = Number(item.total);
            }
        });

        res.json({
            success: true,
            data: {
                income,
                expense,
                balance: income - expense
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

// get spending by category
exports.getSpendingByCategory = async (req, res) => {
    try {
        const userId = req.user.id;

        const [data] = await db.query(`SELECT c.name AS category, SUM(t.amount) AS total FROM transactions t JOIN categories c ON t.category_id = c.id WHERE t.user_id = ? AND t.type = 'expense' GROUP BY c.id, c.name ORDER BY total DESC`, [userId]);

        res.json({
            success: true,
            data
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    }
};
