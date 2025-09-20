import { TestBed } from '@angular/core/testing';

import { TranslationManagementService } from './translation-management.service';

describe('TranslationManagementService', () => {
  let service: TranslationManagementService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(TranslationManagementService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
