import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, BehaviorSubject, catchError, of, tap, map } from 'rxjs';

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

@Injectable({
  providedIn: 'root'
})
export class TranslationService {
  private readonly apiUrl = 'http://localhost:3000/api';
  private currentLanguageSubject = new BehaviorSubject<string>('en');
  private translationsSubject = new BehaviorSubject<Translation>({});
  private loadingSubject = new BehaviorSubject<boolean>(false);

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
   * Load translations for a specific language from backend
   */
  loadTranslations(language: string): Observable<Translation> {
    const headers = new HttpHeaders({
      'Accept-Language': language
    });

    return this.http.get<ApiResponse>(`${this.apiUrl}/translations/${language}`, { headers })
      .pipe(
        tap((response) => {
          if (!response.success) {
            throw new Error(response.error || 'Failed to load translations');
          }
        }),
        // Map to extract just the translations from the response
        map((response) => response.translations),
        catchError((error) => {
          console.error(`Error loading translations for ${language}:`, error);
          // Fallback to English if the requested language fails
          if (language !== 'en') {
            return this.loadTranslations('en');
          }
          return of({});
        })
      );
  }

  /**
   * Get supported languages from backend
   */
  getSupportedLanguages(): Observable<LanguageInfo> {
    return this.http.get<LanguageInfo>(`${this.apiUrl}/translations/meta/languages`)
      .pipe(
        catchError((error) => {
          console.error('Error loading supported languages:', error);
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
   * Translate multiple keys at once
   */
  translateBatch(keys: string[]): Observable<{ translations: { [key: string]: string }, success: boolean }> {
    const language = this.getCurrentLanguage();

    return this.http.post<{ translations: { [key: string]: string }, success: boolean }>(
      `${this.apiUrl}/translations/${language}/batch`,
      { keys }
    ).pipe(
      tap((response) => {
        if (!response.success) {
          throw new Error('Failed to load batch translations');
        }
      }),
      catchError((error) => {
        console.error('Error loading batch translations:', error);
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
}
