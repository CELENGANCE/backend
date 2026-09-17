const db = require('../config/database');

// get financial advice 
exports.getFinancialAdvice = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming you have user ID in the request object
        const [summary] = await db.query('SELECT type, COALESCE(SUM(amount), 0) as total FROM transactions WHERE user_id = ? GROUP BY type', [userId]);
        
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

        const balance = income - expense;

        // expense by category
        const [categories] = await db.query('SELECT c.name AS category, SUM(t.amount) AS total FROM transactions t JOIN categories c ON t.category_id = c.id WHERE t.user_id = ? AND t.type = "expense" GROUP BY c.id, c.name ORDER BY total DESC', [userId]);

        // Budget
        const currentDate = new Date();

        const month = currentDate.getMonth() + 1; // getMonth() returns 0-11
        const year = currentDate.getFullYear();

        const [budget] = await db.query('SELECT b.amount AS budget_amount, c.name AS category FROM budgets b JOIN categories c ON b.category_id = c.id WHERE b.user_id = ? AND b.month = ? AND b.year = ?', [userId, month, year]);

        //Savings Goals
        const [goals] = await db.query('SELECT id, name, target_amount, current_amount, deadline FROM savings_goals WHERE user_id = ? ORDER BY deadline ASC', [userId]);

        //generate advice
        const advice = [];

        if (income === 0) {
            advice.push({
                type: 'warning',
                title: 'No Income Recorded',
                message: 'You have no income recorded. Consider adding your income to get better financial insights.'
            });
        }

        // Expense > income
        if (expense > income && income > 0) {

            advice.push({
                type: "warning",
                title: "Your expenses exceed your income",
                message:
                    "Your current expenses are higher than your recorded income. Consider reducing non-essential spending."
            });
        }


        // Expense > 80%
        else if (
            income > 0 &&
            expense > income * 0.8
        ) {

            advice.push({
                type: "warning",
                title: "You're spending most of your income",
                message:
                    "More than 80% of your income has been spent. Try to leave some room for savings."
            });
        }


        // Healthy spending
        if (
            income > 0 &&
            expense < income * 0.5
        ) {

            advice.push({
                type: "positive",
                title: "Your spending is under control",
                message:
                    "You are currently spending less than half of your income. This is a good opportunity to increase your savings."
            });
        }


        // =========================
        // 6. CATEGORY ANALYSIS
        // =========================

        if (categories.length > 0 && income > 0) {

            const highest = categories[0];

            if (Number(highest.total) > income * 0.3) {

                advice.push({
                    type: "category",
                    title: `High spending on ${highest.category}`,
                    message:
                        `Your ${highest.category} spending is Rp${Number(highest.total).toLocaleString("id-ID")}. Consider setting a stricter budget for this category.`
                });
            }
        }


        // =========================
        // 7. BUDGET ANALYSIS
        // =========================

        const budgetAnalysis = budget.map(budget => {

            const categoryData =
                categories.find(
                    item =>
                        item.category === budget.category
                );

            const spent =
                categoryData
                    ? Number(categoryData.total)
                    : 0;

            const budgetAmount =
                Number(budget.budget_amount);

            return {
                category: budget.category,
                budget: budgetAmount,
                spent,
                remaining:
                    budgetAmount - spent,
                exceeded:
                    spent > budgetAmount
            };
        });


        budgetAnalysis.forEach(item => {

            if (item.exceeded) {

                advice.push({
                    type: "budget",
                    title: `${item.category} budget exceeded`,
                    message:
                        `You have exceeded your ${item.category} budget by Rp${Math.abs(item.remaining).toLocaleString("id-ID")}.`
                });
            }
        });


        // =========================
        // 8. SAVINGS RECOMMENDATION
        // =========================

        let recommendedSaving = 0;

        if (income > 0) {

            recommendedSaving =
                Math.round(income * 0.2);
        }


        // =========================
        // RESPONSE
        // =========================

        res.json({
            success: true,

            data: {

                financial_summary: {
                    income,
                    expense,
                    balance
                },

                spending_by_category:
                    categories,

                budgets:
                    budgetAnalysis,

                savings_goals:
                    goals,

                recommended_monthly_saving:
                    recommendedSaving,

                advice
            }
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Failed to generate financial advice"
        });
    }
};
