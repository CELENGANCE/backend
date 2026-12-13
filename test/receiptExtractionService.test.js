const test = require('node:test');
const assert = require('node:assert/strict');

const { parseReceiptExtraction } = require('../src/services/receiptExtractionService');

const categories = ['Bills', 'Food', 'Health', 'Shopping'];

test('parses valid receipt data and resolves category case-insensitively', () => {
    assert.deepEqual(
        parseReceiptExtraction(
            '{"name":"Kopi Pagi","amount":27500,"category":"food"}',
            categories
        ),
        { name: 'Kopi Pagi', amount: 27500, category: 'Food' }
    );
});

test('keeps an unknown category unset while preserving valid receipt details', () => {
    assert.deepEqual(
        parseReceiptExtraction(
            '{"name":"Pasar","amount":85000,"category":"Groceries"}',
            categories
        ),
        { name: 'Pasar', amount: 85000, category: null }
    );
});

test('rejects malformed or unsafe receipt data', () => {
    assert.throws(
        () => parseReceiptExtraction('not json', categories),
        /invalid receipt response/
    );
    assert.throws(
        () => parseReceiptExtraction('{"name":"Lunch","amount":0}', categories),
        /valid receipt name and amount/
    );
    assert.throws(
        () => parseReceiptExtraction('{"name":"Lunch","amount":1.5}', categories),
        /valid receipt name and amount/
    );
    assert.throws(
        () => parseReceiptExtraction('{"name":"Lunch","amount":true}', categories),
        /valid receipt name and amount/
    );
});
