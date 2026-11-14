const { parseAiResponse } = require('./allocationService');

function extractAiAllocationQuality(response) {
    const parsed = parseAiResponse(response);
    const suggestion = parsed && typeof parsed === 'object'
        ? (parsed.allocation_suggestion || parsed)
        : {};
    const values = ['needs', 'savings', 'invest'].map((key) => {
        const value = suggestion[`${key}_percent`];
        return typeof value === 'number' && Number.isFinite(value)
            ? value
            : null;
    });
    const storedValues = values.map((value) =>
        value !== null && Math.abs(value) <= 999999.99 ? value : null
    );

    return {
        rawNeedsPercent: storedValues[0],
        rawSavingsPercent: storedValues[1],
        rawInvestPercent: storedValues[2],
        rawPercentagesValid: values.every(
            (value) => value !== null &&
                Number.isInteger(value) &&
                value >= 0 &&
                value <= 100
        ) && values.reduce((total, value) => total + value, 0) === 100
    };
}

module.exports = { extractAiAllocationQuality };
