const db = require("../config/database");


// CREATE BUDGET
exports.createBudget = async (req, res) => {
    try {
        const userId = req.user.id;

        const {
            category_id,
            amount,
            month,
            year
        } = req.body;

        if (!category_id || !amount || !month || !year) {
            return res.status(400).json({
                success: false,
                message:
                    "Category, amount, month, and year are required"
            });
        }

        // Cek apakah category expense
        const [category] = await db.query(
            `SELECT id
             FROM categories
             WHERE id = ?
             AND type = 'expense'`,
            [category_id]
        );

        if (category.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Budget category must be an expense category"
            });
        }

        const [result] = await db.query(
            `INSERT INTO budgets
            (
                user_id,
                category_id,
                amount,
                month,
                year,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
            [
                userId,
                category_id,
                amount,
                month,
                year
            ]
        );

        res.status(201).json({
            success: true,
            message: "Budget created successfully",
            data: {
                id: result.insertId
            }
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
};


// GET BUDGETS
exports.getBudgets = async (req, res) => {
    try {
        const userId = req.user.id;

        const month =
            req.query.month ||
            new Date().getMonth() + 1;

        const year =
            req.query.year ||
            new Date().getFullYear();

        const [budgets] = await db.query(
            `SELECT
                b.id,
                b.amount,
                b.month,
                b.year,
                c.id AS category_id,
                c.name AS category_name
             FROM budgets b
             JOIN categories c
                ON b.category_id = c.id
             WHERE b.user_id = ?
             AND b.month = ?
             AND b.year = ?
             ORDER BY c.name ASC`,
            [
                userId,
                month,
                year
            ]
        );

        res.json({
            success: true,
            data: budgets
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
};


// UPDATE BUDGET
exports.updateBudget = async (req, res) => {
    try {
        const userId = req.user.id;
        const budgetId = req.params.id;

        const {
            category_id,
            amount,
            month,
            year
        } = req.body;

        const [result] = await db.query(
            `UPDATE budgets
             SET category_id = ?,
                 amount = ?,
                 month = ?,
                 year = ?,
                 updated_at = NOW()
             WHERE id = ?
             AND user_id = ?`,
            [
                category_id,
                amount,
                month,
                year,
                budgetId,
                userId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Budget not found"
            });
        }

        res.json({
            success: true,
            message: "Budget updated successfully"
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
};


// DELETE BUDGET
exports.deleteBudget = async (req, res) => {
    try {
        const userId = req.user.id;
        const budgetId = req.params.id;

        const [result] = await db.query(
            `DELETE FROM budgets
             WHERE id = ?
             AND user_id = ?`,
            [budgetId, userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Budget not found"
            });
        }

        res.json({
            success: true,
            message: "Budget deleted successfully"
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
};