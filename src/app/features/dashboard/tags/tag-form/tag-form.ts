import { Location } from '@angular/common';
import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, finalize } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PendingChanges, warnBeforeUnload } from '../../../../core/guards/unsaved-changes.guard';
import { TagService } from '../../../../core/services/tag.service';
import { confirmDiscard } from '../../../../shared/components/confirm-dialog/confirm-discard';
import { NotificationService } from '../../../../shared/services/notification.service';

const DEFAULT_COLOR = '#2563eb';

@Component({
  selector: 'app-tag-form',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './tag-form.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './tag-form.scss',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class TagForm implements OnInit, OnDestroy, PendingChanges {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly tagService = inject(TagService);
  private readonly notification = inject(NotificationService);
  private readonly dialog = inject(MatDialog);

  private readonly tagId = this.route.snapshot.paramMap.get('id');

  readonly isEdit = !!this.tagId;
  readonly loading = signal(this.isEdit);
  readonly saving = signal(false);
  readonly pageTitle = computed(() => (this.isEdit ? 'Editar tag' : 'Nova tag'));

  readonly form = this.fb.nonNullable.group({
    nome: ['', Validators.required],
    cor: [DEFAULT_COLOR, Validators.required],
  });

  /** Valores como a tela abriu: só há o que perder se algo mudou. */
  private initialValue = this.snapshot();
  /** Salva: sair da tela não pede mais confirmação. */
  private leaving = false;
  /** A pessoa já saiu da tela: um salvamento que termina depois não a puxa de volta. */
  private destroyed = false;

  ngOnInit(): void {
    if (!this.tagId) return;

    this.tagService
      .getTags()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (tags) => {
          const tag = tags.find((item) => item.id === this.tagId);

          if (!tag) {
            this.notification.showNotification('Tag não encontrada', 'error');
            this.navigateToList();
            return;
          }

          this.form.patchValue({
            nome: tag.nome,
            cor: tag.cor,
          });
          this.initialValue = this.snapshot();
        },
      });
  }

  onSubmit(): void {
    if (this.saving()) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const result = this.form.getRawValue();
    const request = this.tagId
      ? this.tagService.updateTag(this.tagId, result)
      : this.tagService.createTag(result);

    this.saving.set(true);

    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.notification.showNotification(
          this.isEdit ? 'Tag atualizada com sucesso' : 'Tag criada com sucesso',
          'success',
        );
        this.leaving = true;
        if (!this.destroyed) this.navigateToList();
      },
    });
  }

  onCancel(): void {
    this.navigateToList();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  hasUnsavedChanges(): boolean {
    return !this.leaving && (this.saving() || this.snapshot() !== this.initialValue);
  }

  unsavedChangesMessage(): string {
    if (this.saving()) {
      return 'A tag ainda está sendo salva. Espere terminar para saber se foi salva.';
    }
    return this.isEdit
      ? 'As alterações nesta tag ainda não foram salvas e serão perdidas.'
      : 'A nova tag ainda não foi salva. O que você preencheu será perdido.';
  }

  confirmLeave(): Observable<boolean> {
    return confirmDiscard(this.dialog, this.unsavedChangesMessage());
  }

  onBeforeUnload(event: BeforeUnloadEvent): void {
    warnBeforeUnload(event, this);
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
      return;
    }

    this.navigateToList();
  }

  private snapshot(): string {
    return JSON.stringify(this.form.getRawValue());
  }

  private navigateToList(): void {
    this.router.navigate(['/admin/dashboard/tags']);
  }
}
