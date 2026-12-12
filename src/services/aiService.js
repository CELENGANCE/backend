// services/aiService.js
const OpenAI = require("openai");

const client = new OpenAI({
    apiKey: process.env.AI_API_KEY
});

const AI_MODEL = "gpt-5-mini";
const MAX_TOTAL_TOKENS = 8192;
const MAX_OUTPUT_TOKENS = {
    analysis: { max: 800, min: 256 },
    chat: { max: 600, min: 128 },
    receipt: { max: 300, min: 128 }
};

async function createResponseWithinTokenBudget(input, outputLimit) {
    const tokenCount = await client.responses.inputTokens.count({
        model: AI_MODEL,
        input
    });
    const availableOutputTokens = MAX_TOTAL_TOKENS - tokenCount.input_tokens;

    if (availableOutputTokens < outputLimit.min) {
        const error = new Error(
            `AI request exceeds the ${MAX_TOTAL_TOKENS}-token total limit`
        );
        error.code = 'AI_TOKEN_BUDGET_EXCEEDED';
        throw error;
    }

    return client.responses.create({
        model: AI_MODEL,
        input,
        max_output_tokens: Math.min(outputLimit.max, availableOutputTokens)
    });
}

async function analyzeWithAI(financialData) {

    const prompt = `
You are a personal finance assistant inside a finance management application.

Analyze the following financial data.

IMPORTANT RULES:
- Use only the financial data provided.
- Do not invent income, expenses, savings, or goals.
- Do not change calculated numbers.
- Explain the financial situation in simple language.
- Provide practical budgeting suggestions.
- Clearly distinguish calculations from recommendations.
- Do not guarantee investment returns.
- Do not tell the user to buy a specific financial asset.

FINANCIAL DATA:

${JSON.stringify(financialData, null, 2)}

Return your response as JSON with this structure:

{
    "summary": "short explanation",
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

    return response.output_text;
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

    return response.output_text;
}

async function extractTransactionFromReceipt(imageBase64, mimeType = 'image/jpeg') {
    if (!process.env.AI_API_KEY) {
        throw new Error('AI API key is not configured');
    }

    if (!imageBase64) {
        throw new Error('Receipt image is required');
    }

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
- suggested_type must be either "expense" or "income".
- choose the closest category: Food, Transportation, Entertainment, Shopping, Bills, Salary, or Other.
- if a value cannot be found, use an empty string, 0, and confidence 0.
- dates must use YYYY-MM-DD.
- receipts are usually expenses.
`;

    const input = [
        {
            role: "user",
            content: [
                { type: "input_text", text: prompt },
                {
                    type: "input_image",
                    image_url: `data:${mimeType};base64,${imageBase64}`
                }
            ]
        }
    ];
    const response = await createResponseWithinTokenBudget(
        input,
        MAX_OUTPUT_TOKENS.receipt
    );

    return response.output_text;
}

module.exports = {
    analyzeWithAI,
    chatWithAI,
    extractTransactionFromReceipt
};