const test = require('node:test');
const assert = require('node:assert/strict');

const {
    parseAiFinancialHealthScore
} = require('../src/services/aiService');

test('parses a valid AI financial health score', () => {
    assert.equal(parseAiFinancialHealthScore('{"score":82}'), 82);
    assert.equal(parseAiFinancialHealthScore('```json\n{"score":0}\n```'), 0);
});

test('rejects malformed or out-of-range AI financial health scores', () => {
    for (const response of ['not json', '{"score":101}', '{"score":5.5}', '[]']) {
        assert.throws(
            () => parseAiFinancialHealthScore(response),
            { code: 'AI_INVALID_HEALTH_RESPONSE' }
        );
    }
});
