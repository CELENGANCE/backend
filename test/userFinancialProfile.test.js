const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../src/config/database');
const controller = require('../src/controllers/userControllers');

function createResponse() {
    return {
        statusCode: 200,
        body: null,
        status(statusCode) {
            this.statusCode = statusCode;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

test('returns the authenticated user financial profile', async () => {
    const originalQuery = db.query;
    const profile = {
        income: '12500000.00',
        daily_expense: '250000.00',
        biggest_expense: 'Food & Dining',
        consumption_habit: 'Regular dining out'
    };
    db.query = async (query, values) => {
        assert.match(query, /FROM financial_profiles WHERE user_id = \?/);
        assert.deepEqual(values, [7]);
        return [[profile], []];
    };

    try {
        const response = createResponse();
        await controller.getFinancialProfile({ user: { id: 7 } }, response);

        assert.equal(response.statusCode, 200);
        assert.deepEqual(response.body, { success: true, data: profile });
    } finally {
        db.query = originalQuery;
    }
});

test('saves updated financial behavior fields', async () => {
    const originalQuery = db.query;
    const calls = [];
    db.query = async (query, values) => {
        calls.push({ query, values });
        return [[], []];
    };

    try {
        const response = createResponse();
        await controller.saveOnboarding({
            user: { id: 7 },
            body: {
                income: 15000000,
                daily_expense: 300000,
                biggest_expense: '  Housing  ',
                consumption_habit: '  Tracks expenses  '
            }
        }, response);

        assert.equal(response.statusCode, 200);
        assert.equal(calls.length, 2);
        assert.deepEqual(calls[0].values, [
            7, 15000000, 300000, 'Housing', 'Tracks expenses'
        ]);
    } finally {
        db.query = originalQuery;
    }
});

test('rejects negative financial profile amounts without writing to the database', async () => {
    const originalQuery = db.query;
    let queryCalled = false;
    db.query = async () => {
        queryCalled = true;
        return [[], []];
    };

    try {
        const response = createResponse();
        await controller.saveOnboarding({
            user: { id: 7 },
            body: {
                income: -1,
                daily_expense: 300000,
                biggest_expense: 'Housing',
                consumption_habit: 'Tracks expenses'
            }
        }, response);

        assert.equal(response.statusCode, 400);
        assert.equal(queryCalled, false);
    } finally {
        db.query = originalQuery;
    }
});
