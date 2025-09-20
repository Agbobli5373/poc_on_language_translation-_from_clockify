import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil, debounceTime, distinctUntilChanged } from 'rxjs/operators';
import {
  TranslationManagementService,
  TranslationEntry,
  CreateTranslationRequest,
  TranslationResponse
} from '../../services/translation-management.service';

interface Toast {
  id: number;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
}

@Component({
  selector: 'app-translation-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './translation-dashboard.component.html',
  styleUrl: './translation-dashboard.component.scss'
})
export class TranslationDashboardComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();
  private toastCounter = 0;

  // Data
  translations: TranslationEntry[] = [];
  supportedLanguages: string[] = ['en', 'es', 'fr', 'de'];
  totalTranslations = 0;

  // UI State
  isLoading = false;
  loadingMessage = 'Loading translations...';
  searchQuery = '';
  selectedLanguage = '';

  // Pagination
  currentPage = 1;
  pageSize = 50;
  totalPages = 0;

  // Sorting
  sortColumn = 'key';
  sortDirection: 'asc' | 'desc' = 'asc';

  // Selection
  selectedTranslations: TranslationEntry[] = [];

  // Modals
  showModal = false;
  editingTranslation: TranslationEntry | null = null;
  currentTranslation: CreateTranslationRequest = {
    language: '',
    key: '',
    value: '',
    namespace: 'translation'
  };
  isSaving = false;

  // Confirmation Modal
  showConfirmModal = false;
  confirmTitle = '';
  confirmMessage = '';
  confirmCallback: (() => void) | null = null;
  isConfirming = false;

  // Import/Export
  showImportExport = false;
  exportLanguage = '';
  exportFormat: 'nested' | 'flat' = 'nested';
  importLanguage = '';
  selectedFile: File | null = null;
  overwriteExisting = false;

  // Toast notifications
  toasts: Toast[] = [];

  // Language mapping
  private languageNames: { [key: string]: string } = {
    'en': 'English',
    'es': 'Español',
    'fr': 'Français',
    'de': 'Deutsch'
  };

  private languageFlags: { [key: string]: string } = {
    'en': '🇺🇸',
    'es': '🇪🇸',
    'fr': '🇫🇷',
    'de': '🇩🇪'
  };

  constructor(
    private translationManagementService: TranslationManagementService
  ) { }

  ngOnInit(): void {
    this.initializeComponent();
    this.setupSearchDebounce();
    this.subscribeToTranslationUpdates();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initializeComponent(): void {
    this.loadTranslations();
  }

  private setupSearchDebounce(): void {
    this.searchSubject.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.currentPage = 1;
      this.loadTranslations();
    });
  }

  private subscribeToTranslationUpdates(): void {
    this.translationManagementService.translationsUpdated$
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.loadTranslations();
      });
  }

  // Data Loading
  loadTranslations(): void {
    this.isLoading = true;
    this.loadingMessage = 'Loading translations...';

    const options = {
      language: this.selectedLanguage || undefined,
      search: this.searchQuery || undefined,
      limit: this.pageSize,
      offset: (this.currentPage - 1) * this.pageSize
    };

    this.translationManagementService.getAllTranslations(options)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: TranslationResponse) => {
          this.translations = response.translations || [];
          this.totalTranslations = response.pagination?.total || 0;
          this.totalPages = Math.ceil(this.totalTranslations / this.pageSize);
          this.supportedLanguages = response.metadata?.supportedLanguages || this.supportedLanguages;
          this.isLoading = false;
        },
        error: (error) => {
          this.showToast('error', `Failed to load translations: ${error.message}`);
          this.isLoading = false;
          this.translations = [];
        }
      });
  }

  // Search and Filtering
  onSearchChange(): void {
    this.searchSubject.next(this.searchQuery);
  }

  onLanguageChange(): void {
    this.currentPage = 1;
    this.loadTranslations();
  }

  // CRUD Operations
  openAddModal(): void {
    this.editingTranslation = null;
    this.currentTranslation = {
      language: this.selectedLanguage || '',
      key: '',
      value: '',
      namespace: 'translation'
    };
    this.showModal = true;
  }

  editTranslation(translation: TranslationEntry): void {
    this.editingTranslation = translation;
    this.currentTranslation = {
      language: translation.language,
      key: translation.key,
      value: translation.value,
      namespace: translation.namespace || 'translation'
    };
    this.showModal = true;
  }

  saveTranslation(): void {
    if (!this.currentTranslation.language || !this.currentTranslation.key || !this.currentTranslation.value) {
      this.showToast('error', 'Please fill in all required fields');
      return;
    }

    // Validate key
    const keyValidation = this.translationManagementService.validateTranslationKey(this.currentTranslation.key);
    if (!keyValidation.valid) {
      this.showToast('error', keyValidation.error || 'Invalid translation key');
      return;
    }

    // Validate value
    const valueValidation = this.translationManagementService.validateTranslationValue(this.currentTranslation.value);
    if (!valueValidation.valid) {
      this.showToast('error', valueValidation.error || 'Invalid translation value');
      return;
    }

    this.isSaving = true;

    this.translationManagementService.createOrUpdateTranslation(this.currentTranslation)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const action = this.editingTranslation ? 'updated' : 'created';
          this.showToast('success', `Translation ${action} successfully`);
          this.closeModal();
          this.loadTranslations();
        },
        error: (error) => {
          this.showToast('error', `Failed to save translation: ${error.message}`);
        },
        complete: () => {
          this.isSaving = false;
        }
      });
  }

  deleteTranslation(translation: TranslationEntry): void {
    this.confirmTitle = 'Delete Translation';
    this.confirmMessage = `Are you sure you want to delete the translation for key "${translation.key}" in ${this.getLanguageName(translation.language)}?`;
    this.confirmCallback = () => {
      this.performDelete(translation);
    };
    this.showConfirmModal = true;
  }

  private performDelete(translation: TranslationEntry): void {
    this.isConfirming = true;

    this.translationManagementService.deleteTranslation(
      translation.language,
      translation.key,
      translation.namespace || 'translation'
    )
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.showToast('success', 'Translation deleted successfully');
          this.closeConfirmModal();
          this.loadTranslations();
        },
        error: (error) => {
          this.showToast('error', `Failed to delete translation: ${error.message}`);
          this.isConfirming = false;
        }
      });
  }

  // Cache Management
  refreshCache(): void {
    this.isLoading = true;
    this.loadingMessage = 'Refreshing translation cache...';

    this.translationManagementService.refreshCache()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.showToast('success', 'Translation cache refreshed successfully');
          this.loadTranslations();
        },
        error: (error) => {
          this.showToast('error', `Failed to refresh cache: ${error.message}`);
          this.isLoading = false;
        }
      });
  }

  // Modal Management
  closeModal(): void {
    this.showModal = false;
    this.editingTranslation = null;
    this.isSaving = false;
  }

  closeConfirmModal(): void {
    this.showConfirmModal = false;
    this.confirmCallback = null;
    this.isConfirming = false;
  }

  confirmAction(): void {
    if (this.confirmCallback) {
      this.confirmCallback();
    }
  }

  // Utility Methods
  getLanguageName(code: string): string {
    return this.languageNames[code] || code.toUpperCase();
  }

  getLanguageFlag(code: string): string {
    return this.languageFlags[code] || '🏳️';
  }

  trackByTranslation(index: number, item: TranslationEntry): string {
    return `${item.language}-${item.key}`;
  }

  trackByToast(index: number, item: Toast): number {
    return item.id;
  }

  // Toast Notifications
  showToast(type: Toast['type'], message: string): void {
    const toast: Toast = {
      id: ++this.toastCounter,
      type,
      message
    };

    this.toasts.push(toast);

    // Auto remove after 5 seconds
    setTimeout(() => {
      this.removeToast(toast);
    }, 5000);
  }

  removeToast(toast: Toast): void {
    const index = this.toasts.indexOf(toast);
    if (index > -1) {
      this.toasts.splice(index, 1);
    }
  }

  getToastIcon(type: Toast['type']): string {
    switch (type) {
      case 'success': return '✅';
      case 'error': return '❌';
      case 'warning': return '⚠️';
      case 'info': return 'ℹ️';
      default: return 'ℹ️';
    }
  }

  // Pagination helpers
  getPageNumbers(): number[] {
    const pages: number[] = [];
    const maxPages = 7; // Show max 7 page numbers

    if (this.totalPages <= maxPages) {
      for (let i = 1; i <= this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Complex pagination logic for many pages
      const start = Math.max(1, this.currentPage - 3);
      const end = Math.min(this.totalPages, start + maxPages - 1);

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }
    }

    return pages;
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages && page !== this.currentPage) {
      this.currentPage = page;
      this.loadTranslations();
    }
  }

  // Selection Management (basic implementation for future bulk operations)
  toggleSelection(translation: TranslationEntry): void {
    const index = this.selectedTranslations.findIndex(t =>
      t.language === translation.language && t.key === translation.key
    );

    if (index > -1) {
      this.selectedTranslations.splice(index, 1);
    } else {
      this.selectedTranslations.push(translation);
    }
  }

  isSelected(translation: TranslationEntry): boolean {
    return this.selectedTranslations.some(t =>
      t.language === translation.language && t.key === translation.key
    );
  }

  get allSelected(): boolean {
    return this.translations.length > 0 && this.selectedTranslations.length === this.translations.length;
  }

  get someSelected(): boolean {
    return this.selectedTranslations.length > 0 && this.selectedTranslations.length < this.translations.length;
  }

  toggleSelectAll(event: any): void {
    if (event.target.checked) {
      this.selectedTranslations = [...this.translations];
    } else {
      this.selectedTranslations = [];
    }
  }

  clearSelection(): void {
    this.selectedTranslations = [];
  }

  // Math helper for template
  Math = Math;
}