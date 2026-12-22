const fs = require('node:fs/promises');
const path = require('node:path');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '..');
const frontendRoot = path.join(projectRoot, 'frontend');
const outputPath = path.join(__dirname, 'chat-knowledge.txt');
const manualPath = path.join(__dirname, 'chat-knowledge.manual.txt');
const manifestPath = path.join(__dirname, 'chat-manifest.json');

function decodeHtmlEntities(value) {
    return value
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&#(x[0-9a-f]+|\d+);/gi, (match, code) => {
            const point = code[0].toLowerCase() === 'x'
                ? Number.parseInt(code.slice(1), 16)
                : Number.parseInt(code, 10);
            return Number.isInteger(point) && point > 0 && point <= 0x10ffff
                ? String.fromCodePoint(point)
                : match;
        });
}

function textFromHtml(value) {
    return decodeHtmlEntities(value.replace(/<[^>]*>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
}

function getAttribute(attributes, name) {
    const match = attributes.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
    return match ? decodeHtmlEntities(match[1] ?? match[2] ?? match[3] ?? '') : '';
}

function extractPage(html, relativePath) {
    const title = textFromHtml((html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || relativePath);
    const descriptionTag = (html.match(/<meta\b[^>]*name\s*=\s*["']description["'][^>]*>/i) || [])[0] || '';
    const description = getAttribute(descriptionTag, 'content');
    let content = html
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<(script|style|nav|header|footer)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    const main = (content.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || [])[1] || content;
    const sections = [];
    const blockPattern = /<(h[1-6]|p|li|td|th|summary|dt|dd)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    let match;
    while ((match = blockPattern.exec(main))) {
        const text = textFromHtml(match[2]);
        if (text && !sections.includes(text)) sections.push(text);
    }

    const links = [];
    const linkPattern = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    while ((match = linkPattern.exec(main))) {
        const label = textFromHtml(match[2]);
        const href = getAttribute(match[1], 'href');
        if (!label || !href || /^(https?:|mailto:|tel:|#|javascript:)/i.test(href)) continue;
        const hrefPath = href.split(/[?#]/)[0];
        const target = path.posix.normalize(hrefPath.startsWith('/')
            ? hrefPath.slice(1)
            : path.posix.join(path.posix.dirname(relativePath), hrefPath));
        if (target.startsWith('../') || target === '..') continue;
        const route = `/${target}${href.includes('?') ? `?${href.split('?')[1].split('#')[0]}` : ''}`;
        links.push({ label, path: route });
    }

    const altTexts = [];
    const imagePattern = /<img\b([^>]*)>/gi;
    while ((match = imagePattern.exec(main))) {
        const alt = getAttribute(match[1], 'alt');
        if (alt && !altTexts.includes(alt)) altTexts.push(alt);
    }

    return {
        title,
        path: `/${relativePath}`,
        description,
        sections,
        links,
        altTexts
    };
}

async function findHtmlPages(directory, prefix = '') {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    const results = [];
    for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        if (entry.isDirectory()) {
            if (entry.name === 'admin') continue;
            results.push(...await findHtmlPages(
                path.join(directory, entry.name),
                path.posix.join(prefix, entry.name)
            ));
        } else if (entry.isFile() && entry.name.endsWith('.html') && entry.name !== 'chatbot.html') {
            results.push({
                absolutePath: path.join(directory, entry.name),
                relativePath: path.posix.join(prefix, entry.name)
            });
        }
    }
    return results.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

async function readProducts() {
    const sourcePath = path.join(frontendRoot, 'js', 'products.js');
    const source = await fs.readFile(sourcePath, 'utf8');
    const sandbox = { window: {} };
    new vm.Script(source, { filename: sourcePath }).runInNewContext(sandbox, { timeout: 1000 });
    if (!Array.isArray(sandbox.window.RINQSY_PRODUCTS)) {
        throw new Error('The public product catalogue could not be extracted.');
    }
    return sandbox.window.RINQSY_PRODUCTS;
}

function formatPrice(value) {
    return `Rs. ${Number(value).toLocaleString('en-PK')}`;
}

async function generateKnowledge() {
    const pageFiles = await findHtmlPages(frontendRoot);
    const pages = [];
    const failures = [];

    for (const file of pageFiles) {
        try {
            const html = await fs.readFile(file.absolutePath, 'utf8');
            pages.push(extractPage(html, file.relativePath));
        } catch (error) {
            failures.push(`${file.relativePath}: ${error.message}`);
        }
    }
    if (failures.length) {
        throw new Error(`Failed to extract public pages:\n${failures.join('\n')}`);
    }

    const products = await readProducts();
    const manual = (await fs.readFile(manualPath, 'utf8')).trim();
    const generatedAt = new Date().toISOString();
    const lines = [
        'WEBSITE NAME: Rinqsy Jewellery',
        'WEBSITE PURPOSE: Online retail of jewellery and watches, with delivery across courier-serviceable locations in Pakistan.',
        `LAST UPDATED: ${generatedAt}`,
        '',
        'WEBSITE PAGE DIRECTORY:'
    ];

    for (const page of pages) {
        lines.push(`- ${page.title}: ${page.path}`);
        if (page.description) lines.push(`  Description: ${page.description}`);
    }

    lines.push('', 'EXTRACTED PUBLIC PAGE CONTENT:');
    for (const page of pages) {
        lines.push('', `## ${page.title} — ${page.path}`);
        if (page.description) lines.push(page.description);
        for (const section of page.sections) lines.push(`- ${section}`);
        if (page.altTexts.length) lines.push(`Image descriptions: ${page.altTexts.join('; ')}`);
        if (page.links.length) {
            lines.push(`Page links: ${page.links.map(link => `${link.label} (${link.path})`).join('; ')}`);
        }
    }

    lines.push('', 'PRODUCTS AND PRICES (extracted from the public product catalogue):');
    for (const product of products) {
        const price = formatPrice(product.price);
        const oldPrice = product.oldPrice ? `; previous displayed price ${formatPrice(product.oldPrice)}` : '';
        lines.push(
            `- ${product.name} (${product.category}): ${price}${oldPrice}. ${product.description} Page: /product-details.html?id=${encodeURIComponent(product.id)}`
        );
    }

    lines.push('', 'OWNER-MAINTAINED VERIFIED INFORMATION:', manual, '');
    const knowledge = lines.join('\n');
    const maxCharacters = Number.parseInt(process.env.CHAT_MAX_KNOWLEDGE_CHARS || '50000', 10);
    if (knowledge.length > maxCharacters) {
        throw new Error(`Generated knowledge is ${knowledge.length} characters, exceeding CHAT_MAX_KNOWLEDGE_CHARS (${maxCharacters}).`);
    }

    await fs.writeFile(outputPath, knowledge, 'utf8');
    await fs.writeFile(manifestPath, JSON.stringify({
        generatedAt,
        pages: pages.map(({ title, path: route }) => ({ title, path: route }))
    }, null, 2) + '\n', 'utf8');

    console.log(`Generated chatbot knowledge from ${pages.length} public pages and ${products.length} products.`);
    console.log(`Knowledge file: ${path.relative(projectRoot, outputPath)}`);
    console.log(`Last successful update: ${generatedAt}`);
}

generateKnowledge().catch(error => {
    console.error(`Chatbot knowledge generation failed: ${error.message}`);
    process.exitCode = 1;
});
