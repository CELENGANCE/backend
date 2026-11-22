const db = require('../config/database');

const toNumber = (value) => {
    const number = Number(value ?? 0);
    return Number.isFinite(number) ? number : 0;
};

const monthsUntilDeadline = (deadline) => {
    if (!deadline) return 0;

    const dueDate = new Date(deadline);
    if (Number.isNaN(dueDate.getTime())) return 0;

    const remainingMilliseconds = dueDate.getTime() - Date.now();
    if (remainingMilliseconds <= 0) return 0;

    const millisecondsPerMonth = 1000 * 60 * 60 * 24 * 30.4375;
    return Math.ceil(remainingMilliseconds / millisecondsPerMonth);
};

const calculateGoal = (goal) => {
    const targetAmount = toNumber(goal.target_amount);
    const currentAmount = toNumber(goal.current_amount);
    const months = toNumber(goal.months ?? monthsUntilDeadline(goal.deadline));

    const remainingAmount = Math.max(targetAmount - currentAmount, 0);
    const requiredMonthlySaving = months > 0
        ? remainingAmount / months
        : remainingAmount;
    const progress = targetAmount > 0
        ? (currentAmount / targetAmount) * 100
        : 0;

    return {
        name: goal.name,
        target_amount: targetAmount,
        current_amount: currentAmount,
        remaining_amount: remainingAmount,
        months,
        required_monthly_saving: Math.ceil(requiredMonthlySaving),
        progress_percentage: Math.min(Number(progress.toFixed(2)), 100)
    };
};

const analyzeFinancialSituation = (data) => {
    const income = toNumber(data.income);
    const expenses = toNumber(data.expenses ?? data.expense);
    const currentSavings = toNumber(data.current_savings);
    const currentInvestments = toNumber(data.current_investments);

    const availableMoney = income - expenses;
    const goals = (data.goals || []).map(calculateGoal);
    const totalGoalSaving = goals.reduce(
        (total, goal) => total + goal.required_monthly_saving,
        0
    );
    const remainingAfterGoals = availableMoney - totalGoalSaving;

    let financialStatus = 'healthy';
    if (availableMoney <= 0) {
        financialStatus = 'critical';
    } else if (remainingAfterGoals < 0) {
        financialStatus = 'needs_adjustment';
    } else if (expenses > income * 0.7) {
        financialStatus = 'watch';
    }

    return {
        summary: {
            income,
            expenses,
            available_money: availableMoney,
            current_savings: currentSavings,
            current_investments: currentInvestments
        },
        goals,
        allocation: {
            available_for_goals: availableMoney,
            total_goal_saving: totalGoalSaving,
            remaining_after_goals: remainingAfterGoals
        },
        financial_status: financialStatus
    };
};
const calculateFinancialHealthScore = (analysis) => {
    let score = 100;

    switch (analysis.financial_status) {
        case 'critical':
            score = 30;
            break;

        case 'needs_adjustment':
            score = 60;
            break;

        case 'watch':
            score = 75;
            break;

        case 'healthy':
            score = 90;
            break;

        default:
            score = 50;
    }

    let category = '';

    if (score >= 90) {
        category = 'Excellent';
    } else if (score >= 70) {
        category = 'Good';
    } else if (score >= 50) {
        category = 'Fair';
    } else {
        category = 'At Risk';
    }

    return {
        score,
        category
    };
};

const getSummary = async (userId) => {
    const [rows] = await db.query(
        'SELECT type, COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? GROUP BY type',
        [userId]
    );

    const income = Number(rows.find((row) => row.type === 'income')?.total || 0);
    const expense = Number(rows.find((row) => row.type === 'expense')?.total || 0);
    return { income, expense, balance: income - expense };
};

module.exports = {
    getSummary,
    calculateGoal,
    analyzeFinancialSituation,
    calculateFinancialHealthScore
};