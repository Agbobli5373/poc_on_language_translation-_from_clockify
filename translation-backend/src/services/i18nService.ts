import i18next from 'i18next';
import path from 'path';
import { databaseService } from './databaseService';

class I18nService {
    private initialized = false;
    private translationCache: Map<string, any> = new Map();

    async initialize(): Promise<void> {
        if (this.initialized) return;

        // Initialize database first
        await databaseService.initialize();

        // Load all translations from database into memory for better performance
        await this.loadTranslationsFromDatabase();

        this.initialized = true;
        console.log('I18n service initialized successfully (database-backed)');
    }

    private async loadTranslationsFromDatabase(): Promise<void> {
        try {
            const supportedLanguages = await this.getSupportedLanguages();

            for (const language of supportedLanguages) {
                const translations = await databaseService.getTranslations(language);
                const cacheKey = `${language}-translation`;
                this.translationCache.set(cacheKey, translations);
            }

            console.log(`Loaded translations for ${supportedLanguages.length} languages from database`);
        } catch (error) {
            console.error('Error loading translations from database:', error);
            // Initialize with empty cache if database fails
        }
    }

    /**
     * Get translation for a specific key and language
     */
    translate(key: string, language: string, options?: any): string {
        if (!this.initialized) {
            console.warn('I18n service not initialized, returning key as fallback');
            return key;
        }

        const cacheKey = `${language}-translation`;
        const translations = this.translationCache.get(cacheKey);

        if (!translations) {
            console.warn(`No translations found for language ${language}, returning key as fallback`);
            return key;
        }

        const result = this.getNestedValue(translations, key);

        // Handle interpolation if options are provided
        if (result && typeof result === 'string' && options) {
            return this.interpolateString(result, options);
        }

        return typeof result === 'string' ? result : key;
    }

    private getNestedValue(obj: any, path: string): any {
        return path.split('.').reduce((current, key) => {
            return current && current[key] !== undefined ? current[key] : undefined;
        }, obj);
    }

    private interpolateString(str: string, options: any): string {
        return str.replace(/\{\{(\w+)\}\}/g, (match, key) => {
            return options[key] !== undefined ? String(options[key]) : match;
        });
    }

    /**
     * Get all translations for a specific language
     */
    getTranslations(language: string): any {
        if (!this.initialized) {
            console.warn('I18n service not initialized');
            return {};
        }

        const cacheKey = `${language}-translation`;
        const translations = this.translationCache.get(cacheKey);

        return translations || {};
    }

    /**
     * Get supported languages list
     */
    getSupportedLanguages(): string[] {
        // Get languages from cache keys
        const languages: string[] = [];
        for (const key of this.translationCache.keys()) {
            const language = key.split('-')[0];
            if (!languages.includes(language)) {
                languages.push(language);
            }
        }

        // Fallback to default languages if cache is empty
        return languages.length > 0 ? languages.sort() : ['en', 'es', 'fr', 'de'];
    }

    /**
     * Get supported languages from database (async version)
     */
    async getSupportedLanguagesFromDb(): Promise<string[]> {
        try {
            return await databaseService.getSupportedLanguages();
        } catch (error) {
            console.error('Error getting supported languages from database:', error);
            return ['en', 'es', 'fr', 'de'];
        }
    }

    /**
     * Check if a language is supported
     */
    isLanguageSupported(language: string): boolean {
        return this.getSupportedLanguages().includes(language);
    }

    /**
     * Get available namespaces
     */
    getNamespaces(): string[] {
        return ['translation'];
    }

    /**
     * Translate multiple keys at once
     */
    translateBatch(keys: string[], language: string): { [key: string]: string } {
        const translations: { [key: string]: string } = {};

        keys.forEach(key => {
            const result = this.translate(key, language);
            translations[key] = result;
        });

        return translations;
    }

    /**
     * Get nested translations
     */
    getNestedTranslations(prefix: string, language: string): any {
        if (!this.initialized) {
            return {};
        }

        const cacheKey = `${language}-translation`;
        const allTranslations = this.translationCache.get(cacheKey);

        if (!allTranslations) {
            return {};
        }

        const result = this.getNestedValue(allTranslations, prefix);
        return result || {};
    }

    /**
     * Add or update a translation in the database and cache
     */
    async setTranslation(language: string, key: string, value: string, namespace: string = 'translation'): Promise<void> {
        try {
            await databaseService.setTranslation(language, key, value, namespace);

            // Update cache
            const cacheKey = `${language}-${namespace}`;
            const translations = this.translationCache.get(cacheKey) || {};
            this.setNestedValue(translations, key, value);
            this.translationCache.set(cacheKey, translations);

        } catch (error) {
            console.error('Error setting translation:', error);
            throw error;
        }
    }

    /**
     * Delete a translation from the database and cache
     */
    async deleteTranslation(language: string, key: string, namespace: string = 'translation'): Promise<void> {
        try {
            await databaseService.deleteTranslation(language, key, namespace);

            // Update cache - reload translations for this language
            const translations = await databaseService.getTranslations(language, namespace);
            const cacheKey = `${language}-${namespace}`;
            this.translationCache.set(cacheKey, translations);

        } catch (error) {
            console.error('Error deleting translation:', error);
            throw error;
        }
    }

    /**
     * Refresh cache from database
     */
    async refreshCache(): Promise<void> {
        await this.loadTranslationsFromDatabase();
    }

    private setNestedValue(obj: any, path: string, value: any): void {
        const keys = path.split('.');
        let current = obj;

        for (let i = 0; i < keys.length - 1; i++) {
            const key = keys[i];
            if (!(key in current) || typeof current[key] !== 'object') {
                current[key] = {};
            }
            current = current[key];
        }

        current[keys[keys.length - 1]] = value;
    }
}

// Export singleton instance
export const i18nService = new I18nService();
export default i18nService;
