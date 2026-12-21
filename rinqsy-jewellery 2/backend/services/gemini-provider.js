const { GoogleGenAI } = require('@google/genai');

function configuredNumber(name, fallback, minimum, maximum) {
    const parsed = Number.parseInt(process.env[name] || String(fallback), 10);
    return Number.isInteger(parsed) && parsed >= minimum && parsed <= maximum
        ? parsed
        : fallback;
}

async function generateReply({ systemInstruction, input }) {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
        const error = new Error('Gemini is not configured.');
        error.code = 'AI_NOT_CONFIGURED';
        throw error;
    }

    const timeoutMs = configuredNumber('GEMINI_TIMEOUT_MS', 20000, 1000, 60000);
    const maxOutputTokens = configuredNumber('CHAT_MAX_OUTPUT_TOKENS', 512, 64, 2048);
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
    const client = new GoogleGenAI({
        apiKey,
        httpOptions: { timeout: timeoutMs }
    });

    let interaction;
    try {
        interaction = await client.interactions.create({
            model,
            system_instruction: systemInstruction,
            input,
            generation_config: {
                temperature: 0.2,
                max_output_tokens: maxOutputTokens,
                thinking_level: 'minimal'
            }
        }, {
            timeout_ms: timeoutMs,
            retries: { strategy: 'none' }
        });
    } catch (cause) {
        const error = new Error('Gemini request failed.');
        error.code = /timeout|abort/i.test(cause?.name || '')
            ? 'AI_TIMEOUT'
            : 'AI_PROVIDER_ERROR';
        error.status = cause?.status || cause?.statusCode;
        throw error;
    }

    if (interaction.status !== 'completed') {
        const error = new Error('Gemini did not complete the response.');
        error.code = 'AI_INCOMPLETE';
        throw error;
    }

    const reply = typeof interaction.output_text === 'string'
        ? interaction.output_text.trim()
        : '';
    if (!reply) {
        const error = new Error('Gemini returned an empty response.');
        error.code = 'AI_EMPTY_RESPONSE';
        throw error;
    }
    return reply;
}

module.exports = { generateReply };
