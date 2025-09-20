import { Router, Request, Response } from 'express';
import { i18nService } from '../services/i18nService';

const router = Router();

/**
 * Get all translations for a specific language
 * GET /api/translations/:language
 */
router.get('/:language', async (req: Request, res: Response) => {
    try {
        const { language } = req.params;

        // Validate language
        if (!i18nService.isLanguageSupported(language)) {
            return res.status(400).json({
                error: 'Unsupported language',
                supportedLanguages: i18nService.getSupportedLanguages()
            });
        }

        // Get all translations for the language
        const translations = i18nService.getTranslations(language);

        res.json({
            language,
            translations,
            success: true
        });
    } catch (error) {
        console.error('Error getting translations:', error);
        res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
});

/**
 * Get translation for a specific key
 * GET /api/translations/:language/:key
 */
router.get('/:language/:key', async (req: Request, res: Response) => {
    try {
        const { language, key } = req.params;

        // Validate language
        if (!i18nService.isLanguageSupported(language)) {
            return res.status(400).json({
                error: 'Unsupported language',
                supportedLanguages: i18nService.getSupportedLanguages()
            });
        }

        // Get translation for the specific key
        const translation = i18nService.translate(key, language);

        res.json({
            language,
            key,
            translation,
            success: true
        });
    } catch (error) {
        console.error('Error getting translation:', error);
        res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
});

/**
 * Get nested translations (e.g., features.*)
 * GET /api/translations/:language/nested/:prefix
 */
router.get('/:language/nested/:prefix', async (req: Request, res: Response) => {
    try {
        const { language, prefix } = req.params;

        // Validate language
        if (!i18nService.isLanguageSupported(language)) {
            return res.status(400).json({
                error: 'Unsupported language',
                supportedLanguages: i18nService.getSupportedLanguages()
            });
        }

        // Get nested translations
        const translations = i18nService.getNestedTranslations(prefix, language);

        res.json({
            language,
            prefix,
            translations,
            success: true
        });
    } catch (error) {
        console.error('Error getting nested translations:', error);
        res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
});

/**
 * Translate multiple keys at once
 * POST /api/translations/:language/batch
 * Body: { keys: string[] }
 */
router.post('/:language/batch', async (req: Request, res: Response) => {
    try {
        const { language } = req.params;
        const { keys } = req.body;

        // Validate language
        if (!i18nService.isLanguageSupported(language)) {
            return res.status(400).json({
                error: 'Unsupported language',
                supportedLanguages: i18nService.getSupportedLanguages()
            });
        }

        // Validate keys array
        if (!Array.isArray(keys)) {
            return res.status(400).json({
                error: 'Keys must be an array',
                success: false
            });
        }

        // Get batch translations
        const translations = i18nService.translateBatch(keys, language);

        res.json({
            language,
            translations,
            success: true
        });
    } catch (error) {
        console.error('Error getting batch translations:', error);
        res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
});

/**
 * Get supported languages
 * GET /api/translations/meta/languages
 */
router.get('/meta/languages', async (req: Request, res: Response) => {
    try {
        const supportedLanguages = i18nService.getSupportedLanguages();
        const namespaces = i18nService.getNamespaces();

        res.json({
            supportedLanguages,
            namespaces,
            success: true
        });
    } catch (error) {
        console.error('Error getting language metadata:', error);
        res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
});

export default router;
