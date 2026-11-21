function parseReceiptExtraction(outputText, categories) {
    let result;
    try {
        result = JSON.parse(outputText);
    } catch (error) {
        throw new Error('AI returned an invalid receipt response');
    }

    if (!result || typeof result !== 'object' || Array.isArray(result)) {
        throw new Error('AI returned an invalid receipt response');
    }

    const name = typeof result.name === 'string' ? result.name.trim() : '';
    const amount = result.amount;
    if (
        !name ||
        name.length > 255 ||
        typeof amount !== 'number' ||
        !Number.isSafeInteger(amount) ||
        amount <= 0 ||
        amount > 999999999999999
    ) {
        throw new Error('AI could not identify a valid receipt name and amount');
    }

    const category = typeof result.category === 'string'
        ? categories.find(
            (item) => item.toLowerCase() === result.category.trim().toLowerCase()
        ) || null
        : null;

    return { name, amount, category };
}

module.exports = { parseReceiptExtraction };
