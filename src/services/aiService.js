const OpenAI = require('openai');

// DeepSeek currently routes this official API model alias to
// DeepSeek-V4.1-Flash-1017.
const AI_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-flash';
const AI_BASE_URL = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com';
const MAX_OUTPUT_TOKENS = {
    analysis: 800,
    chat: 600,
    receipt: 300
};

function getClient() {
    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) {
        const error = new Error(
            'AI is not configured. Set DEEPSEEK_API_KEY on the backend.'
        );
        error.code = 'AI_NOT_CONFIGURED';
        throw error;
    }

    return new OpenAI({ apiKey, baseURL: AI_BASE_URL });
}

async function createAIResponse(messages, maxTokens, json = false) {
    const client = getClient();
    const completion = await client.chat.completions.create({
        model: AI_MODEL,
        messages,
        max_tokens: maxTokens,
        stream: false,
        thinking: { type: 'disabled' },
        ...(json ? { response_format: { type: 'json_object' } } : {})
    });

    const content = completion.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
        const error = new Error('DeepSeek returned an empty response');
        error.code = 'AI_EMPTY_RESPONSE';
        throw error;
    }
    return content.trim();
}

async function analyzeWithAI(financialData) {
    const prompt = `
Analyze the financial data below for a personal finance application.

Rules:
- Use only the supplied data. Do not invent amounts or facts.
- Explain the user's situation in simple Indonesian.
- If the history or profile is incomplete, say so instead of guessing.
- Give practical budgeting suggestions. Do not recommend specific investments or guarantee returns.
- Distinguish calculations from recommendations and do not change calculated numbers.
- Return JSON only, with this shape:
{
  "summary": "short explanation",
  "habit_analysis": "how the reported habit relates to recorded spending, or that there is not enough data",
  "goal_analysis": "analysis of the savings goals",
  "recommendations": ["recommendation 1", "recommendation 2", "recommendation 3"],
  "allocation_suggestion": {
    "needs_percent": 50,
    "savings_percent": 30,
    "invest_percent": 20
  }
}
The three allocation percentages must be non-negative integers that add up to 100.
Do not include currency amounts in the response.

FINANCIAL DATA:
${JSON.stringify(financialData, null, 2)}
`;

    return createAIResponse(
        [{ role: 'user', content: prompt }],
        MAX_OUTPUT_TOKENS.analysis,
        true
    );
}

async function chatWithAI(userData, message) {
    const prompt = `
User financial context:
${JSON.stringify(userData, null, 2)}

User question:
${message}

Give concise, practical financial guidance in Indonesian. Use the provided context when relevant. Do not recommend specific investments or guarantee profits.
`;

    return createAIResponse(
        [{ role: 'system', content: 'You are Celengance, a careful personal finance assistant.' },
            { role: 'user', content: prompt }],
        MAX_OUTPUT_TOKENS.chat
    );
}

async function extractTransactionFromReceipt(imageBase64, mimeType = 'image/jpeg') {
    if (!imageBase64) {
        throw new Error('Receipt image is required');
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[\w.+-]+;base64,/i, '');
    const prompt = `Read this receipt and return JSON only, using exactly this shape:
{
  "name": "merchant or short transaction name",
  "amount": 0,
  "category": "Food",
  "suggested_type": "expense",
  "date": "YYYY-MM-DD",
  "confidence": 0.0
}

Rules:
- amount is the final total paid as a positive integer in rupiah, without currency symbols or separators. Do not use a line-item or subtotal. If the final total is unclear, use 0.
- suggested_type must be "income" or "expense"; receipts are usually expenses.
- category must be the closest of Food, Transportation, Entertainment, Shopping, Bills, Salary, or Other.
- use an empty name, amount 0, and confidence 0 for information that cannot be read reliably.`;

    return createAIResponse(
        [{
            role: 'user',
            content: [
                { type: 'text', text: prompt },
                {
                    type: 'image_url',
                    image_url: {
                        url: `data:${mimeType};base64,${cleanBase64}`,
                        detail: 'high'
                    }
                }
            ]
        }],
        MAX_OUTPUT_TOKENS.receipt,
        true
    );
}

module.exports = {
    analyzeWithAI,
    chatWithAI,
    extractTransactionFromReceipt,
};
