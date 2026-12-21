const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const { after, before, test } = require('node:test');
const { getKnowledge, getSources } = require('../backend/services/chat-knowledge');
const { generateReply } = require('../backend/services/gemini-provider');

const originalApiKey = process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY;

const app = express();
app.use(express.json({ limit: '16kb' }));
app.use('/api/chat', require('../backend/routes/chat'));

let server;
let baseUrl;

before(async () => {
    server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) await new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    });
    if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalApiKey;
});

test('knowledge includes verified Rinqsy information and excludes admin routes', () => {
    const prompt = getKnowledge();
    assert.match(prompt, /Cash on Delivery/);
    assert.match(prompt, /support_rinqsy@gmail\.com/);
    assert.match(prompt, /Golden Bloom Studs/);
    assert.ok(getSources().some(source => source.path === '/policies/return-policy.html'));
    assert.ok(getSources().every(source => !source.path.startsWith('/admin/')));
});

test('chat status reports configuration without requiring MongoDB', async () => {
    const response = await fetch(`${baseUrl}/api/chat/status`);
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.success, true);
    assert.equal(result.knowledgeAvailable, true);
    assert.equal(result.providerConfigured, false);
    assert.equal(result.configured, false);
});

test('chat API requires age confirmation before processing a message', async () => {
    const response = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'What is delivery?', adultConfirmed: false })
    });
    const result = await response.json();
    assert.equal(response.status, 403);
    assert.equal(result.code, 'AGE_CONFIRMATION_REQUIRED');
});

test('chat API explains missing Gemini configuration instead of fabricating a reply', async () => {
    const response = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'What is delivery?', adultConfirmed: true })
    });
    const result = await response.json();
    assert.equal(response.status, 503);
    assert.equal(result.code, 'AI_NOT_CONFIGURED');
    assert.equal(result.success, false);
});

test('Gemini provider explicitly rejects a missing API key', async () => {
    await assert.rejects(
        generateReply({ systemInstruction: 'test', input: 'test' }),
        error => error.code === 'AI_NOT_CONFIGURED'
    );
});
