const test = require('node:test');
const assert = require('node:assert/strict');

const requireAdmin = require('../src/middlewares/requireAdmin');

test('rejects authenticated non-admin users', () => {
    let responseStatus;
    let responseBody;
    let nextCalled = false;
    const response = {
        status(status) {
            responseStatus = status;
            return this;
        },
        json(body) {
            responseBody = body;
            return this;
        }
    };

    requireAdmin({ user: { id: 10, role: 'user' } }, response, () => {
        nextCalled = true;
    });

    assert.equal(responseStatus, 403);
    assert.equal(responseBody.message, 'Administrator access is required');
    assert.equal(nextCalled, false);
});

test('allows an admin through the role authorization gate', () => {
    let nextCalled = false;
    requireAdmin({ user: { id: 1, role: 'admin' } }, {}, () => {
        nextCalled = true;
    });

    assert.equal(nextCalled, true);
});
