import path from 'path';
import fs from 'fs';
import { databaseService } from '../services/databaseService';

interface TranslationEntry {
    language: string;
    key: string;
    value: string;
    namespace: string;
}

class DatabaseSeeder {
    private flattenObject(obj: any, prefix: string = '', result: { [key: string]: string } = {}): { [key: string]: string } {
        for (const key in obj) {
            if (obj.hasOwnProperty(key)) {
                const newKey = prefix ? `${prefix}.${key}` : key;

                if (typeof obj[key] === 'object' && obj[key] !== null && !Array.isArray(obj[key])) {
                    this.flattenObject(obj[key], newKey, result);
                } else {
                    result[newKey] = String(obj[key]);
                }
            }
        }
        return result;
    }

    async loadTranslationsFromFiles(): Promise<TranslationEntry[]> {
        const translationsDir = path.join(__dirname, '../locales');
        const languages = ['en', 'es', 'fr', 'de'];
        const namespace = 'translation';
        const translations: TranslationEntry[] = [];

        console.log('Loading translations from files...');

        for (const language of languages) {
            const filePath = path.join(translationsDir, language, `${namespace}.json`);

            try {
                if (fs.existsSync(filePath)) {
                    console.log(`Loading ${language} translations from ${filePath}`);
                    const fileContent = fs.readFileSync(filePath, 'utf-8');
                    const translationData = JSON.parse(fileContent);

                    // Flatten the nested object structure
                    const flattenedTranslations = this.flattenObject(translationData);

                    // Convert to TranslationEntry format
                    for (const [key, value] of Object.entries(flattenedTranslations)) {
                        translations.push({
                            language,
                            key,
                            value,
                            namespace
                        });
                    }

                    console.log(`Loaded ${Object.keys(flattenedTranslations).length} translations for ${language}`);
                } else {
                    console.warn(`Translation file not found: ${filePath}`);
                }
            } catch (error) {
                console.error(`Error loading translations for ${language}:`, error);
            }
        }

        return translations;
    }

    async seedDatabase(): Promise<void> {
        console.log('Starting database seeding process...');

        try {
            // Initialize database
            console.log('Initializing database...');
            await databaseService.initialize();

            // Load translations from files
            const translations = await this.loadTranslationsFromFiles();

            if (translations.length === 0) {
                console.warn('No translations found to seed');
                return;
            }

            console.log(`Found ${translations.length} translations to seed`);

            // Batch insert all translations
            console.log('Inserting translations into database...');
            await databaseService.batchInsertTranslations(translations);

            console.log('Database seeding completed successfully!');

            // Verify the seeded data
            const supportedLanguages = await databaseService.getSupportedLanguages();
            console.log('Supported languages in database:', supportedLanguages);

            for (const language of supportedLanguages) {
                const languageTranslations = await databaseService.getTranslations(language);
                const count = this.countKeys(languageTranslations);
                console.log(`${language}: ${count} translations`);
            }

        } catch (error) {
            console.error('Error seeding database:', error);
            throw error;
        }
    }

    private countKeys(obj: any): number {
        let count = 0;
        for (const key in obj) {
            if (typeof obj[key] === 'object' && obj[key] !== null) {
                count += this.countKeys(obj[key]);
            } else {
                count++;
            }
        }
        return count;
    }

    async clearDatabase(): Promise<void> {
        console.log('Clearing existing translations from database...');

        try {
            await databaseService.initialize();

            // Note: Since we don't have a direct method to clear all, 
            // we'll need to add this to the database service
            // For now, we'll delete the database file and reinitialize
            await databaseService.close();

            const dbPath = path.join(__dirname, '../../data/translations.db');
            if (fs.existsSync(dbPath)) {
                fs.unlinkSync(dbPath);
                console.log('Database file deleted');
            }

            // Reinitialize
            await databaseService.initialize();
            console.log('Database cleared and reinitialized');

        } catch (error) {
            console.error('Error clearing database:', error);
            throw error;
        }
    }
}

// Script execution
async function main() {
    const seeder = new DatabaseSeeder();

    try {
        const args = process.argv.slice(2);
        const shouldClear = args.includes('--clear') || args.includes('-c');

        if (shouldClear) {
            await seeder.clearDatabase();
        }

        await seeder.seedDatabase();

        console.log('\n✅ Database seeding completed successfully!');
        console.log('You can now use the database-backed translation system.');

    } catch (error) {
        console.error('\n❌ Database seeding failed:', error);
        process.exit(1);
    } finally {
        await databaseService.close();
        process.exit(0);
    }
}

// Run the seeder if this file is executed directly
if (require.main === module) {
    main();
}

export { DatabaseSeeder };
