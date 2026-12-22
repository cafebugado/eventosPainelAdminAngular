import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AbstractControl } from '@angular/forms';
import { MatDialog, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { Subject, of } from 'rxjs';
import { confirmDiscard } from './confirm-discard';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { CommunityFormDialog } from '../../../features/dashboard/communities/community-form-dialog/community-form-dialog';
import { ContributorFormDialog } from '../../../features/dashboard/contributors/contributor-form-dialog/contributor-form-dialog';
import { RejectEventDialog } from '../../../features/dashboard/eventos/event-review/reject-event-dialog/reject-event-dialog';
import { AlbumFormDialog } from '../../../features/dashboard/gallery/album-form-dialog/album-form-dialog';

/**
 * Diálogos com formulário: Esc ou clique fora, com algo digitado, perguntam antes
 * de descartar. Sem nada digitado, fecham como antes.
 */
const DIALOGS: [string, Type<unknown>, unknown][] = [
  ['comunidade', CommunityFormDialog, {}],
  ['álbum', AlbumFormDialog, {}],
  ['contribuinte', ContributorFormDialog, {}],
  ['recusa de evento', RejectEventDialog, { eventId: 'e-1' }],
];

describe.each(DIALOGS)('diálogo de %s', (_name, component, data) => {
  let dialog: MatDialog;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    dialog = TestBed.inject(MatDialog);
  });

  afterEach(() => dialog.closeAll());

  const overlay = () => document.querySelector('.cdk-overlay-container') as HTMLElement;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  function pressEscape(): void {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(event, 'keyCode', { value: 27 });
    document.body.dispatchEvent(event);
  }

  function clickOutside(): void {
    const backdrops = overlay().querySelectorAll<HTMLElement>('.cdk-overlay-backdrop');
    backdrops[backdrops.length - 1].click();
  }

  /** Digita no primeiro campo de texto; sem campo de texto, muda o formulário como a pessoa faria. */
  function typeSomething(ref: MatDialogRef<unknown>): void {
    const field = overlay().querySelector<HTMLInputElement | HTMLTextAreaElement>(
      'mat-dialog-container input, mat-dialog-container textarea',
    );
    if (field) {
      field.value = 'Texto que a pessoa digitou';
      field.dispatchEvent(new Event('input'));
      return;
    }
    const form = (ref.componentInstance as { form: AbstractControl }).form;
    form.markAsDirty();
  }

  function button(label: string): HTMLButtonElement {
    const found = Array.from(overlay().querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === label,
    );
    if (!found) throw new Error(`Botão "${label}" não encontrado`);
    return found;
  }

  it('sem nada digitado, Esc fecha como antes', async () => {
    const ref = dialog.open(component, { data });
    await settle();

    pressEscape();
    await settle();

    expect(ref.getState()).not.toBe(MatDialogState.OPEN);
  });

  it('com texto digitado, Esc pergunta; "Continuar editando" mantém o texto e "Descartar" fecha', async () => {
    const ref = dialog.open(component, { data });
    await settle();
    typeSomething(ref);

    pressEscape();
    await settle();

    expect(ref.getState()).toBe(MatDialogState.OPEN);
    expect(dialog.openDialogs.length).toBe(2);
    expect(overlay().textContent).toContain('Descartar');

    button('Continuar editando').click();
    await settle();
    expect(ref.getState()).toBe(MatDialogState.OPEN);
    expect(dialog.openDialogs.length).toBe(1);

    clickOutside();
    await settle();
    expect(ref.getState()).toBe(MatDialogState.OPEN);

    button('Descartar').click();
    await settle();
    expect(ref.getState()).not.toBe(MatDialogState.OPEN);
  });
});

describe('confirmDiscard', () => {
  function setup(answer: boolean | undefined) {
    const open = vi.fn(() => ({
      afterClosed: () => of(answer),
      close: vi.fn(),
      getState: () => MatDialogState.CLOSED,
    }));
    return { dialog: { open } as unknown as MatDialog, open };
  }

  it('pergunta com "Continuar editando" e "Descartar" e o texto da tela', () => {
    const { dialog, open } = setup(false);
    let result: boolean | undefined;
    confirmDiscard(dialog, 'O evento ainda não foi salvo.').subscribe((r) => (result = r));

    expect(result).toBe(false);
    const config = (open.mock.calls[0] as unknown[])[1] as { data: Record<string, string> };
    expect(config.data).toEqual({
      title: 'Descartar alterações?',
      message: 'O evento ainda não foi salvo.',
      confirmLabel: 'Descartar',
      cancelLabel: 'Continuar editando',
    });
  });

  it('se ninguém espera mais a resposta (a navegação foi trocada por outra), o aviso fecha', () => {
    const close = vi.fn();
    const open = vi.fn(() => ({
      afterClosed: () => new Subject<boolean>(),
      close,
      getState: () => MatDialogState.OPEN,
    }));
    const subscription = confirmDiscard({ open } as unknown as MatDialog).subscribe();

    subscription.unsubscribe();

    expect(close).toHaveBeenCalled();
  });

  it('só "Descartar" deixa sair; fechar o aviso com Esc fica', () => {
    const results: boolean[] = [];
    confirmDiscard(setup(true).dialog).subscribe((r) => results.push(r));
    confirmDiscard(setup(undefined).dialog).subscribe((r) => results.push(r));
    expect(results).toEqual([true, false]);
  });
});
