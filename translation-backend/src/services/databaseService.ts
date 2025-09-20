import sqlite3 from 'sqlite3';
import path from 'path';
import { promisify } from 'util';

interface Translation {
    id: number;
    language: string;
    key: string;
    value: string;
    namespace: string;
    created_at: string;
    updated_at: string;
}

class DatabaseService {
    private db: sqlite3.Database | null = null;
    private initialized = false;

    async initialize(): Promise<void> {
        if (this.initialized) return;

        // Create database directory if it doesn't exist
        const dbDir = path.join(__dirname, '../..', 'data');
        const fs = await import('fs');
        if (!fs.existsSync(dbDir)) {
            fs.mkdirSync(dbDir, { recursive: true });
        }

        const dbPath = path.join(dbDir, 'translations.db');

        return new Promise((resolve, reject) => {
            this.db = new sqlite3.Database(dbPath, (err) => {
                if (err) {
                    console.error('Error opening database:', err);
                    reject(err);
                } else {
                    console.log('Connected to SQLite database');
                    this.createTables()
                        .then(() => {
                            this.initialized = true;
                            resolve();
                        })
                        .catch(reject);
                }
            });
        });
    }

    private async createTables(): Promise<void> {
        if (!this.db) throw new Error('Database not initialized');

        const createTableSQL = `
            CREATE TABLE IF NOT EXISTS translations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                language TEXT NOT NULL,
                key TEXT NOT NULL,
                value TEXT NOT NULL,
                namespace TEXT NOT NULL DEFAULT 'translation',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(language, key, namespace)
            );
        `;

        const createIndexSQL = `
            CREATE INDEX IF NOT EXISTS idx_translations_lang_ns ON translations(language, namespace);
            CREATE INDEX IF NOT EXISTS idx_translations_key ON translations(key);
        `;

        return new Promise((resolve, reject) => {
            this.db!.serialize(() => {
                this.db!.run(createTableSQL, (err) => {
                    if (err) {
                        console.error('Error creating translations table:', err);
                        reject(err);
                        return;
                    }
                });

                this.db!.run(createIndexSQL, (err) => {
                    if (err) {
                        console.error('Error creating indexes:', err);
                        reject(err);
                        return;
                    }
                    console.log('Database tables and indexes created successfully');
                    resolve();
                });
            });
        });
    }

    async getTranslations(language: string, namespace: string = 'translation'): Promise<{ [key: string]: any }> {
        if (!this.db) throw new Error('Database not initialized');

        return new Promise((resolve, reject) => {
            const sql = 'SELECT key, value FROM translations WHERE language = ? AND namespace = ?';
            this.db!.all(sql, [language, namespace], (err, rows: any[]) => {
                if (err) {
                    reject(err);
                    return;
                }

                const translations: { [key: string]: any } = {};
                rows.forEach((row) => {
                    this.setNestedValue(translations, row.key, row.value);
                });

                resolve(translations);
            });
        });
    }

    async getTranslation(language: string, key: string, namespace: string = 'translation'): Promise<string | null> {
        if (!this.db) throw new Error('Database not initialized');

        return new Promise((resolve, reject) => {
            const sql = 'SELECT value FROM translations WHERE language = ? AND key = ? AND namespace = ?';
            this.db!.get(sql, [language, key, namespace], (err, row: any) => {
                if (err) {
                    reject(err);
                    return;
                }
                resolve(row ? row.value : null);
            });
        });
    }

    async setTranslation(language: string, key: string, value: string, namespace: string = 'translation'): Promise<void> {
        if (!this.db) throw new Error('Database not initialized');

        return new Promise((resolve, reject) => {
            const sql = `
                INSERT OR REPLACE INTO translations (language, key, value, namespace, updated_at)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
            `;

            this.db!.run(sql, [language, key, value, namespace], (err) => {
                if (err) {
                    reject(err);
                    return;
                }
                resolve();
            });
        });
    }

    async deleteTranslation(language: string, key: string, namespace: string = 'translation'): Promise<void> {
        if (!this.db) throw new Error('Database not initialized');

        return new Promise((resolve, reject) => {
            const sql = 'DELETE FROM translations WHERE language = ? AND key = ? AND namespace = ?';
            this.db!.run(sql, [language, key, namespace], (err) => {
                if (err) {
                    reject(err);
                    return;
                }
                resolve();
            });
        });
    }

    async getAllTranslations(): Promise<Translation[]> {
        if (!this.db) throw new Error('Database not initialized');

        return new Promise((resolve, reject) => {
            const sql = 'SELECT * FROM translations ORDER BY language, key';
            this.db!.all(sql, [], (err, rows: any[]) => {
                if (err) {
                    reject(err);
                    return;
                }
                resolve(rows as Translation[]);
            });
        });
    }

    async getSupportedLanguages(): Promise<string[]> {
        if (!this.db) throw new Error('Database not initialized');

        return new Promise((resolve, reject) => {
            const sql = 'SELECT DISTINCT language FROM translations ORDER BY language';
            this.db!.all(sql, [], (err, rows: any[]) => {
                if (err) {
                    reject(err);
                    return;
                }
                resolve(rows.map(row => row.language));
            });
        });
    }

    async getTranslationsByPrefix(language: string, prefix: string, namespace: string = 'translation'): Promise<{ [key: string]: any }> {
        if (!this.db) throw new Error('Database not initialized');

        return new Promise((resolve, reject) => {
            const sql = 'SELECT key, value FROM translations WHERE language = ? AND namespace = ? AND key LIKE ?';
            this.db!.all(sql, [language, namespace, `${prefix}.%`], (err, rows: any[]) => {
                if (err) {
                    reject(err);
                    return;
                }

                const translations: { [key: string]: any } = {};
                rows.forEach((row) => {
                    // Remove the prefix from the key for nested structure
                    const nestedKey = row.key.substring(prefix.length + 1);
                    this.setNestedValue(translations, nestedKey, row.value);
                });

                resolve(translations);
            });
        });
    }

    async batchInsertTranslations(translations: { language: string; key: string; value: string; namespace?: string }[]): Promise<void> {
        if (!this.db) throw new Error('Database not initialized');

        return new Promise((resolve, reject) => {
            const stmt = this.db!.prepare(`
                INSERT OR REPLACE INTO translations (language, key, value, namespace, updated_at)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
            `);

            this.db!.serialize(() => {
                this.db!.run('BEGIN TRANSACTION');

                translations.forEach((translation) => {
                    stmt.run([
                        translation.language,
                        translation.key,
                        translation.value,
                        translation.namespace || 'translation'
                    ]);
                });

                this.db!.run('COMMIT', (err) => {
                    if (err) {
                        reject(err);
                        return;
                    }
                    stmt.finalize();
                    resolve();
                });
            });
        });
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

    async close(): Promise<void> {
        if (this.db) {
            return new Promise((resolve) => {
                this.db!.close((err) => {
                    if (err) {
                        console.error('Error closing database:', err);
                    } else {
                        console.log('Database connection closed');
                    }
                    resolve();
                });
            });
        }
    }
}

export const databaseService = new DatabaseService();
export default databaseService;
