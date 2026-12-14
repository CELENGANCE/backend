const db = require('../config/database');
const {
    exceedsSavingsAllocation,
    reconcileGoalContributions
} = require('../services/allocationService');
const { createUserNotification } = require('../services/notificationService');
const { recordMovement } = require('../services/savingsService');

//create savings goal
exports.createGoal = async (req, res) => {
    try {
        const userId = req.user.id;
        const { name, target_amount, deadline } = req.body;
        const goalName = typeof name === 'string' ? name.trim() : '';
        const targetAmount = Number(target_amount);

        if (
            !goalName ||
            !Number.isFinite(targetAmount) ||
            targetAmount <= 0 ||
            !deadline
        ) {
            return res.status(400).json({
                success: false,
                message: 'A valid name, positive target amount, and deadline are required'
            });
        }

        const [result] = await db.query('INSERT INTO savings_goals (user_id, name, target_amount,current_amount, deadline, created_at, updated_at) VALUES (?, ?, ?, 0, ?, NOW(), NOW())', [userId, goalName, targetAmount, deadline]);

        res.status(201).json({
            success: true,
            message: 'Savings goal created successfully',
            data: {
                id: result.insertId,
                name: goalName,
                target_amount: targetAmount,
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
    let connection;
    let transactionStarted = false;
    try {
        const userId = req.user.id;
        const goalId = req.params.id;
        const amount = Number(req.body.amount);

        if (!Number.isFinite(amount) || amount <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Amount must be a positive number'
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        const [allocations] = await connection.query(
            `SELECT id, savings_amount
             FROM ai_monthly_allocations
             WHERE user_id = ?
               AND allocation_year = YEAR(CURDATE())
               AND allocation_month = MONTH(CURDATE())
             FOR UPDATE`,
            [userId]
        );
        if (allocations.length === 0) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(409).json({
                success: false,
                message: 'AI savings allocation is not available for this month'
            });
        }

        const [goals] = await connection.query(
            'SELECT * FROM savings_goals WHERE id = ? AND user_id = ? FOR UPDATE',
            [goalId, userId]
        );
        if (goals.length === 0) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found'
            });
        }

        const goal = goals[0];
        const remainingGoalAmount = Math.max(
            Number(goal.target_amount) - Number(goal.current_amount),
            0
        );
        if (amount > remainingGoalAmount) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(400).json({
                success: false,
                message: 'Amount exceeds the remaining goal target'
            });
        }

        const allocation = allocations[0];
        const [contributionRows] = await connection.query(
            `SELECT COALESCE(SUM(amount), 0) AS total
             FROM ai_goal_contributions
             WHERE allocation_id = ? AND user_id = ?`,
            [allocation.id, userId]
        );
        const currentContributions = Number(contributionRows[0].total);
        if (
            exceedsSavingsAllocation(
                amount,
                currentContributions,
                allocation.savings_amount
            )
        ) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(400).json({
                success: false,
                message: 'Nominal melebihi savings allocation'
            });
        }

        const newAmount = Number(goal.current_amount) + Number(amount);
        await connection.query(
            'UPDATE savings_goals SET current_amount = ?, updated_at = NOW() WHERE id = ? AND user_id = ?',
            [newAmount, goalId, userId]
        );
        await connection.query(
            `INSERT INTO ai_goal_contributions (allocation_id, user_id, goal_id, amount)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE amount = amount + VALUES(amount)`,
            [allocation.id, userId, goalId, amount]
        );
        await recordMovement(connection, userId, null, goalId, amount);
        const remainingSavingsAmount = Math.max(
            Number(allocation.savings_amount) - currentContributions - amount,
            0
        );
        await connection.commit();
        transactionStarted = false;

        if (newAmount >= Number(goal.target_amount)) {
            await createUserNotification(userId, {
                title: 'Target tabungan tercapai',
                body: `Selamat! Target tabungan ${goal.name} sebesar Rp${Number(goal.target_amount).toLocaleString('id-ID')} telah tercapai.`,
                category: 'Target Tabungan',
                action: 'savings_goals'
            });
        }

        res.json({
            success: true,
            message: 'Money added to savings goal successfully',
            data: {
                current_amount: newAmount,
                remaining_amount: Math.max(Number(goal.target_amount) - newAmount, 0),
                completed: newAmount >= Number(goal.target_amount),
                remaining_savings_amount: remainingSavingsAmount
            }
        });
    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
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

exports.allocateSavingsToGoals = async (req, res) => {
    let connection;
    let transactionStarted = false;
    try {
        const userId = req.user.id;
        const allocations = req.body.allocations;
        if (
            !Array.isArray(allocations) ||
            allocations.length === 0 ||
            allocations.some((item) =>
                !item ||
                !Number.isInteger(Number(item.goal_id)) ||
                Number(item.goal_id) <= 0 ||
                !Number.isSafeInteger(Number(item.amount)) ||
                Number(item.amount) < 0
            )
        ) {
            return res.status(400).json({
                success: false,
                message: 'Provide goal allocations with non-negative whole-number amounts'
            });
        }

        const normalized = allocations.map((item) => ({
            goalId: Number(item.goal_id),
            amount: Number(item.amount)
        }));
        const goalIds = normalized.map((item) => item.goalId);
        if (new Set(goalIds).size !== goalIds.length) {
            return res.status(400).json({
                success: false,
                message: 'Each goal can only appear once per allocation'
            });
        }

        const requestedTotal = normalized.reduce(
            (total, item) => total + item.amount,
            0
        );
        if (!Number.isSafeInteger(requestedTotal)) {
            return res.status(400).json({
                success: false,
                message: 'Allocation amount is too large'
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        const [allocationRows] = await connection.query(
            `SELECT id, savings_amount
             FROM ai_monthly_allocations
             WHERE user_id = ?
               AND allocation_year = YEAR(CURDATE())
               AND allocation_month = MONTH(CURDATE())
             FOR UPDATE`,
            [userId]
        );
        if (allocationRows.length === 0) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(409).json({
                success: false,
                message: 'AI savings allocation is not available for this month'
            });
        }

        const allocation = allocationRows[0];
        const [contributionRows] = await connection.query(
            `SELECT goal_id, amount
             FROM ai_goal_contributions
             WHERE allocation_id = ? AND user_id = ?
             FOR UPDATE`,
            [allocation.id, userId]
        );
        const reconciliation = reconcileGoalContributions(
            normalized,
            contributionRows
        );
        if (!Number.isSafeInteger(reconciliation.total)) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(400).json({
                success: false,
                message: 'Allocation amount is too large'
            });
        }
        if (
            reconciliation.total > Number(allocation.savings_amount)
        ) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(400).json({
                success: false,
                message: 'Nominal melebihi savings allocation'
            });
        }

        const [goals] = await connection.query(
            `SELECT id, name, target_amount, current_amount
             FROM savings_goals
             WHERE user_id = ? AND id IN (?)
             ORDER BY id ASC
             FOR UPDATE`,
            [userId, goalIds]
        );
        if (goals.length !== goalIds.length) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(404).json({
                success: false,
                message: 'One or more savings goals were not found'
            });
        }

        const goalsById = new Map(
            goals.map((goal) => [Number(goal.id), goal])
        );
        for (const item of normalized) {
            const goal = goalsById.get(item.goalId);
            const currentContribution = reconciliation.updates.find(
                (update) => update.goalId === item.goalId
            ).previousAmount;
            const adjustedCurrentAmount =
                Number(goal.current_amount) + item.amount - currentContribution;
            if (
                adjustedCurrentAmount < 0 ||
                adjustedCurrentAmount > Number(goal.target_amount)
            ) {
                await connection.rollback();
                transactionStarted = false;
                return res.status(400).json({
                    success: false,
                    message: 'Allocation exceeds the remaining goal target'
                });
            }
        }

        for (const item of normalized) {
            const goal = goalsById.get(item.goalId);
            const update = reconciliation.updates.find(
                (entry) => entry.goalId === item.goalId
            );
            const currentAmount = Number(goal.current_amount) + update.delta;
            await connection.query(
                `UPDATE savings_goals
                 SET current_amount = ?, updated_at = NOW()
                 WHERE id = ? AND user_id = ?`,
                [currentAmount, item.goalId, userId]
            );
            await connection.query(
                `INSERT INTO ai_goal_contributions
                    (allocation_id, user_id, goal_id, amount)
                 VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE amount = VALUES(amount)`,
                [allocation.id, userId, item.goalId, item.amount]
            );
            // Monthly goal allocations are tracked by ai_goal_contributions.
            // They must not depend on the optional savings movement history
            // table being present in a deployed database.
            item.currentAmount = currentAmount;
        }

        await connection.commit();
        transactionStarted = false;
        for (const item of normalized) {
            const goal = goalsById.get(item.goalId);
            if (item.currentAmount >= Number(goal.target_amount)) {
                try {
                    await createUserNotification(userId, {
                        title: 'Target tabungan tercapai',
                        body: `Selamat! Target tabungan ${goal.name} sebesar Rp${Number(goal.target_amount).toLocaleString('id-ID')} telah tercapai.`,
                        category: 'Target Tabungan',
                        action: 'savings_goals'
                    });
                } catch (notificationError) {
                    // The allocation is already committed. A notification
                    // failure must not make the client retry a successful save.
                    console.error('Could not create goal completion notification:', notificationError);
                }
            }
        }
        return res.json({
            success: true,
            message: 'Savings allocation applied successfully',
            data: {
                remaining_savings_amount: Math.max(
                    Number(allocation.savings_amount) -
                        reconciliation.total,
                    0
                ),
                goals: normalized.map((item) => ({
                    id: item.goalId,
                    current_amount: item.currentAmount,
                    goal_contribution_amount: item.amount
                }))
            }
        });
    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }
        console.error(error);
        return res.status(500).json({
            success: false,
            message: 'Server Error'
        });
    } finally {
        if (connection) connection.release();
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
        const goalName = typeof name === 'string' ? name.trim() : '';
        const targetAmount = Number(target_amount);

        if (!goalName || !Number.isFinite(targetAmount) || targetAmount <= 0 || !deadline) {
            return res.status(400).json({
                success: false,
                message: 'Name, positive target amount, and deadline are required'
            });
        }

        const [goalRows] = await db.query(
            'SELECT current_amount FROM savings_goals WHERE id = ? AND user_id = ?',
            [goalId, userId]
        );
        if (goalRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found'
            });
        }
        if (targetAmount < Number(goalRows[0].current_amount)) {
            return res.status(400).json({
                success: false,
                message: 'Target amount cannot be lower than the saved amount'
            });
        }

        const [result] = await db.query(
            `UPDATE savings_goals
             SET name = ?,
                 target_amount = ?,
                 deadline = ?,
                 updated_at = NOW()
             WHERE id = ?
             AND user_id = ?`,
            [
                goalName,
                targetAmount,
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


// TRANSFER GOAL BALANCE
exports.transferGoalAmount = async (req, res) => {
    let connection;
    try {
        const userId = req.user.id;
        const sourceGoalId = Number(req.params.id);
        const targetGoalId = Number(req.body.target_goal_id);
        const amount = Number(req.body.amount);

        if (!Number.isInteger(sourceGoalId) || sourceGoalId <= 0 ||
            !Number.isInteger(targetGoalId) || targetGoalId <= 0 ||
            !Number.isSafeInteger(amount) || amount <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Source goal, target goal, and a positive amount are required'
            });
        }
        if (sourceGoalId === targetGoalId) {
            return res.status(400).json({
                success: false,
                message: 'Source and target goals must be different'
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [goals] = await connection.query(
            `SELECT id, name, target_amount, current_amount
             FROM savings_goals
             WHERE user_id = ? AND id IN (?, ?)
             FOR UPDATE`,
            [userId, sourceGoalId, targetGoalId]
        );
        if (goals.length !== 2) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: 'Source or target savings goal not found'
            });
        }

        const source = goals.find((goal) => Number(goal.id) === sourceGoalId);
        const target = goals.find((goal) => Number(goal.id) === targetGoalId);
        const sourceBalance = Number(source.current_amount);
        const targetRemaining = Number(target.target_amount) - Number(target.current_amount);

        if (amount > sourceBalance) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'Nominal melebihi saldo goal sumber'
            });
        }
        if (amount > targetRemaining) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'Nominal melebihi sisa target goal tujuan'
            });
        }

        const sourceCurrent = sourceBalance - amount;
        const targetCurrent = Number(target.current_amount) + amount;
        await connection.query(
            'UPDATE savings_goals SET current_amount = ?, updated_at = NOW() WHERE id = ? AND user_id = ?',
            [sourceCurrent, sourceGoalId, userId]
        );
        await connection.query(
            'UPDATE savings_goals SET current_amount = ?, updated_at = NOW() WHERE id = ? AND user_id = ?',
            [targetCurrent, targetGoalId, userId]
        );
        await recordMovement(connection, userId, sourceGoalId, targetGoalId, amount);

        const [allocationRows] = await connection.query(
            `SELECT id
             FROM ai_monthly_allocations
             WHERE user_id = ? AND allocation_year = YEAR(CURDATE()) AND allocation_month = MONTH(CURDATE())
             LIMIT 1`,
            [userId]
        );
        if (allocationRows.length > 0) {
            const allocationId = allocationRows[0].id;
            const [sourceContributions] = await connection.query(
                'SELECT amount FROM ai_goal_contributions WHERE allocation_id = ? AND user_id = ? AND goal_id = ?',
                [allocationId, userId, sourceGoalId]
            );
            const sourceContribution = sourceContributions.length
                ? Number(sourceContributions[0].amount)
                : 0;
            const [targetContributions] = await connection.query(
                'SELECT amount FROM ai_goal_contributions WHERE allocation_id = ? AND user_id = ? AND goal_id = ?',
                [allocationId, userId, targetGoalId]
            );
            const targetContribution = targetContributions.length
                ? Number(targetContributions[0].amount)
                : 0;
            await connection.query(
                `INSERT INTO ai_goal_contributions (allocation_id, user_id, goal_id, amount)
                 VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE amount = VALUES(amount)`,
                [allocationId, userId, sourceGoalId, Math.max(sourceContribution - amount, 0)]
            );
            await connection.query(
                `INSERT INTO ai_goal_contributions (allocation_id, user_id, goal_id, amount)
                 VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE amount = VALUES(amount)`,
                [allocationId, userId, targetGoalId, targetContribution + amount]
            );
        }

        await connection.commit();

        if (targetCurrent >= Number(target.target_amount)) {
            await createUserNotification(userId, {
                title: 'Target tabungan tercapai',
                body: `Selamat! Target tabungan ${target.name} sebesar Rp${Number(target.target_amount).toLocaleString('id-ID')} telah tercapai.`,
                category: 'Target Tabungan',
                action: 'savings_goals'
            });
        }

        res.json({
            success: true,
            message: 'Goal balance transferred successfully',
            data: {
                source_goal: { id: sourceGoalId, current_amount: sourceCurrent },
                target_goal: { id: targetGoalId, current_amount: targetCurrent }
            }
        });
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (_) {}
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

// DELETE GOAL
exports.deleteGoal = async (req, res) => {
    let connection;
    try {
        const userId = req.user.id;
        const goalId = req.params.id;

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [goals] = await connection.query(
            `SELECT id, current_amount
             FROM savings_goals
             WHERE id = ? AND user_id = ?
             FOR UPDATE`,
            [goalId, userId]
        );

        if (goals.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Savings goal not found"
            });
        }

        const balance = Number(goals[0].current_amount);
        if (balance > 0) {
            await recordMovement(connection, userId, Number(goalId), null, balance);
        }
        await connection.query(
            'DELETE FROM savings_goals WHERE id = ? AND user_id = ?',
            [goalId, userId]
        );
        await connection.commit();

        res.json({
            success: true,
            message: "Savings goal deleted successfully"
        });

    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (_) {}
        }
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Server error"
        });
    } finally {
        if (connection) connection.release();
    }
};
