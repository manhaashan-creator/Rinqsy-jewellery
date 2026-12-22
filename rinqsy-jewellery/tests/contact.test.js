const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const { after, before, test } = require('node:test');

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use('/api/contact', require('../backend/routes/contact'));

let server;
let baseUrl;

before(async () => {
    server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    await new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    });
});

test('contact API validates required fields', async () => {
    const response = await fetch(`${baseUrl}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '', email: '', message: '' })
    });
    const result = await response.json();

    assert.equal(response.status, 400);
    assert.match(result.message, /name, email address and message/i);
});

test('contact API rejects an invalid email', async () => {
    const response = await fetch(`${baseUrl}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            name: 'Test Customer',
            email: 'invalid',
            message: 'Please provide store information.'
        })
    });
    const result = await response.json();

    assert.equal(response.status, 400);
    assert.match(result.message, /valid email address/i);
});
