const db = require('../config/database');

// get profile
exports.getProfile = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming you have user ID in the request object

        const [user] = await db.query('SELECT id, name, email, created_at, updated_at FROM users WHERE id = ?', [userId]);

        if (user.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        res.json({
            success: true,
            data: user[0]
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    }
};

// update profile
exports.updateProfile = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming you have user ID in the request object
        const { name, email } = req.body;

        await db.query('UPDATE users SET name = ?, email = ?, updated_at = NOW() WHERE id = ?', [name, email, userId]);

        res.json({
            success: true,
            message: 'Profile updated successfully'
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    }
};

exports.getFinancialProfile = async (req, res) => {
    try {
        const userId = req.user.id;
        const [profiles] = await db.query(
            'SELECT income, daily_expense, biggest_expense, consumption_habit FROM financial_profiles WHERE user_id = ?',
            [userId]
        );

        res.json({
            success: true,
            data: profiles[0] || null
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

//Dashboard
exports.dashboard = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming you have user ID in the request object

        //total income
        const [income] = await db.query('SELECT SUM(amount) AS total_income FROM transactions WHERE user_id = ? AND type = "income"', [userId]);

        //total expense
        const [expense] = await db.query('SELECT SUM(amount) AS total_expense FROM transactions WHERE user_id = ? AND type = "expense"', [userId]);

        // Active Saving goals
        const [goals] = await db.query('SELECT COUNT(*) AS active_goals FROM savings_goals WHERE user_id = ? AND (deadline IS NULL OR deadline >= CURDATE())', [userId]);

        const totalIncome = Number(income[0].total_income || 0);
        const totalExpense = Number(expense[0].total_expense || 0);

        res.json({
            success: true,
            data: {
                income: totalIncome,
                expense: totalExpense,
                balance: totalIncome - totalExpense,
                active_goals: Number(goals[0].active_goals || 0)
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

exports.saveOnboarding = async (req, res) => {
    try {
        const userId = req.user.id;
        const { income, daily_expense, biggest_expense, consumption_habit } = req.body;

        const biggestExpense = typeof biggest_expense === 'string' ? biggest_expense.trim() : '';
        const consumptionHabit = typeof consumption_habit === 'string' ? consumption_habit.trim() : '';
        if (
            income === undefined ||
            income === null ||
            income === '' ||
            daily_expense === undefined ||
            daily_expense === null ||
            daily_expense === '' ||
            !biggestExpense ||
            !consumptionHabit
        ) {
            return res.status(400).json({ success: false, message: 'All financial profile fields are required' });
        }

        if (biggestExpense.length > 150 || consumptionHabit.length > 255) {
            return res.status(400).json({ success: false, message: 'Financial profile text fields are too long' });
        }

        const monthlyIncome = Number(income);
        const dailyExpense = Number(daily_expense);
        if (
            !Number.isFinite(monthlyIncome) ||
            monthlyIncome < 0 ||
            !Number.isFinite(dailyExpense) ||
            dailyExpense < 0
        ) {
            return res.status(400).json({ success: false, message: 'Income and daily expense must be non-negative numbers' });
        }

        await db.query(
            `INSERT INTO financial_profiles (user_id, income, daily_expense, biggest_expense, consumption_habit)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE income = VALUES(income), daily_expense = VALUES(daily_expense), biggest_expense = VALUES(biggest_expense), consumption_habit = VALUES(consumption_habit), updated_at = CURRENT_TIMESTAMP`,
            [userId, monthlyIncome, dailyExpense, biggestExpense, consumptionHabit]
        );

        await db.query('UPDATE users SET onboarding_completed = 1, updated_at = NOW() WHERE id = ?', [userId]);

        res.json({ success: true, message: 'Onboarding saved successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};
