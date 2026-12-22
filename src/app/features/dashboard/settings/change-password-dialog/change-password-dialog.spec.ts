import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../shared/services/notification.service';
import { ChangePasswordDialog } from './change-password-dialog';

describe('ChangePasswordDialog', () => {
  it('durante o envio, o botão de salvar continua com nome para o leitor de tela', () => {
    TestBed.configureTestingModule({
      imports: [ChangePasswordDialog],
      providers: [
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: AuthService, useValue: {} },
        { provide: NotificationService, useValue: { showNotification: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ChangePasswordDialog);
    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();

    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll('button');
    const save = buttons[buttons.length - 1];
    expect(save.textContent?.trim()).toBe('Atualizando...');
    // Spinner dentro de botão não pode contar como controle aninhado (progressbar).
    expect(save.querySelector('mat-spinner')?.getAttribute('role')).toBe('presentation');
  });
});
