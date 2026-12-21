const fs = require('node:fs');
const path = require('node:path');

const backendDirectory = path.resolve(__dirname, '..');
const knowledgePath = path.join(backendDirectory, 'chat-knowledge.txt');
const promptPath = path.join(backendDirectory, 'chat-system-prompt.txt');
const manifestPath = path.join(backendDirectory, 'chat-manifest.json');

function getKnowledge() {
    const knowledge = fs.readFileSync(knowledgePath, 'utf8').trim();
    const template = fs.readFileSync(promptPath, 'utf8');
    const maxCharacters = Number.parseInt(process.env.CHAT_MAX_KNOWLEDGE_CHARS || '50000', 10);
    if (!knowledge) {
        const error = new Error('Chatbot knowledge is empty.');
        error.code = 'KNOWLEDGE_EMPTY';
        throw error;
    }
    if (knowledge.length > maxCharacters) {
        const error = new Error('Chatbot knowledge exceeds its configured context limit.');
        error.code = 'KNOWLEDGE_TOO_LARGE';
        throw error;
    }
    if (!template.includes('{{WEBSITE_KNOWLEDGE}}')) {
        const error = new Error('The chatbot system prompt is missing its knowledge placeholder.');
        error.code = 'PROMPT_INVALID';
        throw error;
    }
    return template.replace('{{WEBSITE_KNOWLEDGE}}', knowledge);
}

function getSources() {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (!Array.isArray(manifest.pages)) {
        const error = new Error('The chatbot source manifest is invalid.');
        error.code = 'MANIFEST_INVALID';
        throw error;
    }
    return manifest.pages.filter(page =>
        typeof page.title === 'string' &&
        typeof page.path === 'string' &&
        page.path.startsWith('/') &&
        !page.path.startsWith('/admin/')
    );
}

function getKnowledgeStatus() {
    try {
        getKnowledge();
        return { available: true, sources: getSources() };
    } catch (error) {
        console.error('Chatbot knowledge is unavailable:', error.code || error.name || 'UNKNOWN_ERROR');
        return { available: false, sources: [] };
    }
}

module.exports = { getKnowledge, getSources, getKnowledgeStatus };
