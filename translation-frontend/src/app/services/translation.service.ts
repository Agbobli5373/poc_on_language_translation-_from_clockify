import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpContext, HttpContextToken } from '@angular/common/http';
import { Observable, BehaviorSubject, catchError, of, tap, map, from } from 'rxjs';

export interface Translation {
  [key: string]: string | Translation;
}

export interface ApiResponse {
  language: string;
  translations: Translation;
  success: boolean;
  error?: string;
}

export interface LanguageInfo {
  supportedLanguages: string[];
  namespaces: string[];
  success: boolean;
}

export interface CacheEntry {
  data: any;
  timestamp: number;
  etag?: string;
  expiresAt: number;
}

export interface CacheConfig {
  maxAge: number; // in milliseconds
  staleWhileRevalidate: number; // in milliseconds
}

@Injectable({
  providedIn: 'root'
})
export class TranslationService {
  private readonly apiUrl = 'http://localhost:3000/api';
  private currentLanguageSubject = new BehaviorSubject<string>('en');
  private translationsSubject = new BehaviorSubject<Translation>({});
  private loadingSubject = new BehaviorSubject<boolean>(false);

  // Cache configuration
  private readonly cacheConfig: CacheConfig = {
    maxAge: 60 * 60 * 1000, // 1 hour
    staleWhileRevalidate: 24 * 60 * 60 * 1000 // 24 hours
  };

  // In-memory cache
  private cache = new Map<string, CacheEntry>();

  // Public observables
  public currentLanguage$ = this.currentLanguageSubject.asObservable();
  public translations$ = this.translationsSubject.asObservable();
  public loading$ = this.loadingSubject.asObservable();

  constructor(private http: HttpClient) {
    // Initialize with browser language or default to English
    // Use setTimeout to defer initialization until after SSR
    setTimeout(() => {
      const browserLang = this.getBrowserLanguage();
      this.initializeLanguage(browserLang);
    }, 0);
  }

  /**
   * Get current language
   */
  getCurrentLanguage(): string {
    return this.currentLanguageSubject.value;
  }

  /**
   * Get current translations
   */
  getCurrentTranslations(): Translation {
    return this.translationsSubject.value;
  }

  /**
   * Switch to a different language
   */
  switchLanguage(language: string): Observable<Translation> {
    this.loadingSubject.next(true);

    return this.loadTranslations(language).pipe(
      tap((translations) => {
        this.currentLanguageSubject.next(language);
        this.translationsSubject.next(translations);
        this.saveLanguagePreference(language);
        this.loadingSubject.next(false);
      }),
      catchError((error) => {
        console.error('Error switching language:', error);
        this.loadingSubject.next(false);
        return of({});
      })
    );
  }

  /**
   * Load translations for a specific language from backend with caching
   */
  loadTranslations(language: string): Observable<Translation> {
    const cacheKey = `translations_${language}`;

    // Check cache first
    const cached = this.getFromCache(cacheKey);
    if (cached && !this.isStale(cached)) {
      console.log(`Loading translations for ${language} from cache`);
      return of(cached.data);
    }

    // If cached but stale, try to use stale data while fetching fresh data
    if (cached && this.isStale(cached) && !this.isExpired(cached)) {
      console.log(`Using stale cache for ${language} while fetching fresh data`);
      // Return stale data immediately
      const staleObservable = of(cached.data);

      // Fetch fresh data in background
      this.fetchFreshTranslations(language, cacheKey).subscribe();

      return staleObservable;
    }

    // Fetch fresh data
    return this.fetchFreshTranslations(language, cacheKey);
  }

  /**
   * Fetch fresh translations from backend
   */
  private fetchFreshTranslations(language: string, cacheKey: string): Observable<Translation> {
    const headers = new HttpHeaders({
      'Accept-Language': language,
      'Cache-Control': 'no-cache' // Force fresh request
    });

    return this.http.get<ApiResponse>(`${this.apiUrl}/translations/${language}`, {
      headers,
      observe: 'response' // Get full response to access headers
    })
      .pipe(
        tap((response) => {
          if (!response.body?.success) {
            throw new Error(response.body?.error || 'Failed to load translations');
          }

          // Store in cache
          const etag = response.headers.get('ETag');
          const cacheEntry: CacheEntry = {
            data: response.body.translations,
            timestamp: Date.now(),
            etag: etag || undefined,
            expiresAt: Date.now() + this.cacheConfig.maxAge
          };

          this.setCache(cacheKey, cacheEntry);
          console.log(`Cached fresh translations for ${language}`);
        }),
        // Map to extract just the translations from the response
        map((response) => response.body!.translations),
        catchError((error) => {
          console.error(`Error loading translations for ${language}:`, error);

          // Try to return stale cache if available
          const staleCache = this.getFromCache(cacheKey);
          if (staleCache) {
            console.log(`Using stale cache for ${language} due to error`);
            return of(staleCache.data);
          }

          // Fallback to English if the requested language fails
          if (language !== 'en') {
            return this.loadTranslations('en');
          }
          return of({});
        })
      );
  }

  /**
   * Get supported languages from backend with caching
   */
  getSupportedLanguages(): Observable<LanguageInfo> {
    const cacheKey = 'supported_languages';

    // Check cache first
    const cached = this.getFromCache(cacheKey);
    if (cached && !this.isStale(cached)) {
      console.log('Loading supported languages from cache');
      return of(cached.data);
    }

    // Fetch fresh data
    return this.http.get<LanguageInfo>(`${this.apiUrl}/translations/meta/languages`, {
      observe: 'response'
    })
      .pipe(
        tap((response) => {
          if (response.body?.success) {
            // Store in cache with longer expiry for metadata
            const etag = response.headers.get('ETag');
            const cacheEntry: CacheEntry = {
              data: response.body,
              timestamp: Date.now(),
              etag: etag || undefined,
              expiresAt: Date.now() + (24 * 60 * 60 * 1000) // 24 hours for metadata
            };

            this.setCache(cacheKey, cacheEntry);
            console.log('Cached supported languages');
          }
        }),
        map((response) => response.body!),
        catchError((error) => {
          console.error('Error loading supported languages:', error);

          // Try to return stale cache if available
          const staleCache = this.getFromCache(cacheKey);
          if (staleCache) {
            console.log('Using stale cache for supported languages due to error');
            return of(staleCache.data);
          }

          return of({
            supportedLanguages: ['en', 'es', 'fr', 'de'],
            namespaces: ['translation'],
            success: false
          });
        })
      );
  }

  /**
   * Translate a specific key
   */
  translate(key: string, params?: any): string {
    const translations = this.getCurrentTranslations();
    return this.getNestedValue(translations, key) || key;
  }

  /**
   * Translate multiple keys at once with caching
   */
  translateBatch(keys: string[]): Observable<{ translations: { [key: string]: string }, success: boolean }> {
    const language = this.getCurrentLanguage();
    const cacheKey = `batch_${language}_${keys.sort().join(',')}`;

    // Check cache first
    const cached = this.getFromCache(cacheKey);
    if (cached && !this.isStale(cached)) {
      console.log(`Loading batch translations for ${language} from cache`);
      return of(cached.data);
    }

    // Fetch fresh data
    return this.http.post<{ translations: { [key: string]: string }, success: boolean }>(
      `${this.apiUrl}/translations/${language}/batch`,
      { keys },
      { observe: 'response' }
    ).pipe(
      tap((response) => {
        if (!response.body?.success) {
          throw new Error('Failed to load batch translations');
        }

        // Store in cache
        const etag = response.headers.get('ETag');
        const cacheEntry: CacheEntry = {
          data: response.body,
          timestamp: Date.now(),
          etag: etag || undefined,
          expiresAt: Date.now() + this.cacheConfig.maxAge
        };

        this.setCache(cacheKey, cacheEntry);
        console.log(`Cached batch translations for ${language}`);
      }),
      map((response) => response.body!),
      catchError((error) => {
        console.error('Error loading batch translations:', error);

        // Try to return stale cache if available
        const staleCache = this.getFromCache(cacheKey);
        if (staleCache) {
          console.log(`Using stale cache for batch translations due to error`);
          return of(staleCache.data);
        }

        // Return keys as fallback
        const fallback: { [key: string]: string } = {};
        keys.forEach(key => fallback[key] = key);
        return of({ translations: fallback, success: false });
      })
    );
  }

  /**
   * Get demo data from backend
   */
  getDemoData(): Observable<any> {
    const headers = new HttpHeaders({
      'Accept-Language': this.getCurrentLanguage()
    });

    return this.http.get(`${this.apiUrl}/demo`, { headers })
      .pipe(
        catchError((error) => {
          console.error('Error loading demo data:', error);
          return of({
            message: 'Demo data unavailable',
            description: 'Could not load demo data from backend',
            features: {},
            currentLanguage: this.getCurrentLanguage()
          });
        })
      );
  }

  /**
   * Initialize language on service startup
   */
  private initializeLanguage(language: string): void {
    this.switchLanguage(language).subscribe();
  }

  /**
   * Get browser language
   */
  private getBrowserLanguage(): string {
    const saved = this.getSavedLanguagePreference();
    if (saved) return saved;

    // Check if we're in a browser environment
    if (typeof window !== 'undefined' && window.navigator) {
      const browserLang = navigator.language.substring(0, 2);
      const supportedLanguages = ['en', 'es', 'fr', 'de'];

      return supportedLanguages.includes(browserLang) ? browserLang : 'en';
    }

    // Default to English if not in browser
    return 'en';
  }

  /**
   * Save language preference to localStorage
   */
  private saveLanguagePreference(language: string): void {
    try {
      // Check if we're in a browser environment
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem('preferred-language', language);
      }
    } catch (error) {
      console.warn('Could not save language preference:', error);
    }
  }

  /**
   * Get saved language preference from localStorage
   */
  private getSavedLanguagePreference(): string | null {
    try {
      // Check if we're in a browser environment
      if (typeof window !== 'undefined' && window.localStorage) {
        return localStorage.getItem('preferred-language');
      }
      return null;
    } catch (error) {
      console.warn('Could not read language preference:', error);
      return null;
    }
  }

  /**
   * Get nested value from object using dot notation
   */
  private getNestedValue(obj: any, path: string): string | null {
    return path.split('.').reduce((current, key) => {
      return current && current[key] !== undefined ? current[key] : null;
    }, obj);
  }

  /**
   * Cache management methods
   */
  private getFromCache(key: string): CacheEntry | null {
    return this.cache.get(key) || null;
  }

  private setCache(key: string, entry: CacheEntry): void {
    this.cache.set(key, entry);
  }

  private isStale(entry: CacheEntry): boolean {
    return Date.now() > entry.timestamp + this.cacheConfig.maxAge;
  }

  private isExpired(entry: CacheEntry): boolean {
    return Date.now() > entry.expiresAt + this.cacheConfig.staleWhileRevalidate;
  }

  /**
   * Clear cache for a specific language or all cache
   */
  clearCache(language?: string): void {
    if (language) {
      // Clear cache for specific language
      const keysToDelete = Array.from(this.cache.keys()).filter(key =>
        key.includes(language) || key === 'supported_languages'
      );
      keysToDelete.forEach(key => this.cache.delete(key));
      console.log(`Cleared cache for language: ${language}`);
    } else {
      // Clear all cache
      this.cache.clear();
      console.log('Cleared all translation cache');
    }
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; keys: string[]; entries: { [key: string]: { age: number; stale: boolean; expired: boolean } } } {
    const entries: { [key: string]: { age: number; stale: boolean; expired: boolean } } = {};

    this.cache.forEach((entry, key) => {
      const age = Date.now() - entry.timestamp;
      entries[key] = {
        age,
        stale: this.isStale(entry),
        expired: this.isExpired(entry)
      };
    });

    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
      entries
    };
  }

  /**
   * Force refresh translations for current language
   */
  forceRefresh(): Observable<Translation> {
    const language = this.getCurrentLanguage();
    const cacheKey = `translations_${language}`;

    // Clear cache for current language
    this.clearCache(language);

    // Fetch fresh data
    return this.fetchFreshTranslations(language, cacheKey);
  }
}
