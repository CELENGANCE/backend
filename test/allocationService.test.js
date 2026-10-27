const test = require('node:test');
const assert = require('node:assert/strict');

const {
    calculateAllocation,
    distributeSavings,
    exceedsSavingsAllocation,
    reconcileGoalContributions,
    normalizePercentages
} = require('../src/services/allocationService');

test('normalizes AI percentages to exactly 100', () => {
    assert.deepEqual(
        normalizePercentages({
            allocation_suggestion: {
                needs_percent: 60,
                savings_percent: 30,
                invest_percent: 20
            }
        }),
        { needs: 55, savings: 27, invest: 18 }
    );
});

test('uses a default split when the AI response has no allocation', () => {
    assert.deepEqual(normalizePercentages('{}'), {
        needs: 50,
        savings: 30,
        invest: 20
    });
});

test('allocates all monthly income without rounding loss', () => {
    const allocation = calculateAllocation(10001, {
        allocation_suggestion: {
            needs_percent: 50,
            savings_percent: 30,
            invest_percent: 20
        }
    });

    assert.deepEqual(allocation, {
        needs: { percentage: 50, amount: 5001 },
        savings: { percentage: 30, amount: 3000 },
        invest: { percentage: 20, amount: 2000 }
    });
});

test('rejects contributions that exceed remaining savings allocation', () => {
    assert.equal(exceedsSavingsAllocation(101, 900, 1000), true);
    assert.equal(exceedsSavingsAllocation(100, 900, 1000), false);
    assert.equal(exceedsSavingsAllocation(100, 800, 1000), false);
});

test('reconciles increased and reduced goal contributions', () => {
    const result = reconcileGoalContributions(
        [
            { goalId: 1, amount: 250 },
            { goalId: 2, amount: 250 }
        ],
        [
            { goal_id: 1, amount: 500 },
            { goal_id: 2, amount: 0 }
        ]
    );

    assert.equal(result.total, 500);
    assert.deepEqual(result.updates, [
        { goalId: 1, amount: 250, previousAmount: 500, delta: -250 },
        { goalId: 2, amount: 250, previousAmount: 0, delta: 250 }
    ]);
});

test('distributes savings by remaining goal balance and caps at targets', () => {
    const contributions = distributeSavings(500, [
        { id: 1, name: 'Trip', target_amount: 1000, current_amount: 500, deadline: '2027-01-01' },
        { id: 2, name: 'Home', target_amount: 1000, current_amount: 0, deadline: '2028-01-01' },
        { id: 3, name: 'Complete', target_amount: 100, current_amount: 100, deadline: '2026-01-01' }
    ]);

    assert.deepEqual(contributions, [
        { goalId: 1, name: 'Trip', amount: 167 },
        { goalId: 2, name: 'Home', amount: 333 }
    ]);
});