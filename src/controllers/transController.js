const db = require('../config/database');
const { createUserNotification } = require('../services/notificationService');

function requestError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

function normalizeGoalDebits(value) {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) {
        throw requestError(400, 'Goal debits must be a list');
    }

    const debits = value.map((item) => ({
        goalId: Number(item?.goal_id),
        amount: Number(item?.amount)
    }));
    if (debits.some((item) =>
        !Number.isSafeInteger(item.goalId) || item.goalId <= 0 ||
        !Number.isSafeInteger(item.amount) || item.amount <= 0
    )) {
        throw requestError(400, 'Each goal debit must have a valid goal and positive whole amount');
    }
    if (new Set(debits.map((item) => item.goalId)).size !== debits.length) {
        throw requestError(400, 'Each goal can only be used once per expense');
    }
    return debits;
}

async function getFinancialPosition(connection, userId, excludeTransactionId) {
    const excludeClause = excludeTransactionId ? 'AND id <> ?' : '';
    const params = excludeTransactionId
        ? [userId, excludeTransactionId]
        : [userId];
    const [[summary]] = await connection.query(
        `SELECT
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expenses
         FROM transactions
         WHERE user_id = ? ${excludeClause}`,
        params
    );
    const [goals] = await connection.query(
        `SELECT id, current_amount
         FROM savings_goals
         WHERE user_id = ?
         ORDER BY id ASC
         FOR UPDATE`,
        [userId]
    );
    const income = Number(summary.income);
    const expenses = Number(summary.expenses);
    const lockedInGoals = goals.reduce(
        (total, goal) => total + Number(goal.current_amount),
        0
    );
    return {
        goals,
        income,
        expenses,
        lockedInGoals,
        availableBalance: income - expenses - lockedInGoals
    };
}

async function applyGoalDebits(
    connection,
    userId,
    transactionId,
    expenseAmount,
    requestedDebits
) {
    const position = await getFinancialPosition(
        connection,
        userId,
        transactionId
    );
    const shortfall = Math.max(0, expenseAmount - position.availableBalance);
    const requiredDebit = Math.min(shortfall, position.lockedInGoals);
    const debits = normalizeGoalDebits(requestedDebits);
    const requestedTotal = debits.reduce((total, debit) => total + debit.amount, 0);

    if (!Number.isSafeInteger(requestedTotal) || requestedTotal !== requiredDebit) {
        throw requestError(
            409,
            `Choose goals to cover Rp${requiredDebit.toLocaleString('id-ID')} from savings`
        );
    }

    const goalsById = new Map(
        position.goals.map((goal) => [Number(goal.id), goal])
    );
    for (const debit of debits) {
        const goal = goalsById.get(debit.goalId);
        if (!goal || debit.amount > Number(goal.current_amount)) {
            throw requestError(409, 'A selected goal no longer has enough savings');
        }
    }

    for (const debit of debits) {
        await connection.query(
            `UPDATE savings_goals
             SET current_amount = current_amount - ?, updated_at = NOW()
             WHERE id = ? AND user_id = ?`,
            [debit.amount, debit.goalId, userId]
        );
        await connection.query(
            `INSERT INTO transaction_goal_debits
                (transaction_id, user_id, goal_id, amount)
             VALUES (?, ?, ?, ?)`,
            [transactionId, userId, debit.goalId, debit.amount]
        );
    }

    return {
        debits,
        requiredDebit,
        availableBalanceAfter:
            position.availableBalance - expenseAmount + requestedTotal
    };
}

//create transaction
exports.createTransaction = async (req, res) => {
    let connection;
    let transactionStarted = false;
    try {
        const userId = req.user.id;
        const {
            category_id,
            type,
            amount,
            description,
            transaction_date,
            goal_debits
        } = req.body;
        const categoryId = Number(category_id);
        const transactionAmount = Number(amount);

        if (!Number.isInteger(categoryId) || categoryId <= 0 ||
            !Number.isSafeInteger(transactionAmount) || transactionAmount <= 0) {
            return res.status(400).json({
                success: false,
                message: 'A valid category and positive whole amount are required'
            });
        }

        if (!['income', 'expense'].includes(type)) {
            return res.status(400).json({
                success: false,
                message: 'Type must be either income or expense'
            });
        }

        const [category] = await db.query(
            'SELECT * FROM categories WHERE id = ? AND type = ?',
            [categoryId, type]
        );

        if (category.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid category for the specified type'
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;
        await connection.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);

        const [results] = await connection.query(
            `INSERT INTO transactions
                (user_id, category_id, type, amount, description, transaction_date, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
            [userId, categoryId, type, transactionAmount, description || null, transaction_date || new Date()]
        );

        const goalDebitResult = type === 'expense'
            ? await applyGoalDebits(
                connection,
                userId,
                results.insertId,
                transactionAmount,
                goal_debits
            )
            : { debits: [], requiredDebit: 0, availableBalanceAfter: null };

        await connection.commit();
        transactionStarted = false;

        try {
            await createUserNotification(userId, {
                title: type === 'income' ? 'Pemasukan berhasil dicatat' : 'Pengeluaran berhasil dicatat',
                body: `${type === 'income' ? 'Pemasukan' : 'Pengeluaran'} sebesar Rp${transactionAmount.toLocaleString('id-ID')} untuk kategori ${category[0].name} berhasil dicatat.`,
                category: 'Transaksi',
                action: 'transactions'
            });
        } catch (notificationError) {
            console.error('Transaction saved but notification failed:', notificationError);
        }

        res.status(201).json({
            success: true,
            message: 'Transaction created successfully',
            data: {
                id: results.insertId,
                goal_debits: goalDebitResult.debits,
                available_balance: goalDebitResult.availableBalanceAfter,
            }
        });
    } catch (error) {
        if (connection && transactionStarted) await connection.rollback();
        if (error.status) {
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }
        console.error('Create transaction failed:', error);
        return res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    } finally {
        if (connection) connection.release();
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
    let connection;
    let transactionStarted = false;
    try {
        const userId = req.user.id;
        const transactionId = req.params.id;
        const { category_id, type, amount, description, transaction_date, goal_debits } = req.body;
        const categoryId = Number(category_id);
        const transactionAmount = Number(amount);
        if (!Number.isInteger(categoryId) || categoryId <= 0 ||
            !Number.isSafeInteger(transactionAmount) || transactionAmount <= 0 ||
            !['income', 'expense'].includes(type)) {
            return res.status(400).json({ success: false, message: 'Invalid transaction details' });
        }

        const [category] = await db.query(
            'SELECT id FROM categories WHERE id = ? AND type = ?',
            [categoryId, type]
        );
        if (category.length === 0) {
            return res.status(400).json({ success: false, message: 'Invalid category for the specified type' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;
        await connection.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
        const [rows] = await connection.query(
            'SELECT id, type, amount FROM transactions WHERE id = ? AND user_id = ? FOR UPDATE',
            [transactionId, userId]
        );
        if (rows.length === 0) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(404).json({ success: false, message: 'Transaction not found' });
        }
        const [existingDebits] = await connection.query(
            'SELECT goal_id, amount FROM transaction_goal_debits WHERE transaction_id = ? AND user_id = ? FOR UPDATE',
            [transactionId, userId]
        );
        if (existingDebits.length > 0 &&
            (rows[0].type !== type || Number(rows[0].amount) !== transactionAmount)) {
            throw requestError(409, 'This expense used goal savings. Delete and re-add it to change its amount or type.');
        }

        await connection.query(
            `UPDATE transactions
             SET category_id = ?, type = ?, amount = ?, description = ?, transaction_date = ?, updated_at = NOW()
             WHERE id = ? AND user_id = ?`,
            [categoryId, type, transactionAmount, description || null, transaction_date || new Date(), transactionId, userId]
        );
        if (type === 'expense' && existingDebits.length === 0) {
            await applyGoalDebits(connection, userId, transactionId, transactionAmount, goal_debits);
        }

        await connection.commit();
        transactionStarted = false;

        res.json({
            success: true,
            message: 'Transaction updated successfully'
        });
    } catch (error) {
        if (connection && transactionStarted) await connection.rollback();
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    } finally {
        if (connection) connection.release();
    }
};

// delete
exports.deleteTransaction = async (req, res) => {
    let connection;
    let transactionStarted = false;
    try {
        const userId = req.user.id;
        const transactionId = req.params.id;

        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;
        await connection.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
        const [rows] = await connection.query(
            'SELECT id FROM transactions WHERE id = ? AND user_id = ? FOR UPDATE',
            [transactionId, userId]
        );

        if (rows.length === 0) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(404).json({
                success: false,
                message: "Transaction not found"
            });
        }

        const [debits] = await connection.query(
            'SELECT goal_id, amount FROM transaction_goal_debits WHERE transaction_id = ? AND user_id = ? FOR UPDATE',
            [transactionId, userId]
        );
        for (const debit of debits) {
            await connection.query(
                'UPDATE savings_goals SET current_amount = current_amount + ?, updated_at = NOW() WHERE id = ? AND user_id = ?',
                [debit.amount, debit.goal_id, userId]
            );
        }
        await connection.query(
            'DELETE FROM transactions WHERE id = ? AND user_id = ?',
            [transactionId, userId]
        );
        await connection.commit();
        transactionStarted = false;

        res.json({
            success: true,
            message: 'Transaction deleted successfully'
        });
    } catch (error) {
        if (connection && transactionStarted) await connection.rollback();
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    } finally {
        if (connection) connection.release();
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
