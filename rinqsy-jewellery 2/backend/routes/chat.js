const crypto = require('node:crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const { generateReply } = require('../services/gemini-provider');
const { getKnowledge, getKnowledgeStatus, getSources } = require('../services/chat-knowledge');

const router = express.Router();
const sessions = new Map();
const sessionTtlMs = positiveInteger(process.env.CHAT_SESSION_TTL_MS, 30 * 60 * 1000);
const maxInputLength = positiveInteger(process.env.CHAT_MAX_INPUT_LENGTH, 1000);
const maxHistoryMessages = positiveInteger(process.env.CHAT_MAX_HISTORY_MESSAGES, 12);
const globalDailyLimit = positiveInteger(process.env.CHAT_GLOBAL_DAILY_REQUEST_LIMIT, 1000);
const maxSessions = 3000;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const chatLimiter = rateLimit({
    windowMs: positiveInteger(process.env.CHAT_RATE_LIMIT_WINDOW_MS, 60 * 1000),
    limit: positiveInteger(process.env.CHAT_RATE_LIMIT_MAX_REQUESTS, 8),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        success: false,
        error: 'You have sent several messages recently. Please wait a moment and try again.',
        code: 'CHAT_RATE_LIMITED'
    }
});

let dailyUsageDate = new Date().toISOString().slice(0, 10);
let dailyRequestCount = 0;

function positiveInteger(value, fallback) {
    const parsed = Number.parseInt(value || String(fallback), 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function purgeExpiredSessions(now = Date.now()) {
    for (const [id, session] of sessions) {
        if (session.expiresAt <= now) sessions.delete(id);
    }
    if (sessions.size >= maxSessions) {
        const oldest = [...sessions.entries()]
            .sort((left, right) => left[1].updatedAt - right[1].updatedAt)
            .slice(0, sessions.size - maxSessions + 1);
        for (const [id] of oldest) sessions.delete(id);
    }
}

function makeSession(now = Date.now()) {
    purgeExpiredSessions(now);
    const id = crypto.randomUUID();
    const session = { messages: [], updatedAt: now, expiresAt: now + sessionTtlMs, busy: false };
    sessions.set(id, session);
    return { id, session };
}

function updateSession(session, messages, now = Date.now()) {
    session.messages = messages.slice(-maxHistoryMessages);
    session.updatedAt = now;
    session.expiresAt = now + sessionTtlMs;
}

function responseError(res, status, code, error) {
    return res.status(status).json({ success: false, error, code });
}

function getProviderError(error) {
    if (error.code === 'AI_NOT_CONFIGURED') {
        return {
            status: 503,
            code: error.code,
            message: 'The AI chat service has not been configured yet. Please contact the store for help.'
        };
    }
    if (error.code === 'KNOWLEDGE_EMPTY' || error.code === 'KNOWLEDGE_TOO_LARGE' ||
        error.code === 'PROMPT_INVALID' || error.code === 'MANIFEST_INVALID' ||
        error.code === 'ENOENT' || error.code === 'EACCES') {
        return {
            status: 503,
            code: 'CHAT_KNOWLEDGE_UNAVAILABLE',
            message: 'The store information for chat is temporarily unavailable. Please contact support.'
        };
    }
    if (error.code === 'AI_TIMEOUT') {
        return {
            status: 504,
            code: error.code,
            message: 'The AI assistant took too long to respond. Please try again.'
        };
    }
    if (error.status === 429) {
        return {
            status: 429,
            code: 'AI_PROVIDER_LIMIT',
            message: 'The AI assistant is temporarily at capacity. Please try again shortly.'
        };
    }
    if (error.status === 401 || error.status === 403 || error.status === 404) {
        return {
            status: 502,
            code: 'AI_PROVIDER_CONFIGURATION',
            message: 'The AI assistant is temporarily unavailable. Please contact support.'
        };
    }
    return {
        status: 502,
        code: 'AI_PROVIDER_UNAVAILABLE',
        message: 'The AI assistant could not respond just now. Please try again.'
    };
}

router.use((req, res, next) => {
    purgeExpiredSessions();
    next();
});

router.get('/status', (req, res) => {
    const knowledge = getKnowledgeStatus();
    const providerConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    res.json({
        success: true,
        configured: providerConfigured && knowledge.available,
        providerConfigured,
        knowledgeAvailable: knowledge.available,
        sources: knowledge.sources
    });
});

router.post('/clear', (req, res) => {
    const conversationId = req.body?.conversationId;
    if (typeof conversationId === 'string' && uuidPattern.test(conversationId)) {
        sessions.delete(conversationId);
    }
    res.json({ success: true });
});

router.post('/', chatLimiter, async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return responseError(res, 400, 'INVALID_REQUEST', 'Please send a valid chat message.');
    }
    if (body.adultConfirmed !== true) {
        return responseError(res, 403, 'AGE_CONFIRMATION_REQUIRED', 'Confirm that you are 18 or older to use this AI chat.');
    }
    if (typeof body.message !== 'string') {
        return responseError(res, 400, 'INVALID_MESSAGE', 'Please enter a message.');
    }
    const message = body.message.trim();
    if (!message) return responseError(res, 400, 'EMPTY_MESSAGE', 'Please enter a message.');
    if (message.length > maxInputLength) {
        return responseError(res, 400, 'MESSAGE_TOO_LONG', `Please keep your message under ${maxInputLength} characters.`);
    }

    if (!process.env.GEMINI_API_KEY?.trim()) {
        return responseError(res, 503, 'AI_NOT_CONFIGURED', 'The AI chat service has not been configured yet. Please contact the store for help.');
    }

    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10);
    if (today !== dailyUsageDate) {
        dailyUsageDate = today;
        dailyRequestCount = 0;
    }
    if (dailyRequestCount >= globalDailyLimit) {
        return responseError(res, 429, 'CHAT_DAILY_LIMIT', "The AI chat has reached today's usage limit. Please contact support for help.");
    }

    let conversationId = body.conversationId || null;
    let session;
    if (conversationId !== null) {
        if (typeof conversationId !== 'string' || !uuidPattern.test(conversationId)) {
            return responseError(res, 400, 'INVALID_CONVERSATION', 'This chat session is invalid. Start a new conversation.');
        }
        session = sessions.get(conversationId);
        if (!session || session.expiresAt <= now) {
            sessions.delete(conversationId);
            return responseError(res, 410, 'CONVERSATION_EXPIRED', 'This conversation has expired. Start a new chat and retry your message.');
        }
    } else {
        const created = makeSession(now);
        conversationId = created.id;
        session = created.session;
    }
    if (session.busy) {
        return responseError(res, 409, 'CHAT_REQUEST_IN_PROGRESS', 'A reply is already being prepared for this conversation.');
    }

    session.busy = true;
    try {
        const systemInstruction = getKnowledge();
        const sources = getSources();
        const history = session.messages
            .map(turn => `${turn.role === 'user' ? 'Customer' : 'Rinqsy Assistant'}: ${turn.text}`)
            .join('\n');
        const input = history
            ? `Conversation history for context only:\n${history}\n\nNew message from the customer:\n${message}`
            : message;

        dailyRequestCount += 1;
        const reply = await generateReply({ systemInstruction, input });
        updateSession(session, [
            ...session.messages,
            { role: 'user', text: message },
            { role: 'model', text: reply }
        ]);
        return res.json({
            success: true,
            reply,
            sources,
            conversationId
        });
    } catch (error) {
        const publicError = getProviderError(error);
        console.error(`Chat response failed: ${error.code || error.name || 'UNKNOWN_ERROR'}`);
        return responseError(res, publicError.status, publicError.code, publicError.message);
    } finally {
        session.busy = false;
    }
});

module.exports = router;
