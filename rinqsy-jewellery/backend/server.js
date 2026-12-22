const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
if (!process.env.GEMINI_API_KEY?.trim()) {
    const privateEnvPath = path.resolve(__dirname, '../../Private/.env');
    if (fs.existsSync(privateEnvPath)) {
        const privateEnv = dotenv.parse(fs.readFileSync(privateEnvPath));
        const geminiApiKey = privateEnv.GEMINI_API_KEY?.trim();
        if (geminiApiKey) process.env.GEMINI_API_KEY = geminiApiKey;
    }
}
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const connectDB = require('./config/db');

const app = express();
app.set('trust proxy', 1);

if (!process.env.JWT_SECRET) {
    if (process.env.VERCEL) {
        throw new Error('JWT_SECRET must be configured in the Vercel project environment.');
    }
    process.env.JWT_SECRET = 'local-preview-only-change-this-secret';
    console.warn('JWT_SECRET is missing. Using a temporary preview secret.');
}

app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false
}));
const allowedCorsOrigins = new Set(
    (process.env.CORS_ORIGINS || '')
        .split(',')
        .map(origin => origin.trim())
        .filter(Boolean)
);
app.use(cors({
    origin(origin, callback) {
        callback(null, Boolean(origin && allowedCorsOrigins.has(origin)));
    }
}));
const chatJsonParser = express.json({ limit: '16kb' });
app.use('/api/chat', (req, res, next) => {
    chatJsonParser(req, res, error => {
        if (!error) return next();
        if (error.type === 'entity.too.large') {
            return res.status(413).json({
                success: false,
                error: 'The chat request is too large.',
                code: 'REQUEST_TOO_LARGE'
            });
        }
        if (error.type === 'entity.parse.failed') {
            return res.status(400).json({
                success: false,
                error: 'The chat request is not valid JSON.',
                code: 'INVALID_JSON'
            });
        }
        return next(error);
    });
});
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));
app.use('/api/', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 180,
    standardHeaders: 'draft-7',
    legacyHeaders: false
}));

app.get('/api/health', (req, res) => res.json({
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'unavailable'
}));

app.use('/api/chat', require('./routes/chat'));
app.use('/api/contact', require('./routes/contact'));

app.use('/api', (req, res, next) => {
    if (req.path === '/health') return next();
    if (mongoose.connection.readyState === 1) return next();
    return res.status(503).json({
        message: 'Database service is unavailable. Start MongoDB and configure MONGODB_URI.'
    });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/newsletter', require('./routes/newsletter'));

app.use(express.static(path.join(__dirname, '../frontend')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, '../frontend/index.html')));

const PORT = process.env.PORT || 5000;
if (process.env.VERCEL) {
    let databaseConnection;
    const waitForDatabase = () => {
        if (!databaseConnection || mongoose.connection.readyState === 0) {
            databaseConnection = connectDB().catch(error => {
                databaseConnection = null;
                throw error;
            });
        }
        return databaseConnection;
    };

    module.exports = async (req, res) => {
        try {
            await waitForDatabase();
        } catch (error) {
            console.error('MongoDB connection failed:', error);
            return res.status(503).json({
                message: 'Database service is unavailable. Start MongoDB and configure MONGODB_URI.'
            });
        }
        return app(req, res);
    };
} else {
    connectDB().catch(error => {
        console.warn('MongoDB unavailable:', error);
        console.warn('Storefront preview will continue; database features will be unavailable.');
    }).finally(() => {
        app.listen(PORT, () => {
            console.log(`Rinqsy Jewellery running at http://localhost:${PORT}`);
        });
    });
}
