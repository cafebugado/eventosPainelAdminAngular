import { ESCAPE, hasModifierKey } from '@angular/cdk/keycodes';
import { inject } from '@angular/core';
import { AbstractControl, PristineChangeEvent } from '@angular/forms';
import { MatDialog, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { Observable, filter, map, merge, takeUntil } from 'rxjs';
import { ConfirmDialog, ConfirmDialogData } from './confirm-dialog';

export const DISCARD_MESSAGE = 'O que você digitou ainda não foi salvo e será perdido.';

/**
 * Pergunta antes de descartar o que foi digitado. Emite `true` para descartar.
 * Se ninguém espera mais a resposta (por exemplo, outra navegação tomou o lugar
 * desta), o aviso fecha sozinho em vez de ficar órfão na tela.
 */
export function confirmDiscard(dialog: MatDialog, message = DISCARD_MESSAGE): Observable<boolean> {
  return new Observable<boolean>((subscriber) => {
    const ref = dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: 'Descartar alterações?',
        message,
        confirmLabel: 'Descartar',
        cancelLabel: 'Continuar editando',
      },
    });
    const answer = ref
      .afterClosed()
      .pipe(map((discard) => discard === true))
      .subscribe(subscriber);
    return () => {
      answer.unsubscribe();
      if (ref.getState() === MatDialogState.OPEN) ref.close();
    };
  });
}

/**
 * Num diálogo com formulário, Esc e clique fora fecham direto só enquanto nada
 * foi digitado. Com texto, perguntam antes; durante o envio, não fazem nada.
 *
 * Chame no construtor do diálogo. Devolve a função que atualiza esse bloqueio:
 * chame-a sempre que o estado de envio mudar.
 */
export function protectDialogDraft(
  dialogRef: MatDialogRef<unknown>,
  form: AbstractControl,
  isSaving: () => boolean,
): () => void {
  const dialog = inject(MatDialog);
  const closed = dialogRef.afterClosed();
  let asking = false;

  const sync = () => {
    dialogRef.disableClose = isSaving() || form.dirty;
  };

  form.events
    .pipe(
      filter((event) => event instanceof PristineChangeEvent),
      takeUntil(closed),
    )
    .subscribe(sync);

  merge(
    dialogRef.backdropClick(),
    dialogRef
      .keydownEvents()
      .pipe(filter((event) => event.keyCode === ESCAPE && !hasModifierKey(event))),
  )
    .pipe(takeUntil(closed))
    .subscribe(() => {
      // Sem texto, o próprio diálogo já fechou; durante o envio, nada fecha.
      if (!dialogRef.disableClose || isSaving() || asking) return;
      asking = true;
      confirmDiscard(dialog).subscribe((discard) => {
        asking = false;
        if (discard) dialogRef.close();
      });
    });

  return sync;
}
