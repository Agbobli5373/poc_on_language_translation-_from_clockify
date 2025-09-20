import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';

// Import services and middleware
import { i18nService } from './services/i18nService';
import { databaseService } from './services/databaseService';
import { languageMiddleware, requireValidLanguage } from './middleware/languageMiddleware';
import translationRoutes from './routes/translationRoutes';
import translationManagementRoutes from './routes/translationManagementRoutes';

// Load environment variables
dotenv.config();

// Create Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

// CORS configuration - Allow requests from Angular frontend
app.use(cors({
    origin: process.env.FRONTEND_URL || ['http://localhost:4200', 'http://localhost:3000'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language', 'X-Requested-With', 'Cache-Control', 'Pragma', 'If-None-Match'],
    exposedHeaders: ['Content-Language', 'Cache-Control', 'ETag', 'Last-Modified']
}));

// Rate limiting - more lenient for development
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: process.env.NODE_ENV === 'production' ? 1000 : 10000, // Much higher limit for development
    message: {
        error: 'Too many requests from this IP, please try again later.',
        retryAfter: '15 minutes',
        success: false
    },
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
});
app.use('/api/', limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware
app.use(morgan('combined'));

// Language detection middleware for all requests
app.use(languageMiddleware);

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: process.env.npm_package_version || '1.0.0',
        environment: process.env.NODE_ENV || 'development',
        language: req.language
    });
});

// API Info endpoint
app.get('/api', (req, res) => {
    res.json({
        name: 'Translation API',
        description: 'POC demonstrating Clockify-like language translation from backend to frontend',
        version: '1.0.0',
        currentLanguage: req.language,
        supportedLanguages: i18nService.getSupportedLanguages(),
        endpoints: {
            translations: {
                'GET /api/translations/:language': 'Get all translations for a language',
                'GET /api/translations/:language/:key': 'Get translation for a specific key',
                'GET /api/translations/:language/nested/:prefix': 'Get nested translations',
                'POST /api/translations/:language/batch': 'Translate multiple keys at once',
                'GET /api/translations/meta/languages': 'Get supported languages metadata'
            },
            management: {
                'POST /api/translations/manage': 'Create or update a translation',
                'PUT /api/translations/manage/batch': 'Update multiple translations at once',
                'DELETE /api/translations/manage/:language/:key': 'Delete a translation',
                'GET /api/translations/manage/all': 'Get all translations with metadata',
                'GET /api/translations/manage/export/:language': 'Export translations as JSON',
                'POST /api/translations/manage/import/:language': 'Import translations from JSON',
                'POST /api/translations/manage/refresh-cache': 'Refresh translation cache'
            },
            health: 'GET /health',
            info: 'GET /api'
        },
        examples: {
            getAllTranslations: `/api/translations/en`,
            getSpecificKey: `/api/translations/en/welcome`,
            getNestedTranslations: `/api/translations/en/nested/features`,
            batchTranslate: `POST /api/translations/en/batch with body: {"keys": ["welcome", "buttons.save"]}`,
            getMetadata: `/api/translations/meta/languages`
        }
    });
});

// Translation Management API routes (CRUD operations) - Must come first to avoid middleware conflicts
app.use('/api/translations/manage', translationManagementRoutes);

// Translation API routes (with language validation middleware)
app.use('/api/translations', requireValidLanguage, translationRoutes);

// Demo endpoint that shows translation in action
app.get('/api/demo', (req, res) => {
    const language = req.language || 'en';

    res.json({
        message: req.t!('welcome'),
        description: req.t!('description'),
        features: req.t!('features', { returnObjects: true }),
        currentLanguage: language,
        detectedFrom: req.query.lang ? 'query parameter' :
            req.headers['accept-language'] ? 'accept-language header' : 'default',
        timestamp: new Date().toISOString()
    });
});

// Error handling middleware
app.use((error: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error('Unhandled error:', error);

    res.status(error.status || 500).json({
        error: process.env.NODE_ENV === 'production'
            ? 'Internal server error'
            : error.message,
        success: false,
        timestamp: new Date().toISOString()
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        error: 'Endpoint not found',
        availableEndpoints: [
            '/health',
            '/api',
            '/api/translations/:language',
            '/api/translations/manage/*',
            '/api/demo'
        ],
        success: false
    });
});

// Initialize services and start server
async function startServer() {
    try {
        console.log('Initializing i18n service...');
        await i18nService.initialize();

        app.listen(PORT, () => {
            console.log(`🚀 Translation API Server running on port ${PORT}`);
            console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
            console.log(`🗣️  Supported languages: ${i18nService.getSupportedLanguages().join(', ')}`);
            console.log(`📖 API Documentation: http://localhost:${PORT}/api`);
            console.log(`❤️  Health Check: http://localhost:${PORT}/health`);
            console.log(`🎯 Demo Endpoint: http://localhost:${PORT}/api/demo`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received. Shutting down gracefully...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('SIGINT received. Shutting down gracefully...');
    process.exit(0);
});

// Start the server
startServer();
