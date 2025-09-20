import { Router, Request, Response } from 'express';
import { i18nService } from '../services/i18nService';
import { databaseService } from '../services/databaseService';

const router = Router();

/**
 * Create or update a translation
 * POST /api/translations/manage
 * Body: { language: string, key: string, value: string, namespace?: string }
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const { language, key, value, namespace = 'translation' } = req.body;

        // Validate required fields
        if (!language || !key || value === undefined) {
            return res.status(400).json({
                error: 'Missing required fields: language, key, and value are required',
                success: false
            });
        }

        // Validate language support (allow adding new languages)
        const supportedLanguages = await i18nService.getSupportedLanguagesFromDb();
        const isNewLanguage = !supportedLanguages.includes(language);

        // Set translation in database
        await i18nService.setTranslation(language, key, value, namespace);

        res.status(isNewLanguage ? 201 : 200).json({
            message: isNewLanguage
                ? 'Translation created for new language'
                : 'Translation updated successfully',
            language,
            key,
            value,
            namespace,
            isNewLanguage,
            success: true
        });

    } catch (error) {
        console.error('Error creating/updating translation:', error);
        res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
});

/**
 * Update multiple translations at once
 * PUT /api/translations/manage/batch
 * Body: { translations: Array<{ language: string, key: string, value: string, namespace?: string }> }
 */
router.put('/batch', async (req: Request, res: Response) => {
    try {
        const { translations } = req.body;

        if (!Array.isArray(translations)) {
            return res.status(400).json({
                error: 'Translations must be an array',
                success: false
            });
        }

        // Validate all translations
        for (const translation of translations) {
            if (!translation.language || !translation.key || translation.value === undefined) {
                return res.status(400).json({
                    error: 'Each translation must have language, key, and value',
                    success: false
                });
            }
        }

        // Process all translations
        const results = [];
        for (const translation of translations) {
            try {
                await i18nService.setTranslation(
                    translation.language,
                    translation.key,
                    translation.value,
                    translation.namespace || 'translation'
                );
                results.push({ ...translation, success: true });
            } catch (error) {
                console.error(`Error updating translation ${translation.key}:`, error);
                results.push({ ...translation, success: false, error: String(error) });
            }
        }

        // Refresh cache after batch update
        await i18nService.refreshCache();

        const successCount = results.filter(r => r.success).length;
        const failureCount = results.length - successCount;

        res.status(failureCount > 0 ? 207 : 200).json({
            message: `Batch update completed: ${successCount} successful, ${failureCount} failed`,
            results,
            success: failureCount === 0
        });

    } catch (error) {
        console.error('Error in batch translation update:', error);
        res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
});

/**
 * Delete a translation
 * DELETE /api/translations/manage/:language/:key
 */
router.delete('/:language/*key', async (req: Request, res: Response) => {
    try {
        const { language } = req.params;
        const key = req.params[0]; // Wildcard parameter is stored in params[0]
        const { namespace = 'translation' } = req.query;

        // Validate language
        const supportedLanguages = await i18nService.getSupportedLanguagesFromDb();
        if (!supportedLanguages.includes(language)) {
            return res.status(400).json({
                error: 'Unsupported language',
                providedLanguage: language,
                supportedLanguages,
                success: false
            });
        }

        // Check if translation exists
        const existingTranslation = await databaseService.getTranslation(language, key, namespace as string);
        if (!existingTranslation) {
            return res.status(404).json({
                error: 'Translation not found',
                language,
                key,
                namespace,
                success: false
            });
        }

        // Delete translation
        await i18nService.deleteTranslation(language, key, namespace as string);

        res.json({
            message: 'Translation deleted successfully',
            language,
            key,
            namespace,
            success: true
        });

    } catch (error) {
        console.error('Error deleting translation:', error);
        res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
});

/**
 * Get all translations for management (with metadata)
 * GET /api/translations/manage/all
 */
router.get('/all', async (req: Request, res: Response) => {
    console.log('📋 GET /api/translations/manage/all - Request received');
    console.log('Query params:', req.query);

    try {
        const { language, search, limit = 100, offset = 0 } = req.query;

        // Get all translations from database
        console.log('🔍 Fetching all translations from database...');
        const allTranslations = await databaseService.getAllTranslations();
        console.log(`✅ Found ${allTranslations.length} translations in database`);

        let filteredTranslations = allTranslations;

        // Filter by language if specified
        if (language && typeof language === 'string') {
            filteredTranslations = filteredTranslations.filter(t => t.language === language);
        }

        // Search in keys and values if specified
        if (search && typeof search === 'string') {
            const searchLower = search.toLowerCase();
            filteredTranslations = filteredTranslations.filter(t =>
                t.key.toLowerCase().includes(searchLower) ||
                t.value.toLowerCase().includes(searchLower)
            );
        }

        // Pagination
        const total = filteredTranslations.length;
        const limitNum = parseInt(limit as string) || 100;
        const offsetNum = parseInt(offset as string) || 0;

        const paginatedTranslations = filteredTranslations.slice(offsetNum, offsetNum + limitNum);

        // Get metadata
        const supportedLanguages = await i18nService.getSupportedLanguagesFromDb();
        const translationsByLanguage = supportedLanguages.reduce((acc, lang) => {
            acc[lang] = allTranslations.filter(t => t.language === lang).length;
            return acc;
        }, {} as { [key: string]: number });

        res.json({
            translations: paginatedTranslations,
            pagination: {
                total,
                limit: limitNum,
                offset: offsetNum,
                hasMore: offsetNum + limitNum < total
            },
            metadata: {
                supportedLanguages,
                translationsByLanguage,
                totalTranslations: allTranslations.length
            },
            success: true
        });

    } catch (error) {
        console.error('❌ Error getting all translations:', error);
        console.error('Error details:', {
            name: error instanceof Error ? error.name : 'Unknown',
            message: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined
        });

        res.status(500).json({
            error: 'Internal server error',
            success: false,
            details: process.env.NODE_ENV !== 'production' ? (error instanceof Error ? error.message : String(error)) : undefined
        });
    }
});

/**
 * Export translations to JSON format
 * GET /api/translations/manage/export/:language
 */
router.get('/export/:language', async (req: Request, res: Response) => {
    try {
        const { language } = req.params;
        const { format = 'nested' } = req.query;

        // Validate language
        const supportedLanguages = await i18nService.getSupportedLanguagesFromDb();
        if (!supportedLanguages.includes(language)) {
            return res.status(400).json({
                error: 'Unsupported language',
                providedLanguage: language,
                supportedLanguages,
                success: false
            });
        }

        const translations = await databaseService.getTranslations(language);

        // Set appropriate headers for file download
        const filename = `translations-${language}-${new Date().toISOString().split('T')[0]}.json`;
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', 'application/json');

        if (format === 'flat') {
            // Return flat structure with dot notation keys
            const flatTranslations = await databaseService.getAllTranslations();
            const languageTranslations = flatTranslations
                .filter(t => t.language === language)
                .reduce((acc, t) => {
                    acc[t.key] = t.value;
                    return acc;
                }, {} as { [key: string]: string });

            res.json(languageTranslations);
        } else {
            // Return nested structure (default)
            res.json(translations);
        }

    } catch (error) {
        console.error('Error exporting translations:', error);
        res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
});

/**
 * Import translations from JSON
 * POST /api/translations/manage/import/:language
 * Body: JSON object with translations
 */
router.post('/import/:language', async (req: Request, res: Response) => {
    try {
        const { language } = req.params;
        const { overwrite = false } = req.query;
        const translationData = req.body;

        if (!translationData || typeof translationData !== 'object') {
            return res.status(400).json({
                error: 'Invalid JSON data provided',
                success: false
            });
        }

        // Flatten the nested structure
        const flatTranslations = flattenObject(translationData);

        const translations = Object.entries(flatTranslations).map(([key, value]) => ({
            language,
            key,
            value: String(value),
            namespace: 'translation'
        }));

        if (translations.length === 0) {
            return res.status(400).json({
                error: 'No translations found in the provided data',
                success: false
            });
        }

        // If not overwriting, check for existing keys
        let conflictingKeys: string[] = [];
        if (!overwrite) {
            for (const translation of translations) {
                const existing = await databaseService.getTranslation(language, translation.key);
                if (existing) {
                    conflictingKeys.push(translation.key);
                }
            }
        }

        if (conflictingKeys.length > 0 && !overwrite) {
            return res.status(409).json({
                error: 'Conflicting keys found. Use overwrite=true to replace existing translations',
                conflictingKeys,
                success: false
            });
        }

        // Import translations
        await databaseService.batchInsertTranslations(translations);
        await i18nService.refreshCache();

        res.json({
            message: 'Translations imported successfully',
            language,
            importedCount: translations.length,
            overwritten: overwrite,
            success: true
        });

    } catch (error) {
        console.error('Error importing translations:', error);
        res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
});

/**
 * Refresh translation cache
 * POST /api/translations/manage/refresh-cache
 */
router.post('/refresh-cache', async (req: Request, res: Response) => {
    try {
        await i18nService.refreshCache();

        res.json({
            message: 'Translation cache refreshed successfully',
            timestamp: new Date().toISOString(),
            success: true
        });

    } catch (error) {
        console.error('Error refreshing cache:', error);
        res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
});

// Helper function to flatten nested objects
function flattenObject(obj: any, prefix: string = '', result: { [key: string]: string } = {}): { [key: string]: string } {
    for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
            const newKey = prefix ? `${prefix}.${key}` : key;

            if (typeof obj[key] === 'object' && obj[key] !== null && !Array.isArray(obj[key])) {
                flattenObject(obj[key], newKey, result);
            } else {
                result[newKey] = String(obj[key]);
            }
        }
    }
    return result;
}

export default router;
