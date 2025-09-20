import i18next from 'i18next';
import Backend from 'i18next-fs-backend';
import path from 'path';

class I18nService {
    private initialized = false;

    async initialize(): Promise<void> {
        if (this.initialized) return;

        await i18next
            .use(Backend)
            .init({
                lng: 'en', // default language
                fallbackLng: 'en',
                debug: process.env.NODE_ENV !== 'production',

                // Backend options for file system
                backend: {
                    loadPath: path.join(__dirname, '../locales/{{lng}}/{{ns}}.json'),
                },

                // Namespace settings
                ns: ['translation'],
                defaultNS: 'translation',

                // Interpolation options
                interpolation: {
                    escapeValue: false, // not needed for server-side
                },

                // Supported languages
                supportedLngs: ['en', 'es', 'fr', 'de'],
                preload: ['en', 'es', 'fr', 'de'],

                // Load all namespaces and languages
                load: 'all',
            });

        this.initialized = true;
        console.log('I18n service initialized successfully');
    }

    /**
     * Get translation for a specific key and language
     */
    translate(key: string, language: string, options?: any): string {
        if (!this.initialized) {
            console.warn('I18n service not initialized, returning key as fallback');
            return key;
        }

        // Create a new instance for the specific language
        const t = i18next.getFixedT(language);
        const result = t(key, options);

        // Ensure we return a string
        return typeof result === 'string' ? result : key;
    }

    /**
     * Get all translations for a specific language
     */
    getTranslations(language: string): any {
        if (!this.initialized) {
            console.warn('I18n service not initialized');
            return {};
        }

        try {
            // Get the resource bundle for the specified language
            const resources = i18next.getResourceBundle(language, 'translation');
            return resources || {};
        } catch (error) {
            console.error(`Error getting translations for language ${language}:`, error);
            return {};
        }
    }

    /**
     * Get supported languages list
     */
    getSupportedLanguages(): string[] {
        return ['en', 'es', 'fr', 'de'];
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
        const t = i18next.getFixedT(language);

        keys.forEach(key => {
            const result = t(key);
            translations[key] = typeof result === 'string' ? result : key;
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

        const t = i18next.getFixedT(language);
        return t(prefix, { returnObjects: true });
    }
}

// Export singleton instance
export const i18nService = new I18nService();
export default i18nService;
