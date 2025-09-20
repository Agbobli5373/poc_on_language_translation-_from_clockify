import { Request, Response, NextFunction } from 'express';
import { i18nService } from '../services/i18nService';

// Extend Request interface to include language property
declare global {
    namespace Express {
        interface Request {
            language?: string;
            t?: (key: string, options?: any) => string;
        }
    }
}

/**
 * Middleware to detect and set the language for the request
 */
export const languageMiddleware = (req: Request, res: Response, next: NextFunction) => {
    // Priority order for language detection:
    // 1. Query parameter (?lang=es)
    // 2. Header (Accept-Language)
    // 3. Default to English

    let language = 'en'; // Default language

    // Check query parameter first
    if (req.query.lang && typeof req.query.lang === 'string') {
        const queryLang = req.query.lang;
        if (i18nService.isLanguageSupported(queryLang)) {
            language = queryLang;
        }
    }
    // Check Accept-Language header if no query parameter
    else if (req.headers['accept-language']) {
        const acceptLanguage = req.headers['accept-language'];

        // Parse Accept-Language header (e.g., "en-US,en;q=0.9,es;q=0.8")
        const languages = acceptLanguage
            .split(',')
            .map(lang => {
                const [code, q] = lang.trim().split(';');
                return {
                    code: code.substring(0, 2).toLowerCase(), // Get first two characters
                    quality: q ? parseFloat(q.split('=')[1]) || 1 : 1
                };
            })
            .sort((a, b) => b.quality - a.quality); // Sort by quality (preference)

        // Find first supported language
        for (const lang of languages) {
            if (i18nService.isLanguageSupported(lang.code)) {
                language = lang.code;
                break;
            }
        }
    }

    // Set language on request object
    req.language = language;

    // Add translation function to request object
    req.t = (key: string, options?: any) => {
        return i18nService.translate(key, language, options);
    };

    // Set language header in response for frontend to know current language
    res.setHeader('Content-Language', language);

    next();
};

/**
 * Middleware specifically for API routes that require language validation
 */
export const requireValidLanguage = (req: Request, res: Response, next: NextFunction) => {
    const { language } = req.params;

    if (language && !i18nService.isLanguageSupported(language)) {
        return res.status(400).json({
            error: 'Unsupported language',
            providedLanguage: language,
            supportedLanguages: i18nService.getSupportedLanguages(),
            success: false
        });
    }

    next();
};
