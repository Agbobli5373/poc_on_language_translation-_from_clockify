import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, Subject } from 'rxjs';
import { tap, catchError, map } from 'rxjs/operators';
import { throwError } from 'rxjs';

export interface TranslationEntry {
  id?: number;
  language: string;
  key: string;
  value: string;
  namespace: string;
  created_at?: string;
  updated_at?: string;
}

export interface TranslationMetadata {
  supportedLanguages: string[];
  translationsByLanguage: { [key: string]: number };
  totalTranslations: number;
}

export interface TranslationResponse {
  translations: TranslationEntry[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
  metadata: TranslationMetadata;
  success: boolean;
}

export interface CreateTranslationRequest {
  language: string;
  key: string;
  value: string;
  namespace?: string;
}

export interface BatchTranslationRequest {
  translations: CreateTranslationRequest[];
}

@Injectable({
  providedIn: 'root'
})
export class TranslationManagementService {
  private readonly apiUrl = 'http://localhost:3000/api/translations/manage';

  // Subject to notify components about translation changes
  private translationsUpdated = new Subject<void>();
  public translationsUpdated$ = this.translationsUpdated.asObservable();

  constructor(private http: HttpClient) { }

  /**
   * Get all translations with optional filtering and pagination
   */
  getAllTranslations(options?: {
    language?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Observable<TranslationResponse> {
    let params = new HttpParams();

    if (options?.language) {
      params = params.set('language', options.language);
    }
    if (options?.search) {
      params = params.set('search', options.search);
    }
    if (options?.limit) {
      params = params.set('limit', options.limit.toString());
    }
    if (options?.offset) {
      params = params.set('offset', options.offset.toString());
    }

    return this.http.get<TranslationResponse>(`${this.apiUrl}/all`, { params })
      .pipe(
        catchError(this.handleError)
      );
  }

  /**
   * Create or update a single translation
   */
  createOrUpdateTranslation(translation: CreateTranslationRequest): Observable<any> {
    return this.http.post<any>(this.apiUrl, translation)
      .pipe(
        tap(() => this.translationsUpdated.next()),
        catchError(this.handleError)
      );
  }

  /**
   * Update multiple translations at once
   */
  batchUpdateTranslations(request: BatchTranslationRequest): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/batch`, request)
      .pipe(
        tap(() => this.translationsUpdated.next()),
        catchError(this.handleError)
      );
  }

  /**
   * Delete a translation
   */
  deleteTranslation(language: string, key: string, namespace: string = 'translation'): Observable<any> {
    let params = new HttpParams().set('namespace', namespace);

    return this.http.delete<any>(`${this.apiUrl}/${language}/${encodeURIComponent(key)}`, { params })
      .pipe(
        tap(() => this.translationsUpdated.next()),
        catchError(this.handleError)
      );
  }

  /**
   * Export translations for a specific language
   */
  exportTranslations(language: string, format: 'nested' | 'flat' = 'nested'): Observable<any> {
    let params = new HttpParams().set('format', format);

    return this.http.get<any>(`${this.apiUrl}/export/${language}`, {
      params,
      responseType: 'blob' as 'json'
    })
      .pipe(
        catchError(this.handleError)
      );
  }

  /**
   * Import translations for a specific language
   */
  importTranslations(language: string, translationData: any, overwrite: boolean = false): Observable<any> {
    let params = new HttpParams().set('overwrite', overwrite.toString());

    return this.http.post<any>(`${this.apiUrl}/import/${language}`, translationData, { params })
      .pipe(
        tap(() => this.translationsUpdated.next()),
        catchError(this.handleError)
      );
  }

  /**
   * Refresh translation cache
   */
  refreshCache(): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/refresh-cache`, {})
      .pipe(
        tap(() => this.translationsUpdated.next()),
        catchError(this.handleError)
      );
  }

  /**
   * Download exported translations as file
   */
  downloadTranslations(language: string, format: 'nested' | 'flat' = 'nested'): void {
    this.exportTranslations(language, format).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `translations-${language}-${format}-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      },
      error: (error) => {
        console.error('Error downloading translations:', error);
      }
    });
  }

  /**
   * Upload and import translations from file
   */
  importTranslationsFromFile(language: string, file: File, overwrite: boolean = false): Observable<any> {
    return new Observable(observer => {
      const reader = new FileReader();

      reader.onload = (event) => {
        try {
          const translationData = JSON.parse(event.target?.result as string);

          this.importTranslations(language, translationData, overwrite).subscribe({
            next: (result) => observer.next(result),
            error: (error) => observer.error(error),
            complete: () => observer.complete()
          });
        } catch (error) {
          observer.error(new Error('Invalid JSON file'));
        }
      };

      reader.onerror = () => observer.error(new Error('Failed to read file'));
      reader.readAsText(file);
    });
  }

  /**
   * Get supported languages
   */
  getSupportedLanguages(): Observable<string[]> {
    return this.getAllTranslations({ limit: 1 }).pipe(
      map(response => response.metadata.supportedLanguages),
      catchError(this.handleError)
    );
  }

  /**
   * Validate translation key format
   */
  validateTranslationKey(key: string): { valid: boolean; error?: string } {
    if (!key || key.trim().length === 0) {
      return { valid: false, error: 'Translation key cannot be empty' };
    }

    if (key.length > 255) {
      return { valid: false, error: 'Translation key is too long (max 255 characters)' };
    }

    // Allow letters, numbers, dots, underscores, and hyphens
    const validKeyPattern = /^[a-zA-Z0-9._-]+$/;
    if (!validKeyPattern.test(key)) {
      return { valid: false, error: 'Translation key can only contain letters, numbers, dots, underscores, and hyphens' };
    }

    return { valid: true };
  }

  /**
   * Validate translation value
   */
  validateTranslationValue(value: string): { valid: boolean; error?: string } {
    if (value === null || value === undefined) {
      return { valid: false, error: 'Translation value cannot be null or undefined' };
    }

    if (value.length > 10000) {
      return { valid: false, error: 'Translation value is too long (max 10,000 characters)' };
    }

    return { valid: true };
  }

  /**
   * Handle HTTP errors
   */
  private handleError(error: any): Observable<never> {
    let errorMessage = 'An unknown error occurred';

    if (error.error instanceof ErrorEvent) {
      // Client-side error
      errorMessage = `Error: ${error.error.message}`;
    } else {
      // Server-side error
      if (error.status) {
        switch (error.status) {
          case 400:
            errorMessage = error.error?.error || 'Bad request - please check your input';
            break;
          case 404:
            errorMessage = 'Translation not found';
            break;
          case 409:
            errorMessage = error.error?.error || 'Translation already exists';
            break;
          case 500:
            errorMessage = 'Server error - please try again later';
            break;
          default:
            errorMessage = `Server returned code ${error.status}: ${error.error?.error || error.message}`;
        }
      }
    }

    console.error('Translation Management Service Error:', error);
    return throwError(() => new Error(errorMessage));
  }
}