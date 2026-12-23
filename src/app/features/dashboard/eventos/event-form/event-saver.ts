import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, tap, throwError } from 'rxjs';
import { formatApiErrorDetail } from '../../../../core/http/api-error-message';
import { EventoCreate, EventoRead, EventoUpdate } from '../../../../core/models/evento.model';
import { AuthService } from '../../../../core/services/auth.service';
import { EventService } from '../../../../core/services/event.service';
import { TagService } from '../../../../core/services/tag.service';

/** Como gravar os campos do evento antes das tags e da imagem. */
export type EventSaveTarget =
  | { kind: 'create'; data: EventoCreate }
  | { kind: 'update'; id: string; data: EventoUpdate }
  /** Evento já gravado numa tentativa anterior e sem campos novos: só completa tags e imagem. */
  | { kind: 'existing'; event: EventoRead };

export type EventImageAction =
  { kind: 'upload'; file: File } | { kind: 'remove' } | { kind: 'keep' };

export interface EventSaveRequest {
  target: EventSaveTarget;
  tagIds: string[];
  image: EventImageAction;
  /**
   * Chamado assim que os campos do evento são gravados, antes das tags e da imagem:
   * qualquer falha depois disso deve completar este evento, não criar outro.
   */
  onSaved?: (saved: EventoRead) => void;
}

export type EventSaveResult =
  | { kind: 'saved'; event: EventoRead }
  /** O evento foi gravado, mas tags ou imagem não. */
  | {
      kind: 'partial';
      event: EventoRead;
      /** Resposta da etapa de imagem que deu certo, se houve uma. */
      image: EventoRead | null;
      /** O que faltou, como "salvar as tags e enviar a imagem". */
      missing: string;
      /** Motivo da API, sem ponto final, ou vazio. */
      reason: string;
    }
  /** A API respondeu 409: já existe um evento com este nome. */
  | { kind: 'duplicateName' }
  /** A sessão expirou: o interceptor já avisou e deslogou. */
  | { kind: 'sessionEnded' }
  | { kind: 'error'; message: string };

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

/**
 * Grava um evento na API: os campos, depois as tags e a imagem.
 * Nunca termina em erro: toda falha vira um dos resultados de `EventSaveResult`.
 */
@Injectable({ providedIn: 'root' })
export class EventSaver {
  private readonly eventService = inject(EventService);
  private readonly tagService = inject(TagService);
  private readonly authService = inject(AuthService);

  save(request: EventSaveRequest): Observable<EventSaveResult> {
    const { target, tagIds, image, onSaved } = request;

    return this.saveFields(target).pipe(
      tap((saved) => onSaved?.(saved)),
      switchMap((saved) =>
        forkJoin({
          saved: of(saved),
          tags: this.step('tags', this.tagService.setEventTags(saved.id, tagIds)),
          image:
            image.kind === 'upload'
              ? this.step('image', this.eventService.uploadEventImage(saved.id, image.file))
              : image.kind === 'remove'
                ? this.step('imageRemoval', this.eventService.deleteEventImage(saved.id))
                : of({ value: null, failure: null }),
        }),
      ),
      map(({ saved, tags, image }): EventSaveResult => {
        const failures = [tags.failure, image.failure].filter((f): f is SaveStepFailure => !!f);
        if (!failures.length) return { kind: 'saved', event: saved };

        const detail = failures
          .map((f) => (f.error as { error?: { detail?: unknown } })?.error?.detail)
          .find((d) => d !== undefined);
        return {
          kind: 'partial',
          event: saved,
          image: image.value,
          missing: failures.map((f) => SAVE_STEP_LABELS[f.step]).join(' e '),
          reason: formatApiErrorDetail(detail, '').replace(/\.$/, ''),
        };
      }),
      catchError((error) => of(this.failure(error))),
    );
  }

  private saveFields(target: EventSaveTarget): Observable<EventoRead> {
    switch (target.kind) {
      case 'create':
        return this.eventService.createEvent(target.data);
      case 'update':
        return this.eventService.updateEvent(target.id, target.data);
      case 'existing':
        return of(target.event);
    }
  }

  /** Executa uma etapa depois de gravar o evento sem interromper as outras. */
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

  private failure(error: unknown): EventSaveResult {
    const response = error as { status?: number; error?: { detail?: unknown } } | null;
    // Só a gravação dos campos chega aqui com 409: tags e imagem viram salvamento parcial.
    if (response?.status === 409) return { kind: 'duplicateName' };
    if (this.sessionEnded(error)) return { kind: 'sessionEnded' };
    return {
      kind: 'error',
      message: formatApiErrorDetail(response?.error?.detail, 'Erro ao salvar evento'),
    };
  }

  /** 401 de sessão expirada: o interceptor já avisou e deslogou, nada a acrescentar. */
  private sessionEnded(error: unknown): boolean {
    return (error as { status?: number })?.status === 401 && !this.authService.isAuthenticated();
  }
}
