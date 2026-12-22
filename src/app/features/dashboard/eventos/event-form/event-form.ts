import { Location } from '@angular/common';
import {
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
  OnDestroy,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  EMPTY,
  Observable,
  catchError,
  finalize,
  forkJoin,
  map,
  of,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AuthService } from '../../../../core/services/auth.service';
import { formatApiErrorDetail } from '../../../../core/http/api-error-message';
import {
  EventoRead,
  EventoStatus,
  EventoUpdate,
  EventoWithTags,
} from '../../../../core/models/evento.model';
import { TagRead } from '../../../../core/models/tag.model';
import { EventService } from '../../../../core/services/event.service';
import { RoleService } from '../../../../core/services/role.service';
import { TagService } from '../../../../core/services/tag.service';
import { PendingChanges, warnBeforeUnload } from '../../../../core/guards/unsaved-changes.guard';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { confirmDiscard } from '../../../../shared/components/confirm-dialog/confirm-discard';
import { LocationSelector } from '../../../../shared/components/location-selector/location-selector';
import { RichTextEditor } from '../../../../shared/components/rich-text-editor/rich-text-editor';
import { NotificationService } from '../../../../shared/services/notification.service';
import {
  formatDateToDisplay,
  formatDateToInput,
  getDayName,
  getPeriodoFromHorario,
} from '../../../../shared/utils/event-date.util';
import { validateImageFile } from '../../../../shared/utils/image-validators.util';
import { resizeImageFile } from '../../../../shared/utils/image-resize.util';
import { generateSlug } from '../../../../shared/utils/slug.util';
import { validateURL } from '../../../../shared/utils/url-validators.util';
import { LoadError } from '../../../../shared/components/load-error/load-error';

type SaveStep = 'tags' | 'image' | 'imageRemoval';

interface SaveStepFailure {
  step: SaveStep;
  error: unknown;
}

const SAVE_STEP_LABELS: Record<SaveStep, string> = {
  tags: 'salvar as tags',
  image: 'enviar a imagem',
  imageRemoval: 'remover a imagem',
};

@Component({
  selector: 'app-event-form',
  imports: [
    LoadError,
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTooltipModule,
    LocationSelector,
    RichTextEditor,
  ],
  templateUrl: './event-form.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './event-form.scss',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class EventForm implements OnInit, OnDestroy, PendingChanges {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly authService = inject(AuthService);
  private readonly eventService = inject(EventService);
  private readonly roleService = inject(RoleService);
  private readonly tagService = inject(TagService);
  private readonly dialog = inject(MatDialog);
  private readonly notification = inject(NotificationService);
  private readonly duplicateEventNameMessage = 'Já existe um evento cadastrado com este nome';

  @ViewChild('nomeInput') private nomeInput?: ElementRef<HTMLInputElement>;

  private readonly slugOrId = this.route.snapshot.paramMap.get('slug');
  readonly isEdit = !!this.slugOrId;
  private eventId: string | undefined;
  private initialEditState = '';

  readonly loading = signal(this.isEdit);
  readonly loadError = signal(false);
  readonly event = signal<EventoWithTags | undefined>(undefined);
  readonly availableTags = signal<TagRead[]>([]);
  readonly selectedTagIds = signal<string[]>([]);
  readonly imagePreview = signal<string | null>(null);
  readonly selectedImageFile = signal<File | undefined>(undefined);
  readonly imageRemoved = signal(false);
  readonly imageError = signal<string | null>(null);
  /** Arquivo escolhido ainda sendo lido e redimensionado; salvar espera por ele. */
  readonly imageProcessing = signal(false);
  /** Identifica a escolha mais recente: uma leitura antiga que termina depois é ignorada. */
  private imageSelection = 0;
  readonly saving = signal(false);
  readonly hasCreateInformation = signal(false);
  readonly hasEditChanges = signal(false);
  readonly duplicateNameBlocked = signal(false);

  /**
   * Evento criado nesta tela cujo salvamento ficou incompleto (tags ou imagem).
   * A próxima tentativa completa este mesmo evento em vez de criar outro.
   */
  private createdEvent?: EventoRead;
  /** O que faltou no último salvamento parcial (tags ou imagem), para o aviso ao sair. */
  private partialSaveMissing: string | null = null;
  /** Formulário como ficou no salvamento parcial: se mudar depois, há algo novo a perder. */
  private partialSaveDraft = '';
  /** Salvo ou excluído: sair da tela não pede mais confirmação. */
  private leaving = false;
  /** A pessoa já saiu da tela: um salvamento que termina depois não a puxa de volta. */
  private destroyed = false;
  private createdFieldsKey = '';

  readonly periodos = ['Matinal', 'Diurno', 'Vespertino', 'Noturno'] as const;
  readonly modalidades = ['Online', 'Presencial'] as const;
  private readonly defaultStatuses = [
    { value: 'rascunho', label: 'Rascunho' },
    { value: 'publicado', label: 'Publicado' },
    { value: 'arquivado', label: 'Arquivado' },
  ] as const;
  private readonly reviewStatuses = [
    ...this.defaultStatuses,
    { value: 'em_analise', label: 'Em análise' },
    { value: 'recusado', label: 'Recusado' },
  ] as const;
  readonly statuses = computed(() =>
    this.roleService.permissions().canReviewEvents ? this.reviewStatuses : this.defaultStatuses,
  );

  readonly pageTitle = computed(() => (this.isEdit ? 'Editar evento' : 'Novo evento'));
  readonly isParticipant = computed(() => this.roleService.role() === 'participante');
  readonly canChooseStatus = computed(() => !this.isParticipant());
  readonly formActionsDisabled = computed(
    () =>
      this.saving() ||
      this.imageProcessing() ||
      this.duplicateNameBlocked() ||
      (this.isEdit ? !this.hasEditChanges() : !this.hasCreateInformation()),
  );
  readonly canDeleteEvent = computed(() => {
    const event = this.event();
    if (!this.isEdit || !event) return false;

    const permissions = this.roleService.permissions();
    if (!permissions.canDeleteEvents) return false;

    if (this.roleService.role() === 'moderador') {
      return event.created_by === this.authService.currentUser()?.id;
    }

    return true;
  });
  minDate = new Date(new Date().setHours(0, 0, 0, 0));
  /**
   * Data com que o evento foi carregado na edição. Evento que já aconteceu
   * continua editável enquanto a data não muda; só uma nova data passada é barrada.
   */
  private originalDateKey = '';

  readonly form = this.fb.nonNullable.group({
    nome: ['', Validators.required],
    descricao: [''],
    data_evento: this.fb.control<Date | null>(null, [
      Validators.required,
      (control) => this.pastDateValidator(control),
    ]),
    dia_semana: [''],
    horario: ['', Validators.required],
    periodo: [null as (typeof this.periodos)[number] | null],
    link: ['', [Validators.required, this.urlValidator]],
    imagemUrl: [''],
    modalidade: ['Online' as string],
    endereco: [''],
    cidade: [''],
    estado: [''],
    status: ['publicado' as EventoStatus, Validators.required],
  });

  ngOnInit(): void {
    this.tagService
      .getTags()
      .subscribe((tags) =>
        this.availableTags.set([...tags].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))),
      );

    if (this.slugOrId) {
      this.loadEvent(this.slugOrId);
    }

    this.form.valueChanges.subscribe(() => this.updateFormActionsState());

    this.form.controls.nome.valueChanges.subscribe(() => {
      if (!this.duplicateNameBlocked()) return;

      this.duplicateNameBlocked.set(false);
      this.clearDuplicateNameError();
      this.updateFormActionsState();
    });

    this.form.controls.data_evento.valueChanges.subscribe((value) => {
      this.form.controls.dia_semana.setValue(getDayName(value));
    });

    this.form.controls.horario.valueChanges.subscribe((value) => {
      const periodo = getPeriodoFromHorario(value);
      if (periodo) {
        this.form.controls.periodo.setValue(periodo);
      }
    });

    this.form.controls.imagemUrl.valueChanges.subscribe((value) => {
      const imageUrl = value.trim();

      if (imageUrl) {
        this.cancelImageProcessing();
        this.selectedImageFile.set(undefined);
        this.imageRemoved.set(false);
        this.imageError.set(null);
      }

      this.imagePreview.set(imageUrl && validateURL(imageUrl) ? imageUrl : null);
      this.updateFormActionsState();
    });
  }

  retryLoad(): void {
    if (this.slugOrId) this.loadEvent(this.slugOrId);
  }

  private loadEvent(slugOrId: string): void {
    this.loading.set(true);
    this.loadError.set(false);
    const failed = () => {
      this.loading.set(false);
      this.loadError.set(true);
    };

    this.eventService.getEventBySlugOrId(slugOrId).subscribe({
      error: failed,
      next: (event) => {
        this.eventId = event.id;
        const originalDate = formatDateToInput(event.data_evento);
        this.originalDateKey = this.getDateKey(originalDate);
        if (originalDate && originalDate < this.minDate) this.minDate = originalDate;

        this.tagService.getEventTags(event.id).subscribe({
          error: failed,
          next: (tags) => {
            const eventWithTags: EventoWithTags = { ...event, tags };
            this.event.set(eventWithTags);
            this.selectedTagIds.set(tags.map((t) => t.id));
            this.imagePreview.set(event.imagem ?? null);
            this.imageRemoved.set(false);
            this.patchForm(eventWithTags);
            this.initialEditState = this.getComparableFormState();
            this.updateFormActionsState();
            this.loading.set(false);
          },
        });
      },
    });
  }

  private patchForm(event: EventoWithTags): void {
    this.form.patchValue({
      nome: event.nome,
      descricao: event.descricao ?? '',
      data_evento: formatDateToInput(event.data_evento),
      dia_semana: event.dia_semana,
      horario: event.horario,
      periodo: event.periodo ?? null,
      link: event.link,
      imagemUrl: event.imagem ?? '',
      modalidade: event.modalidade ?? 'Online',
      endereco: event.endereco ?? '',
      cidade: event.cidade ?? '',
      estado: event.estado ?? '',
      status: event.status,
    });
  }

  private updateCreateInformationState(): void {
    const value = this.form.getRawValue();
    this.hasCreateInformation.set(
      !!(
        value.nome.trim() ||
        value.descricao.trim() ||
        value.data_evento ||
        value.horario.trim() ||
        value.periodo ||
        value.link.trim() ||
        value.imagemUrl.trim() ||
        value.modalidade !== 'Online' ||
        value.status !== 'publicado' ||
        value.endereco.trim() ||
        value.cidade.trim() ||
        value.estado.trim() ||
        this.selectedTagIds().length ||
        this.selectedImageFile()
      ),
    );
  }

  private updateEditChangesState(): void {
    this.hasEditChanges.set(
      !!this.initialEditState && this.getComparableFormState() !== this.initialEditState,
    );
  }

  private updateFormActionsState(): void {
    if (this.isEdit) {
      this.updateEditChangesState();
      return;
    }

    this.updateCreateInformationState();
  }

  private getComparableFormState(): string {
    const value = this.form.getRawValue();

    return JSON.stringify({
      nome: value.nome.trim(),
      descricao: value.descricao.trim(),
      data_evento: this.getDateKey(value.data_evento),
      horario: value.horario.trim(),
      periodo: value.periodo ?? '',
      link: value.link.trim(),
      imagemUrl: value.imagemUrl.trim(),
      modalidade: value.modalidade,
      endereco: value.endereco.trim(),
      cidade: value.cidade.trim(),
      estado: value.estado.trim(),
      status: value.status,
      tagIds: [...this.selectedTagIds()].sort(),
      hasSelectedImageFile: !!this.selectedImageFile(),
    });
  }

  private getDateKey(value: Date | null): string {
    if (!value) return '';

    const year = value.getFullYear();
    const month = `${value.getMonth() + 1}`.padStart(2, '0');
    const day = `${value.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private urlValidator(control: { value: string }) {
    if (!control.value) return null;
    return validateURL(control.value) ? null : { url: true };
  }

  private pastDateValidator(control: { value: Date | null }): ValidationErrors | null {
    if (!control.value) return null;
    if (this.originalDateKey && this.getDateKey(control.value) === this.originalDateKey)
      return null;
    const today = new Date(new Date().setHours(0, 0, 0, 0));
    return control.value < today ? { pastDate: true } : null;
  }

  private setDuplicateNameError(showNotification = true): void {
    const control = this.form.controls.nome;
    control.setErrors({ ...(control.errors ?? {}), duplicateName: true });
    control.markAsTouched();
    this.duplicateNameBlocked.set(true);
    this.scrollToNameField();

    if (showNotification) {
      this.notification.showNotification(this.duplicateEventNameMessage, 'error', {
        horizontalPosition: 'end',
        verticalPosition: 'bottom',
      });
    }
  }

  private clearDuplicateNameError(): void {
    const control = this.form.controls.nome;
    const errors = control.errors;
    if (!errors?.['duplicateName']) return;

    const updatedErrors = { ...errors };
    delete updatedErrors['duplicateName'];
    control.setErrors(Object.keys(updatedErrors).length ? updatedErrors : null);
  }

  private scrollToNameField(): void {
    requestAnimationFrame(() => {
      const element = this.nomeInput?.nativeElement;
      if (!element) return;

      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      element.focus({ preventScroll: true });
    });
  }

  get isPresencial(): boolean {
    return this.form.controls.modalidade.value === 'Presencial';
  }

  onTagsSelectionChange(tagIds: string[]): void {
    if (tagIds.length > 3) {
      this.notification.showNotification('Selecione no máximo 3 tags', 'error');
      return;
    }
    this.selectedTagIds.set(tagIds);
    this.updateFormActionsState();
  }

  isTagOptionDisabled(tagId: string): boolean {
    return !this.selectedTagIds().includes(tagId) && this.selectedTagIds().length >= 3;
  }

  onImageFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Esvazia o campo para que escolher o mesmo arquivo de novo dispare change.
    input.value = '';
    if (!file) return;

    const result = validateImageFile(file);
    if (!result.valid) {
      this.cancelImageProcessing();
      this.imageError.set(result.error ?? null);
      this.notification.showNotification(result.error ?? 'Imagem inválida', 'error');
      this.updateFormActionsState();
      return;
    }

    // A capa atual só é trocada quando a nova estiver pronta.
    const selection = ++this.imageSelection;
    this.imageError.set(null);
    this.imageProcessing.set(true);
    this.updateFormActionsState();

    resizeImageFile(file)
      .then(async (resized) => ({ resized, preview: await readAsDataUrl(resized) }))
      .then(({ resized, preview }) => {
        if (selection !== this.imageSelection) return;
        // Arquivo e prévia entram juntos: nada fica escolhido sem aparecer na tela.
        this.form.controls.imagemUrl.setValue('');
        this.imageRemoved.set(false);
        this.selectedImageFile.set(resized);
        this.imagePreview.set(preview);
      })
      .catch(() => {
        if (selection !== this.imageSelection) return;
        this.imageError.set(
          'Não foi possível ler esta imagem. Escolha um arquivo JPG, PNG ou WebP. A imagem atual foi mantida.',
        );
      })
      .finally(() => {
        if (selection !== this.imageSelection) return;
        this.imageProcessing.set(false);
        this.updateFormActionsState();
      });
  }

  /**
   * Descarta o arquivo em andamento, que ainda não foi aplicado:
   * a escolha seguinte (URL, remoção ou outro arquivo) vale.
   */
  private cancelImageProcessing(): void {
    this.imageSelection++;
    this.imageProcessing.set(false);
  }

  onRemoveImage(fileInput?: HTMLInputElement): void {
    this.cancelImageProcessing();
    this.selectedImageFile.set(undefined);
    this.imageRemoved.set(true);
    this.imageError.set(null);
    this.imagePreview.set(null);
    this.form.controls.imagemUrl.setValue('');

    if (fileInput) {
      fileInput.value = '';
    }

    this.updateFormActionsState();
  }

  onCancel(): void {
    this.router.navigate(['/admin/dashboard/eventos']);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  hasUnsavedChanges(): boolean {
    if (this.leaving) return false;
    if (this.saving() || this.createdEvent || this.imageProcessing()) return true;
    return this.isEdit ? this.hasEditChanges() : this.hasCreateInformation();
  }

  unsavedChangesMessage(): string {
    if (this.saving()) {
      return 'O evento ainda está sendo salvo. Espere terminar para saber se tudo foi salvo.';
    }
    if (this.partialSaveMissing && this.draftKey() === this.partialSaveDraft) {
      const what = this.isEdit
        ? 'As alterações do evento já foram salvas'
        : 'O evento já foi criado';
      return `${what}, mas não foi possível ${this.partialSaveMissing}. Se sair agora, ele fica assim.`;
    }
    if (this.createdEvent) {
      return 'O evento já foi criado, mas as últimas alterações ainda não foram salvas e serão perdidas.';
    }
    return this.isEdit
      ? 'As alterações neste evento ainda não foram salvas e serão perdidas.'
      : 'O novo evento ainda não foi salvo. O que você preencheu será perdido.';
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

    this.router.navigate(['/admin/dashboard/eventos']);
  }

  onDelete(): void {
    const event = this.event();
    const eventId = this.eventId;
    if (!event || !eventId || !this.canDeleteEvent()) return;

    const ref = this.dialog.open(ConfirmDialog, {
      data: {
        title: 'Excluir evento',
        message: `Tem certeza que deseja excluir o evento "${event.nome}"?`,
      },
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) return;

      this.eventService.deleteEvent(eventId).subscribe({
        next: () => {
          this.eventService.removeLocal(eventId);
          this.notification.showNotification('Evento excluído com sucesso', 'success');
          this.leaving = true;
          this.router.navigate(['/admin/dashboard/eventos']);
        },
        error: () => {
          this.notification.showNotification('Erro ao excluir evento', 'error');
        },
      });
    });
  }

  private buildPayload() {
    const value = this.form.getRawValue();
    return {
      nome: value.nome,
      descricao: value.descricao || null,
      data_evento: formatDateToDisplay(value.data_evento),
      horario: value.horario,
      dia_semana: value.dia_semana,
      periodo: value.periodo,
      link: value.link,
      imagem: this.selectedImageFile() ? null : value.imagemUrl || null,
      modalidade: value.modalidade,
      endereco: this.isPresencial ? value.endereco || null : null,
      cidade: this.isPresencial ? value.cidade || null : null,
      estado: this.isPresencial ? value.estado || null : null,
      status: this.isParticipant() ? 'em_analise' : value.status,
      slug: generateSlug(value.nome),
    };
  }

  onSubmit(): void {
    if (this.saving() || this.imageProcessing()) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    if (this.selectedTagIds().length === 0) {
      this.notification.showNotification('Selecione ao menos 1 tag', 'error');
      return;
    }

    const formData = this.buildPayload();
    const tagIds = this.selectedTagIds();
    const imageFile = this.selectedImageFile();
    const created = this.createdEvent;
    const eventId = this.eventId;
    const shouldDeleteImage = this.imageRemoved() && !!eventId && !imageFile;

    // Participante nao decide o status do evento: o backend define a transicao
    // (ex.: reenvio apos recusa) a partir do status atual, entao o campo nem e enviado.
    const { status: _status, ...updatePayload } = formData;
    const updateData: EventoUpdate = this.isParticipant() ? updatePayload : { ...formData };
    // A imagem removida sai pelo endpoint próprio, depois da atualização. Mandar
    // `imagem: null` antes faria o backend esquecer o arquivo sem apagá-lo, e uma
    // falha na atualização deixaria o evento sem imagem.
    if (shouldDeleteImage) delete updateData.imagem;
    // Data sem mudança não vai no PUT: o backend recusa data passada sempre que ela
    // é enviada, o que impediria editar um evento que já aconteceu.
    if (
      this.isEdit &&
      this.getDateKey(this.form.controls.data_evento.value) === this.originalDateKey
    ) {
      delete updateData.data_evento;
      delete updateData.dia_semana;
    }

    // Depois de uma criação incompleta, completa o mesmo evento; só atualiza os
    // campos se a pessoa mudou algo depois da criação.
    const createdChanged =
      !!created &&
      (this.fieldsKey(formData) !== this.createdFieldsKey ||
        (!imageFile && !shouldDeleteImage && formData.imagem !== (created.imagem ?? null)));
    const save$ = created
      ? !createdChanged
        ? of(created)
        : this.eventService.updateEvent(created.id, updateData)
      : eventId
        ? this.eventService.updateEvent(eventId, updateData)
        : this.eventService.createEvent(formData);

    this.saving.set(true);

    this.eventService
      .eventNameExists(formData.nome, eventId)
      .pipe(
        switchMap((exists) => {
          if (exists) {
            this.setDuplicateNameError();
            return EMPTY;
          }

          return save$.pipe(
            // Evento novo fica registrado já aqui: qualquer falha daqui em diante
            // deve completar este evento, não criar outro.
            tap((saved) => {
              if (this.isEdit) return;
              this.createdEvent = saved;
              this.eventId = saved.id;
              this.createdFieldsKey = this.fieldsKey(formData);
            }),
            switchMap((saved) =>
              forkJoin({
                saved: of(saved),
                tags: this.step('tags', this.tagService.setEventTags(saved.id, tagIds)),
                image: imageFile
                  ? this.step('image', this.eventService.uploadEventImage(saved.id, imageFile))
                  : shouldDeleteImage
                    ? this.step('imageRemoval', this.eventService.deleteEventImage(saved.id))
                    : of({ value: null, failure: null }),
              }),
            ),
          );
        }),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: ({ saved, tags, image }) => {
          const failures = [tags.failure, image.failure].filter((f): f is SaveStepFailure => !!f);
          if (failures.length) {
            this.handlePartialSave(image.value, failures);
            return;
          }

          this.notification.showNotification(
            this.isEdit
              ? this.isParticipant() && saved.status === 'em_analise'
                ? 'Evento atualizado e enviado para nova análise'
                : 'Evento atualizado com sucesso'
              : this.isParticipant()
                ? 'Evento enviado para análise'
                : 'Evento criado com sucesso',
            'success',
          );
          this.leaving = true;
          if (!this.destroyed) this.router.navigate(['/admin/dashboard/eventos']);
        },
        error: (error) => {
          if (error?.status === 409) {
            this.setDuplicateNameError();
            return;
          }
          if (this.sessionEnded(error)) return;

          this.notification.showNotification(
            formatApiErrorDetail(error?.error?.detail, 'Erro ao salvar evento'),
            'error',
          );
        },
      });
  }

  /** Executa uma etapa depois de salvar o evento sem interromper as outras. */
  private step<T>(
    name: SaveStep,
    source: Observable<T>,
  ): Observable<{ value: T | null; failure: SaveStepFailure | null }> {
    return source.pipe(
      map((value) => ({ value, failure: null })),
      catchError((error) =>
        this.sessionEnded(error)
          ? throwError(() => error)
          : of({ value: null, failure: { step: name, error } }),
      ),
    );
  }

  /** O evento foi salvo, mas tags ou imagem não: explica o que faltou e mantém a tela. */
  private handlePartialSave(image: EventoRead | null, failures: SaveStepFailure[]): void {
    if (!this.isEdit && image) this.createdEvent = image;

    // A etapa de imagem que deu certo não se repete na próxima tentativa.
    if (image && this.selectedImageFile()) {
      this.form.controls.imagemUrl.setValue(image.imagem ?? '');
    } else if (image && this.imageRemoved()) {
      this.imageRemoved.set(false);
    }

    const missing = failures.map((f) => SAVE_STEP_LABELS[f.step]).join(' e ');
    this.partialSaveMissing = missing;
    this.partialSaveDraft = this.draftKey();
    const detail = failures
      .map((f) => (f.error as { error?: { detail?: unknown } })?.error?.detail)
      .find((d) => d !== undefined);
    const reason = formatApiErrorDetail(detail, '').replace(/\.$/, '');
    const what = this.isEdit ? 'Evento atualizado' : 'Evento criado';
    this.notification.showNotification(
      `${what}, mas não foi possível ${missing}.${reason ? ` ${reason}.` : ''} ${
        this.destroyed
          ? `Abra "${this.form.controls.nome.value}" para concluir.`
          : 'Salve de novo para concluir.'
      }`,
      'error',
    );
  }

  /** 401 de sessão expirada: o interceptor já avisou e deslogou, nada a acrescentar. */
  private sessionEnded(error: unknown): boolean {
    return (error as { status?: number })?.status === 401 && !this.authService.isAuthenticated();
  }

  /** Tudo o que a pessoa pode mudar na tela, para comparar dois momentos. */
  private draftKey(): string {
    return JSON.stringify([
      this.form.getRawValue(),
      this.selectedTagIds(),
      this.selectedImageFile()?.name ?? null,
      this.imageRemoved(),
    ]);
  }

  /** Campos do evento, sem a imagem, para saber se mudaram depois da criação. */
  private fieldsKey(formData: ReturnType<EventForm['buildPayload']>): string {
    const { imagem: _imagem, ...fields } = formData;
    return JSON.stringify(fields);
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
