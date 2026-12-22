import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, of } from 'rxjs';
import { EventoRead, EventoStatus } from '../../../core/models/evento.model';
import { Role } from '../../../core/models/user.model';
import { AuthService } from '../../../core/services/auth.service';
import { EventService } from '../../../core/services/event.service';
import { TagService } from '../../../core/services/tag.service';
import { EventForm } from './event-form/event-form';
import { Eventos } from './eventos';

const ME = 'u-1';
const OTHER = 'u-2';

const event = (status: EventoStatus, createdBy = OTHER) =>
  ({
    id: `e-${status}-${createdBy}`,
    slug: `evento-${status}`,
    nome: `Evento ${status}`,
    data_evento: '10/01/2099',
    horario: '19:00',
    dia_semana: 'Sábado',
    link: 'https://exemplo.test',
    status,
    created_by: createdBy,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
  }) as EventoRead;

function configure(role: Role, slug?: string) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      provideNativeDateAdapter(),
      {
        provide: AuthService,
        useValue: {
          currentUser: signal({ id: ME, email: 'pessoa@exemplo.test', role }),
          isAuthenticated: signal(true),
        },
      },
      ...(slug
        ? [
            {
              provide: ActivatedRoute,
              useValue: { snapshot: { paramMap: convertToParamMap({ slug }) } },
            },
          ]
        : []),
    ],
  });
}

/** Ações que a listagem oferece para um evento, conforme o papel de quem vê. */
function actions(role: Role, ev: EventoRead) {
  configure(role);
  const events = TestBed.inject(EventService);
  vi.spyOn(events, 'getEventsPage').mockReturnValue(NEVER);
  const fixture = TestBed.createComponent(Eventos);
  events.pagedEvents.set([ev]);
  const row = fixture.componentInstance.paginatedRows()[0];
  return { edit: row.canEdit, publish: row.canPublish, review: row.canReview };
}

describe('regras de evento na listagem', () => {
  describe('editar', () => {
    it.each<Role>(['super_admin', 'admin'])('%s edita evento de qualquer pessoa', (role) => {
      expect(actions(role, event('publicado', OTHER)).edit).toBe(true);
    });

    it.each<Role>(['moderador', 'participante'])('%s só edita o próprio evento', (role) => {
      expect(actions(role, event('publicado', ME)).edit).toBe(true);
      TestBed.resetTestingModule();
      expect(actions(role, event('publicado', OTHER)).edit).toBe(false);
    });

    it('ninguém edita evento em análise pela listagem: ele vai para revisão', () => {
      expect(actions('super_admin', event('em_analise', ME)).edit).toBe(false);
    });
  });

  describe('publicar', () => {
    it.each<EventoStatus>(['rascunho', 'arquivado'])('evento %s pode ser publicado', (status) => {
      expect(actions('moderador', event(status)).publish).toBe(true);
    });

    it.each<EventoStatus>(['publicado', 'em_analise', 'recusado'])(
      'evento %s não mostra Publicar',
      (status) => {
        expect(actions('admin', event(status)).publish).toBe(false);
      },
    );

    it('participante não publica', () => {
      expect(actions('participante', event('rascunho', ME)).publish).toBe(false);
    });
  });

  describe('revisar', () => {
    it.each<Role>(['super_admin', 'admin'])('%s revisa evento em análise', (role) => {
      expect(actions(role, event('em_analise')).review).toBe(true);
    });

    it.each<Role>(['moderador', 'participante'])('%s não revisa', (role) => {
      expect(actions(role, event('em_analise')).review).toBe(false);
    });

    it('evento fora de análise não mostra Revisar', () => {
      expect(actions('admin', event('publicado')).review).toBe(false);
    });
  });
});

describe('regras de evento: excluir (formulário de edição)', () => {
  function canDelete(role: Role, createdBy: string): boolean {
    configure(role, 'evento-publicado');
    vi.spyOn(TestBed.inject(TagService), 'getTags').mockReturnValue(of([]));
    vi.spyOn(TestBed.inject(TagService), 'getEventTags').mockReturnValue(of([]));
    vi.spyOn(TestBed.inject(EventService), 'getEventBySlugOrId').mockReturnValue(
      of({ ...event('publicado', createdBy), tags: [] }),
    );
    const fixture = TestBed.createComponent(EventForm);
    fixture.detectChanges();
    return fixture.componentInstance.canDeleteEvent();
  }

  it.each<Role>(['super_admin', 'admin'])('%s exclui evento de qualquer pessoa', (role) => {
    expect(canDelete(role, OTHER)).toBe(true);
  });

  it('moderador só exclui o próprio evento', () => {
    expect(canDelete('moderador', ME)).toBe(true);
    TestBed.resetTestingModule();
    expect(canDelete('moderador', OTHER)).toBe(false);
  });

  it('participante não exclui, nem o próprio evento', () => {
    expect(canDelete('participante', ME)).toBe(false);
  });
});
