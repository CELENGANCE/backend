// services/aiService.js
const { GoogleGenAI } = require("@google/genai");

const AI_MODEL = "gemini-2.5-flash";
const MAX_TOTAL_TOKENS = 8192;
const MAX_OUTPUT_TOKENS = {
    analysis: { max: 800, min: 256 },
    chat: { max: 600, min: 128 },
    receipt: { max: 300, min: 128 }
};

function getClient() {
    const apiKey = process.env.AI_API_KEY;
    if (!apiKey) {
        const error = new Error('AI is not configured. Set AI_API_KEY in backend/.env');
        error.code = 'AI_NOT_CONFIGURED';
        throw error;
    }
    return new GoogleGenAI({ apiKey });
}

async function createResponseWithinTokenBudget(contents, outputLimit) {
    const client = getClient();
    const tokenCount = await client.models.countTokens({
        model: AI_MODEL,
        contents
    });
    const availableOutputTokens = MAX_TOTAL_TOKENS - tokenCount.totalTokens;

    if (availableOutputTokens < outputLimit.min) {
        const error = new Error(
            `AI request exceeds the ${MAX_TOTAL_TOKENS}-token total limit`
        );
        error.code = 'AI_TOKEN_BUDGET_EXCEEDED';
        throw error;
    }

    return client.models.generateContent({
        model: AI_MODEL,
        contents,
        config: {
            maxOutputTokens: Math.min(outputLimit.max, availableOutputTokens)
        }
    });
}

async function analyzeWithAI(financialData) {
    const prompt = `
You are a personal finance assistant inside a finance management application.

Analyze the following financial data.

IMPORTANT RULES:
- Use only the financial data provided.
- Do not invent income, expenses, savings, or goals.
- Assess financial health using income, expenses, spending categories, and the user's reported consumption habit.
- Compare the reported daily expense with the month's recorded expenses when useful; explain that they represent different data sources.
- If the user's habit is missing or there is not enough transaction history, say so instead of guessing.
- Do not change calculated numbers.
- Explain the financial situation in simple Indonesian.
- Provide practical budgeting suggestions.
- Clearly distinguish calculations from recommendations.
- Do not guarantee investment returns.
- Do not tell the user to buy a specific financial asset.

FINANCIAL DATA:

${JSON.stringify(financialData, null, 2)}

Return your response as JSON with this structure:

{
    "summary": "short explanation",
    "habit_analysis": "how the reported spending habit relates to observed expenses, or that there is not enough data",
    "goal_analysis": "analysis of the financial goals",
    "recommendations": [
        "recommendation 1",
        "recommendation 2",
        "recommendation 3"
    ],
    "allocation_suggestion": {
        "needs_percent": 50,
        "savings_percent": 30,
        "invest_percent": 20
    }
}

The three allocation percentages must be non-negative integers that add up to 100.
Base the split on monthly income, monthly spending, and the user's goals.
Savings will be applied to active goals by the application.
Do not include currency amounts.
`;

    const response = await createResponseWithinTokenBudget(
        prompt,
        MAX_OUTPUT_TOKENS.analysis
    );

    return response.text;
}

async function chatWithAI(userData, message) {
    const prompt = `
You are Celengance AI Assistant.

You help users manage their finances responsibly.

USER PROFILE:
${JSON.stringify(userData, null, 2)}

USER QUESTION:
${message}

RULES:
- Give practical financial advice.
- Use a friendly tone.
- Keep responses concise.
- Base answers on the user's profile when possible.
- Do not recommend specific investments.
- Do not guarantee profits.
`;

    const response = await createResponseWithinTokenBudget(
        prompt,
        MAX_OUTPUT_TOKENS.chat
    );

    return response.text;
}

async function extractTransactionFromReceipt(imageBase64, mimeType = 'image/jpeg') {
    if (!imageBase64) {
        throw new Error('Receipt image is required');
    }

    // Bersihkan prefix "data:image/jpeg;base64," jika terkirim dari frontend
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");

    const prompt = `
You are extracting a transaction from a receipt image.

Return only valid JSON with this exact structure:
{
  "name": "merchant or short transaction name",
  "amount": 0,
  "category": "Food",
  "suggested_type": "expense",
  "date": "YYYY-MM-DD",
  "confidence": 0.0
}

Rules:
- amount must be a positive integer number with no currency symbols.
- Use the final total paid (for example, Grand Total or Total Bayar), not a subtotal, item price, tax, or discount.
- If the final total cannot be identified reliably, return amount 0 instead of guessing.
- suggested_type must be either "expense" or "income".
- choose the closest category: Food, Transportation, Entertainment, Shopping, Bills, Salary, or Other.
- if a value cannot be found, use an empty string, 0, and confidence 0.
- dates must use YYYY-MM-DD.
- receipts are usually expenses.
`;

    const input = [
        {
            role: "user",
            parts: [
                { text: prompt },
                {
                    inlineData: {
                        mimeType,
                        data: cleanBase64
                    }
                }
            ]
        }
    ];
    const response = await createResponseWithinTokenBudget(
        input,
        MAX_OUTPUT_TOKENS.receipt
    );

    return response.text;
}

module.exports = {
    analyzeWithAI,
    chatWithAI,
    extractTransactionFromReceipt,
};
