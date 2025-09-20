import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslationService, Translation } from '../../services/translation.service';
import { CacheDemoComponent } from '../cache-demo/cache-demo.component';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-demo-page',
  standalone: true,
  imports: [CommonModule, CacheDemoComponent],
  templateUrl: './demo-page.component.html',
  styleUrl: './demo-page.component.scss'
})
export class DemoPageComponent implements OnInit, OnDestroy {
  translations: Translation = {};
  currentLanguage = 'en';
  demoData: any = {};
  isLoading = true;

  private subscriptions = new Subscription();

  constructor(private translationService: TranslationService) { }

  ngOnInit(): void {
    // Subscribe to translations
    this.subscriptions.add(
      this.translationService.translations$.subscribe(translations => {
        this.translations = translations;
        this.isLoading = false;
      })
    );

    // Subscribe to current language
    this.subscriptions.add(
      this.translationService.currentLanguage$.subscribe(language => {
        this.currentLanguage = language;
        this.loadDemoData();
      })
    );

    // Subscribe to loading state
    this.subscriptions.add(
      this.translationService.loading$.subscribe(loading => {
        this.isLoading = loading;
      })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  /**
   * Translate a key using the translation service
   */
  t(key: string): string {
    return this.translationService.translate(key);
  }

  /**
   * Get nested translation object
   */
  getNestedTranslation(key: string): any {
    return this.getNestedValue(this.translations, key) || {};
  }

  /**
   * Load demo data from backend
   */
  loadDemoData(): void {
    this.translationService.getDemoData().subscribe({
      next: (data) => {
        this.demoData = data;
      },
      error: (error) => {
        console.error('Error loading demo data:', error);
        this.demoData = {
          message: 'Demo data unavailable',
          description: 'Could not load demo data from backend',
          features: {},
          currentLanguage: this.currentLanguage
        };
      }
    });
  }

  /**
   * Demonstrate batch translation
   */
  demonstrateBatchTranslation(): void {
    const keys = [
      'welcome',
      'buttons.save',
      'buttons.cancel',
      'messages.loading',
      'messages.success'
    ];

    this.translationService.translateBatch(keys).subscribe({
      next: (result) => {
        console.log('Batch translation result:', result);
        alert(`Batch translation completed for ${this.currentLanguage}:\n\n` +
          Object.entries(result['translations'])
            .map(([key, value]) => `${key}: "${value}"`)
            .join('\n'));
      },
      error: (error) => {
        console.error('Batch translation error:', error);
      }
    });
  }

  /**
   * Get object keys for template iteration
   */
  objectKeys(obj: any): string[] {
    return Object.keys(obj || {});
  }

  /**
   * Get nested value from object using dot notation
   */
  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => {
      return current && current[key] !== undefined ? current[key] : null;
    }, obj);
  }

  /**
   * Check if value is an object (for template conditions)
   */
  isObject(value: any): boolean {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
