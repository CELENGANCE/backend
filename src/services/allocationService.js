const DEFAULT_PERCENTAGES = { needs: 50, savings: 30, invest: 20 };

function parseAiResponse(response) {
    if (response && typeof response === 'object') return response;
    if (typeof response !== 'string') return {};

    const json = response
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '');

    try {
        return JSON.parse(json);
    } catch (_) {
        const start = json.indexOf('{');
        const end = json.lastIndexOf('}');
        if (start < 0 || end <= start) return {};

        try {
            return JSON.parse(json.slice(start, end + 1));
        } catch (_) {
            return {};
        }
    }
}

function normalizePercentages(response) {
    const parsed = parseAiResponse(response);
    const suggestion = parsed.allocation_suggestion || parsed;
    const values = ['needs', 'savings', 'invest'].map((key) => {
        const value = Number(suggestion[`${key}_percent`]);
        return Number.isFinite(value) && value > 0 ? value : 0;
    });
    const total = values.reduce((sum, value) => sum + value, 0);

    if (total <= 0) return DEFAULT_PERCENTAGES;

    const exact = values.map((value) => (value / total) * 100);
    const percentages = exact.map(Math.floor);
    let remainder = 100 - percentages.reduce((sum, value) => sum + value, 0);
    const order = exact
        .map((value, index) => ({ index, fraction: value - percentages[index] }))
        .sort((left, right) => right.fraction - left.fraction);

    for (let index = 0; index < remainder; index += 1) {
        percentages[order[index].index] += 1;
    }

    return {
        needs: percentages[0], 
        savings: percentages[1],
        invest: percentages[2]
    };
}

function calculateAllocation(income, response) {
    const monthlyIncome = Math.max(0, Math.floor(Number(income) || 0));
    const percentages = normalizePercentages(response);
    const needs = Math.round((monthlyIncome * percentages.needs) / 100);
    const savings = Math.round((monthlyIncome * percentages.savings) / 100);

    return {
        needs: { percentage: percentages.needs, amount: needs },
        savings: { percentage: percentages.savings, amount: savings },
        invest: {
            percentage: percentages.invest,
            amount: monthlyIncome - needs - savings
        }
    };
}

function exceedsSavingsAllocation(amount, currentContributions, savingsAmount) {
    const contribution = Number(amount);
    const currentTotal = Number(currentContributions);
    const savings = Number(savingsAmount);

    return Number.isFinite(contribution) &&
        Number.isFinite(currentTotal) &&
        Number.isFinite(savings) &&
        contribution + currentTotal > savings;
}

function reconcileGoalContributions(allocations, currentContributions) {
    const currentByGoal = new Map(
        currentContributions.map((contribution) => [
            Number(contribution.goal_id),
            Number(contribution.amount)
        ])
    );
    const currentTotal = currentContributions.reduce(
        (total, contribution) => total + Number(contribution.amount),
        0
    );
    const total = allocations.reduce(
        (sum, allocation) =>
            sum +
            allocation.amount -
            (currentByGoal.get(allocation.goalId) || 0),
        currentTotal
    );

    return {
        total,
        updates: allocations.map((allocation) => ({
            ...allocation,
            previousAmount: currentByGoal.get(allocation.goalId) || 0,
            delta:
                allocation.amount -
                (currentByGoal.get(allocation.goalId) || 0)
        }))
    };
}

function distributeSavings(savingsAmount, goals) {
    const available = Math.max(0, Math.floor(Number(savingsAmount) || 0));
    const eligible = goals
        .map((goal) => ({
            id: Number(goal.id),
            name: goal.name,
            deadline: goal.deadline,
            remaining: Math.max(
                0,
                Math.floor(Number(goal.target_amount) - Number(goal.current_amount))
            )
        }))
        .filter((goal) => goal.id > 0 && goal.remaining > 0)
        .sort((left, right) => {
            const leftDate = left.deadline ? new Date(left.deadline).getTime() : Infinity;
            const rightDate = right.deadline ? new Date(right.deadline).getTime() : Infinity;
            return leftDate - rightDate || left.id - right.id;
        });

    const totalRemaining = eligible.reduce((sum, goal) => sum + goal.remaining, 0);
    const distributable = Math.min(available, totalRemaining);
    if (distributable === 0) return [];

    const contributions = eligible.map((goal) => ({
        goalId: goal.id,
        name: goal.name,
        amount: Math.floor((distributable * goal.remaining) / totalRemaining)
    }));
    let remainder = distributable - contributions.reduce((sum, item) => sum + item.amount, 0);

    for (const contribution of contributions) {
        if (remainder === 0) break;
        if (contribution.amount < eligible.find((goal) => goal.id === contribution.goalId).remaining) {
            contribution.amount += 1;
            remainder -= 1;
        }
    }

    return contributions.filter((contribution) => contribution.amount > 0);
}

module.exports = {
    calculateAllocation,
    distributeSavings,
    exceedsSavingsAllocation,
    reconcileGoalContributions,
    normalizePercentages,
    parseAiResponse
};