import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslationService } from '../../services/translation.service';

@Component({
    selector: 'app-cache-demo',
    standalone: true,
    imports: [CommonModule],
    template: `
    <div class="cache-demo">
      <h3>Translation Cache Management</h3>
      
      <div class="cache-stats" *ngIf="cacheStats">
        <h4>Cache Statistics</h4>
        <p><strong>Cache Size:</strong> {{ cacheStats.size }} entries</p>
        <p><strong>Cached Keys:</strong> {{ cacheStats.keys.join(', ') }}</p>
        
        <div class="cache-entries" *ngIf="cacheStats.size > 0">
          <h5>Cache Entries:</h5>
          <div class="cache-entry" *ngFor="let key of cacheStats.keys">
            <strong>{{ key }}:</strong>
            <span [class.stale]="cacheStats.entries[key].stale" 
                  [class.expired]="cacheStats.entries[key].expired">
              Age: {{ formatAge(cacheStats.entries[key].age) }}
              {{ cacheStats.entries[key].stale ? '(Stale)' : '(Fresh)' }}
              {{ cacheStats.entries[key].expired ? '(Expired)' : '' }}
            </span>
          </div>
        </div>
      </div>

      <div class="cache-actions">
        <button (click)="refreshCache()" class="btn btn-primary">
          Force Refresh Current Language
        </button>
        <button (click)="clearCurrentLanguageCache()" class="btn btn-warning">
          Clear Current Language Cache
        </button>
        <button (click)="clearAllCache()" class="btn btn-danger">
          Clear All Cache
        </button>
      </div>

      <div class="cache-info">
        <h4>Cache Configuration</h4>
        <p><strong>Max Age:</strong> 1 hour</p>
        <p><strong>Stale While Revalidate:</strong> 24 hours</p>
        <p><strong>Current Language:</strong> {{ currentLanguage }}</p>
      </div>
    </div>
  `,
    styles: [`
    .cache-demo {
      padding: 20px;
      border: 1px solid #ddd;
      border-radius: 8px;
      margin: 20px 0;
      background-color: #f9f9f9;
    }

    .cache-stats {
      margin: 15px 0;
      padding: 15px;
      background-color: white;
      border-radius: 5px;
    }

    .cache-entry {
      margin: 8px 0;
      padding: 5px;
      background-color: #f5f5f5;
      border-radius: 3px;
    }

    .stale {
      color: #ff9800;
      font-weight: bold;
    }

    .expired {
      color: #f44336;
      font-weight: bold;
    }

    .cache-actions {
      margin: 20px 0;
    }

    .btn {
      margin: 5px;
      padding: 10px 15px;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-size: 14px;
    }

    .btn-primary {
      background-color: #007bff;
      color: white;
    }

    .btn-warning {
      background-color: #ffc107;
      color: black;
    }

    .btn-danger {
      background-color: #dc3545;
      color: white;
    }

    .btn:hover {
      opacity: 0.8;
    }

    .cache-info {
      margin-top: 20px;
      padding: 15px;
      background-color: #e9ecef;
      border-radius: 5px;
    }
  `]
})
export class CacheDemoComponent implements OnInit {
    cacheStats: any = null;
    currentLanguage: string = '';

    constructor(private translationService: TranslationService) { }

    ngOnInit() {
        this.updateCacheStats();
        this.translationService.currentLanguage$.subscribe(lang => {
            this.currentLanguage = lang;
            this.updateCacheStats();
        });
    }

    updateCacheStats() {
        this.cacheStats = this.translationService.getCacheStats();
    }

    refreshCache() {
        this.translationService.forceRefresh().subscribe(() => {
            console.log('Cache refreshed successfully');
            this.updateCacheStats();
        });
    }

    clearCurrentLanguageCache() {
        this.translationService.clearCache(this.currentLanguage);
        this.updateCacheStats();
    }

    clearAllCache() {
        this.translationService.clearCache();
        this.updateCacheStats();
    }

    formatAge(milliseconds: number): string {
        const seconds = Math.floor(milliseconds / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);

        if (hours > 0) {
            return `${hours}h ${minutes % 60}m`;
        } else if (minutes > 0) {
            return `${minutes}m ${seconds % 60}s`;
        } else {
            return `${seconds}s`;
        }
    }
}
