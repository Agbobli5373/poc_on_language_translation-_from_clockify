import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslationService } from '../../services/translation.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

interface Language {
  code: string;
  name: string;
  flag: string;
}

@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './language-switcher.component.html',
  styleUrl: './language-switcher.component.scss'
})
export class LanguageSwitcherComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  currentLanguage = 'en';
  isLoading = false;
  dropdownOpen = false;

  languages: Language[] = [
    { code: 'en', name: 'English', flag: '🇺🇸' },
    { code: 'es', name: 'Español', flag: '🇪🇸' },
    { code: 'fr', name: 'Français', flag: '🇫🇷' },
    { code: 'de', name: 'Deutsch', flag: '🇩🇪' }
  ];

  constructor(private translationService: TranslationService) { }

  ngOnInit(): void {
    // Subscribe to current language changes
    this.translationService.currentLanguage$
      .pipe(takeUntil(this.destroy$))
      .subscribe(language => this.currentLanguage = language);

    // Subscribe to loading state
    this.translationService.loading$
      .pipe(takeUntil(this.destroy$))
      .subscribe(loading => this.isLoading = loading);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.language-switcher')) {
      this.dropdownOpen = false;
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.dropdownOpen = false;
  }

  toggleDropdown(): void {
    if (!this.isLoading) {
      this.dropdownOpen = !this.dropdownOpen;
    }
  }

  closeDropdown(): void {
    this.dropdownOpen = false;
  }

  selectLanguage(languageCode: string): void {
    if (languageCode !== this.currentLanguage && !this.isLoading) {
      this.closeDropdown();
      this.switchLanguage(languageCode);
    }
  }

  switchLanguage(languageCode: string): void {
    this.translationService.switchLanguage(languageCode).subscribe({
      next: (translations) => {
        console.log(`Switched to ${languageCode}`, translations);
      },
      error: (error) => {
        console.error('Error switching language:', error);
      }
    });
  }

  getCurrentLanguageName(): string {
    const language = this.languages.find(lang => lang.code === this.currentLanguage);
    return language ? language.name : 'English';
  }

  getCurrentLanguageFlag(): string {
    const language = this.languages.find(lang => lang.code === this.currentLanguage);
    return language ? language.flag : '🇺🇸';
  }
}
