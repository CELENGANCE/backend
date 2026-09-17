const db = require('../config/database');

//create savings goal
exports.createGoal = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming you have user ID in the request object
        const { name, target_amount, deadline } = req.body;

        if (!name || !target_amount || !deadline) {
            return res.status(400).json({
                success: false,
                message: 'Name, target amount, and deadline are required'
            });
        }

        const [result] = await db.query('INSERT INTO savings_goals (user_id, name, target_amount,current_amount, deadline, created_at, updated_at) VALUES (?, ?, ?, 0, ?, NOW(), NOW())', [userId, name, target_amount, deadline]);

        res.status(201).json({
            success: true,
            message: 'Savings goal created successfully',
            data: {
                id: result.insertId,
                name,
                target_amount,
                current_amount: 0,
                deadline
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

// get all savings goals
exports.getGoals = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming you have user ID in the request object

        const [goals] = await db.query(`SELECT * FROM savings_goals WHERE user_id = ? ORDER BY deadline ASC`, [userId]);

        const formattedGoals = goals.map(goal => {
            const percentage = 
            Number (goal.target_amount) > 0 ? (Number(goal.current_amount) / Number(goal.target_amount)) * 100 : 0;

            return {
                ...goal,
                percentage: Math.min(Math.round(percentage), 100), // Ensure percentage does not exceed 100
                remaining_amount: Math.max(Number(goal.target_amount) - Number(goal.current_amount), 0) // Ensure remaining amount is not negative
            };
        });

        res.json({
            success: true,
            data: formattedGoals
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    }

};

// get savings goal by ID
exports.getGoalById = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming you have user ID in the request object
        const goalId = req.params.id;

        const [goals] = await db.query('SELECT * FROM savings_goals WHERE id = ? AND user_id = ?', [goalId, userId]);

        if (goals.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found'
            });
        }

        const goal = goals[0];

        const percentage = 
        Number (goal.target_amount) > 0 ? (Number(goal.current_amount) / Number(goal.target_amount)) * 100 : 0;

        res.json({
            success: true,
            data: {
                ...goal,
                percentage: Math.min(Math.round(percentage), 100), // Ensure percentage does not exceed 100
                remaining_amount: Math.max(Number(goal.target_amount) - Number(goal.current_amount), 0) // Ensure remaining amount is not negative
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

// add amount to savings goal
exports.addAmountToGoal = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming you have user ID in the request object
        const goalId = req.params.id;
        const { amount } = req.body;

        if (!amount || Number(amount) <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Amount must be a positive number'
            });
        }

        const [goals] = await db.query('SELECT * FROM savings_goals WHERE id = ? AND user_id = ?', [goalId, userId]);

        if (goals.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found'
            });
        }

        const goal = goals[0];

        const newAmount = Number(goal.current_amount) + Number(amount);

        await db.query('UPDATE savings_goals SET current_amount = ?, updated_at = NOW() WHERE id = ? AND user_id = ?', [newAmount, goalId, userId]);

        res.json({
            success: true,
            message: 'Money added to savings goal successfully',
            data: {
                current_amount: newAmount,
                remaining_amount: Math.max(Number(goal.target_amount) - newAmount, 0), // Ensure remaining amount is not negative
                completed: newAmount >= Number(goal.target_amount) // Check if the goal is completed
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

// UPDATE GOAL
exports.updateGoal = async (req, res) => {
    try {
        const userId = req.user.id;
        const goalId = req.params.id;

        const {
            name,
            target_amount,
            deadline
        } = req.body;

        const [result] = await db.query(
            `UPDATE savings_goals
             SET name = ?,
                 target_amount = ?,
                 deadline = ?,
                 updated_at = NOW()
             WHERE id = ?
             AND user_id = ?`,
            [
                name,
                target_amount,
                deadline,
                goalId,
                userId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Savings goal not found"
            });
        }

        res.json({
            success: true,
            message: "Savings goal updated successfully"
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
};


// DELETE GOAL
exports.deleteGoal = async (req, res) => {
    try {
        const userId = req.user.id;
        const goalId = req.params.id;

        const [result] = await db.query(
            `DELETE FROM savings_goals
             WHERE id = ?
             AND user_id = ?`,
            [goalId, userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Savings goal not found"
            });
        }

        res.json({
            success: true,
            message: "Savings goal deleted successfully"
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
};