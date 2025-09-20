# Translation Backend - Database Edition

This is a database-backed translation API that allows users to manage translations directly in a SQLite database. The system has been migrated from file-based storage to database storage for better scalability and management.

## Features

- **SQLite Database Storage**: Translations are now stored in a SQLite database instead of JSON files
- **CRUD Operations**: Full Create, Read, Update, Delete operations for translations
- **Cache System**: In-memory caching for optimal performance
- **Batch Operations**: Import/export and batch update capabilities
- **RESTful API**: Comprehensive API for both reading and managing translations
- **Multi-language Support**: Dynamic language support based on database content
- **Data Seeding**: Automatic migration from existing JSON files to database

## Database Schema

The translations are stored in a `translations` table with the following structure:

```sql
CREATE TABLE translations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    language TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    namespace TEXT NOT NULL DEFAULT 'translation',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(language, key, namespace)
);
```

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Seed the Database

Migrate existing translations from JSON files to the database:

```bash
# Seed database with current translations
npm run seed

# Or clear existing database first, then seed
npm run seed:clear
```

### 3. Start the Development Server

```bash
npm run dev
```

The server will start on `http://localhost:3000`

## API Endpoints

### Reading Translations (Same as before)

- `GET /api/translations/:language` - Get all translations for a language
- `GET /api/translations/:language/:key` - Get translation for a specific key
- `GET /api/translations/:language/nested/:prefix` - Get nested translations
- `POST /api/translations/:language/batch` - Translate multiple keys at once
- `GET /api/translations/meta/languages` - Get supported languages metadata

### Managing Translations (New)

#### Create/Update Translation
```bash
POST /api/translations/manage
Content-Type: application/json

{
    "language": "en",
    "key": "welcome",
    "value": "Welcome to our application!",
    "namespace": "translation"
}
```

#### Batch Update Translations
```bash
PUT /api/translations/manage/batch
Content-Type: application/json

{
    "translations": [
        {"language": "en", "key": "hello", "value": "Hello World"},
        {"language": "es", "key": "hello", "value": "Hola Mundo"}
    ]
}
```

#### Delete Translation
```bash
DELETE /api/translations/manage/:language/:key?namespace=translation
```

#### Get All Translations (with management metadata)
```bash
GET /api/translations/manage/all?language=en&search=welcome&limit=100&offset=0
```

#### Export Translations
```bash
# Export as nested JSON (default)
GET /api/translations/manage/export/en

# Export as flat JSON with dot notation keys
GET /api/translations/manage/export/en?format=flat
```

#### Import Translations
```bash
POST /api/translations/manage/import/en?overwrite=true
Content-Type: application/json

{
    "welcome": "Welcome!",
    "buttons": {
        "save": "Save",
        "cancel": "Cancel"
    }
}
```

#### Refresh Cache
```bash
POST /api/translations/manage/refresh-cache
```

## Scripts

- `npm run dev` - Start development server with auto-reload
- `npm run build` - Build TypeScript to JavaScript
- `npm run start` - Start production server
- `npm run seed` - Seed database with current translations
- `npm run seed:clear` - Clear database and seed with current translations

## Environment Variables

Create a `.env` file in the backend root:

```env
PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:4200
```

## Database Location

The SQLite database is stored at `./data/translations.db` (this directory is automatically created and ignored by git).

## Migration from File-based System

The system maintains backward compatibility while adding database functionality:

1. **Automatic Migration**: Use `npm run seed` to migrate existing JSON files to database
2. **Cache Performance**: Database queries are cached in memory for optimal performance
3. **API Compatibility**: All existing API endpoints work the same way
4. **Enhanced Features**: New management endpoints for CRUD operations

## Adding New Languages

You can now add new languages directly through the API:

```bash
POST /api/translations/manage
{
    "language": "pt", 
    "key": "welcome", 
    "value": "Bem-vindo!"
}
```

The system will automatically recognize and include the new language in supported languages.

## Development Workflow

### 1. Making Translation Changes
- Use the management API endpoints to add/update translations
- Changes are immediately reflected in the database and cache
- No need to restart the server

### 2. Exporting for Backup
```bash
curl http://localhost:3000/api/translations/manage/export/en > backup-en.json
```

### 3. Importing Bulk Changes
```bash
curl -X POST http://localhost:3000/api/translations/manage/import/en \
  -H "Content-Type: application/json" \
  -d @new-translations.json
```

### 4. Monitoring
- Check `/health` endpoint for server status
- Use `/api` endpoint for API documentation
- Monitor database size in `./data/` directory

## Performance Considerations

- **Caching**: All translations are cached in memory after loading from database
- **Batch Operations**: Use batch endpoints for multiple updates to improve performance
- **Indexing**: Database includes indexes on commonly queried columns
- **Connection Pooling**: SQLite connection is reused across requests

## Troubleshooting

### Database Issues
1. Delete `./data/translations.db` file
2. Run `npm run seed` to recreate
3. Restart the server

### Cache Issues
1. Use `POST /api/translations/manage/refresh-cache` endpoint
2. Or restart the server

### Missing Translations
1. Check if language exists: `GET /api/translations/meta/languages`
2. Verify database content: `GET /api/translations/manage/all`
3. Re-seed if necessary: `npm run seed:clear`

## Future Enhancements

- PostgreSQL support (change database connection in `databaseService.ts`)
- Translation versioning and audit trails
- Real-time WebSocket updates for translation changes
- Advanced search and filtering capabilities
- Translation validation and approval workflows
