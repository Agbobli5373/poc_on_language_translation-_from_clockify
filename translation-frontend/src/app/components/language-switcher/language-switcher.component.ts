import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslationService } from '../../services/translation.service';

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
export class LanguageSwitcherComponent implements OnInit {
  currentLanguage = 'en';
  isLoading = false;

  languages: Language[] = [
    { code: 'en', name: 'English', flag: '🇺🇸' },
    { code: 'es', name: 'Español', flag: '🇪🇸' },
    { code: 'fr', name: 'Français', flag: '🇫🇷' },
    { code: 'de', name: 'Deutsch', flag: '🇩🇪' }
  ];

  constructor(private translationService: TranslationService) { }

  ngOnInit(): void {
    // Subscribe to current language changes
    this.translationService.currentLanguage$.subscribe(
      language => this.currentLanguage = language
    );

    // Subscribe to loading state
    this.translationService.loading$.subscribe(
      loading => this.isLoading = loading
    );
  }

  switchLanguage(languageCode: string): void {
    if (languageCode !== this.currentLanguage && !this.isLoading) {
      this.translationService.switchLanguage(languageCode).subscribe({
        next: (translations) => {
          console.log(`Switched to ${languageCode}`, translations);
        },
        error: (error) => {
          console.error('Error switching language:', error);
        }
      });
    }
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
