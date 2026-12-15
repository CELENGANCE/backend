const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../src/config/database');
const { listNotifications } = require('../src/controllers/notificationController');

test('lists admin announcements and only notifications targeted to the user', async () => {
    const userId = 42;
    const originalQuery = db.query;
    let responsePayload;
    let listQuery;

    db.query = async (query, params) => {
        if (query.includes('information_schema.COLUMNS')) {
            return [[
                { COLUMN_NAME: 'category' },
                { COLUMN_NAME: 'action' },
                { COLUMN_NAME: 'user_id' }
            ]];
        }

        if (query.includes('SELECT id, title, body, source, target')) {
            listQuery = { query, params };
            return [[
                { id: 1, source: 'announcement', target: 'all_users' },
                { id: 2, source: 'system', target: `user:${userId}` }
            ]];
        }

        return [[]];
    };

    try {
        await listNotifications(
            { user: { id: userId } },
            { json: (payload) => { responsePayload = payload; } }
        );
    } finally {
        db.query = originalQuery;
    }

    assert.ok(listQuery);
    assert.match(
        listQuery.query.replace(/\s+/g, ' '),
        /WHERE \(target = 'all_users' AND source = 'announcement'\) OR target = \?/
    );
    assert.deepEqual(listQuery.params, [`user:${userId}`]);
    assert.equal(responsePayload.success, true);
    assert.deepEqual(responsePayload.data.map(({ id }) => id), [1, 2]);
});
