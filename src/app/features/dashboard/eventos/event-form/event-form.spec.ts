import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { SKIP_ERROR_NOTIFICATION } from '../../../../core/http/error-notification.context';
import { EventoRead } from '../../../../core/models/evento.model';
import { AuthService } from '../../../../core/services/auth.service';
import { environment } from '../../../../../environments/environment';
import { TagRead } from '../../../../core/models/tag.model';
import { EventService } from '../../../../core/services/event.service';
import { TagService } from '../../../../core/services/tag.service';
import { NotificationService } from '../../../../shared/services/notification.service';
import { EventForm } from './event-form';

describe('EventForm (edição)', () => {
  it('se o evento não carrega, mostra o erro em vez de girar para sempre e tenta de novo', () => {
    TestBed.configureTestingModule({
      imports: [EventForm],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNativeDateAdapter(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ slug: 'meetup-angular' }) } },
        },
      ],
    });
    vi.spyOn(TestBed.inject(TagService), 'getTags').mockReturnValue(of([]));
    const load = vi
      .spyOn(TestBed.inject(EventService), 'getEventBySlugOrId')
      .mockImplementation(() => throwError(() => ({ status: 0 })));
    const fixture = TestBed.createComponent(EventForm);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('mat-spinner')).toBeNull();
    expect(el.querySelector('app-load-error')).not.toBeNull();
    expect(el.querySelector('form')).toBeNull();

    el.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('EventForm (salvar)', () => {
  const FUTURE = '10/01/2099';
  const EVENT = {
    id: 'e-1',
    slug: 'meetup-angular',
    nome: 'Meetup Angular',
    descricao: null,
    data_evento: FUTURE,
    horario: '19:00',
    dia_semana: 'Sábado',
    periodo: 'Noturno',
    link: 'https://exemplo.test/meetup',
    imagem: 'https://cdn.exemplo.test/capa.png',
    modalidade: 'Online',
    endereco: null,
    cidade: null,
    estado: null,
    status: 'publicado',
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
  } as unknown as EventoRead;

  function setup(slug?: string) {
    TestBed.configureTestingModule({
      imports: [EventForm],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNativeDateAdapter(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap(slug ? { slug } : {}) } },
        },
      ],
    });
    const events = TestBed.inject(EventService);
    const tags = TestBed.inject(TagService);
    const spies = {
      create: vi.spyOn(events, 'createEvent').mockReturnValue(of(EVENT)),
      update: vi.spyOn(events, 'updateEvent').mockReturnValue(of(EVENT)),
      deleteImage: vi
        .spyOn(events, 'deleteEventImage')
        .mockReturnValue(of({ ...EVENT, imagem: null })),
      upload: vi.spyOn(events, 'uploadEventImage').mockReturnValue(of(EVENT)),
      setTags: vi.spyOn(tags, 'setEventTags').mockReturnValue(of([])),
      notify: vi.spyOn(TestBed.inject(NotificationService), 'showNotification'),
      navigate: vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true),
    };
    vi.spyOn(tags, 'getTags').mockReturnValue(of([]));
    vi.spyOn(events, 'getEventBySlugOrId').mockReturnValue(of({ ...EVENT, tags: [] }));
    vi.spyOn(tags, 'getEventTags').mockReturnValue(of([{ id: 't1', nome: 'Angular' } as TagRead]));
    const fixture = TestBed.createComponent(EventForm);
    fixture.detectChanges();
    return { component: fixture.componentInstance, fixture, spies };
  }

  function fillNewEvent(component: EventForm) {
    component.form.patchValue({
      nome: 'Meetup Angular',
      data_evento: new Date(2099, 0, 10),
      horario: '19:00',
      link: 'https://exemplo.test/meetup',
    });
    component.selectedTagIds.set(['t1']);
  }

  it('criação parcial: a nova tentativa completa o mesmo evento e não cria outro', () => {
    const { component, spies } = setup();
    fillNewEvent(component);
    // A API devolve o evento com a imagem que recebeu: aqui, nenhuma.
    spies.create.mockReturnValue(of({ ...EVENT, imagem: null }));
    spies.setTags.mockReturnValueOnce(throwError(() => ({ status: 503, error: {} })));

    component.onSubmit();

    expect(spies.create).toHaveBeenCalledTimes(1);
    expect(spies.navigate).not.toHaveBeenCalled();
    expect(spies.notify).toHaveBeenCalledTimes(1);
    expect(spies.notify.mock.calls[0][0]).toMatch(
      /Evento criado, mas não foi possível salvar as tags/,
    );

    component.onSubmit();

    expect(spies.create).toHaveBeenCalledTimes(1);
    expect(spies.update).not.toHaveBeenCalled();
    expect(spies.setTags).toHaveBeenCalledTimes(2);
    expect(spies.setTags).toHaveBeenLastCalledWith('e-1', ['t1']);
    expect(spies.navigate).toHaveBeenCalledWith(['/admin/dashboard/eventos']);
  });

  it('criação parcial: uma URL de imagem trocada depois é salva na nova tentativa', () => {
    const { component, spies } = setup();
    fillNewEvent(component);
    component.form.controls.imagemUrl.setValue('https://cdn.exemplo.test/a.png');
    spies.create.mockReturnValue(of({ ...EVENT, imagem: 'https://cdn.exemplo.test/a.png' }));
    spies.setTags.mockReturnValueOnce(throwError(() => ({ status: 503, error: {} })));
    component.onSubmit();

    component.form.controls.imagemUrl.setValue('https://cdn.exemplo.test/b.png');
    component.onSubmit();

    expect(spies.create).toHaveBeenCalledTimes(1);
    expect(spies.update).toHaveBeenCalledTimes(1);
    expect(spies.update.mock.calls[0][1]).toMatchObject({
      imagem: 'https://cdn.exemplo.test/b.png',
    });
  });

  it('sessão expirada nas tags não mostra o aviso de salvamento parcial', () => {
    const { component, spies } = setup();
    vi.spyOn(TestBed.inject(AuthService), 'isAuthenticated').mockReturnValue(false);
    fillNewEvent(component);
    spies.setTags.mockReturnValueOnce(throwError(() => ({ status: 401, error: {} })));

    component.onSubmit();

    expect(spies.notify).not.toHaveBeenCalled();
    expect(spies.navigate).not.toHaveBeenCalled();
  });

  it('401 sem sessão encerrada (token antigo) nas tags avisa e guarda o evento criado', () => {
    const { component, spies } = setup();
    vi.spyOn(TestBed.inject(AuthService), 'isAuthenticated').mockReturnValue(true);
    fillNewEvent(component);
    spies.create.mockReturnValue(of({ ...EVENT, imagem: null }));
    spies.setTags.mockReturnValueOnce(throwError(() => ({ status: 401, error: {} })));

    component.onSubmit();
    expect(spies.notify).toHaveBeenCalledTimes(1);
    expect(spies.notify.mock.calls[0][0]).toMatch(
      /Evento criado, mas não foi possível salvar as tags/,
    );

    component.onSubmit();
    expect(spies.create).toHaveBeenCalledTimes(1);
    expect(spies.navigate).toHaveBeenCalledWith(['/admin/dashboard/eventos']);
  });

  it('401 sem sessão encerrada ao criar mostra o aviso de erro', () => {
    const { component, spies } = setup();
    vi.spyOn(TestBed.inject(AuthService), 'isAuthenticated').mockReturnValue(true);
    fillNewEvent(component);
    spies.create.mockReturnValue(throwError(() => ({ status: 401, error: {} })));

    component.onSubmit();

    expect(spies.notify).toHaveBeenCalledWith('Erro ao salvar evento', 'error');
  });

  it('se a atualização falha, a imagem removida não é apagada', () => {
    const { component, spies } = setup('meetup-angular');
    spies.update.mockReturnValue(throwError(() => ({ status: 500, error: {} })));

    component.onRemoveImage();
    component.onSubmit();

    expect(spies.update).toHaveBeenCalledTimes(1);
    expect(spies.deleteImage).not.toHaveBeenCalled();
  });

  it('remove a imagem só depois de atualizar, sem mandar imagem no payload', () => {
    const { component, spies } = setup('meetup-angular');

    component.onRemoveImage();
    component.onSubmit();

    expect(spies.update).toHaveBeenCalledTimes(1);
    expect(spies.update.mock.calls[0][1]).not.toHaveProperty('imagem');
    expect(spies.deleteImage).toHaveBeenCalledWith('e-1');
    expect(spies.update.mock.invocationCallOrder[0]).toBeLessThan(
      spies.deleteImage.mock.invocationCallOrder[0],
    );
  });

  it('mostra o motivo da API em uma única notificação', () => {
    const { component, spies } = setup();
    fillNewEvent(component);
    spies.create.mockReturnValue(
      throwError(() => ({
        status: 403,
        error: { detail: 'Permissao insuficiente para esta acao' },
      })),
    );

    component.onSubmit();

    expect(spies.notify).toHaveBeenCalledTimes(1);
    expect(spies.notify).toHaveBeenCalledWith('Permissao insuficiente para esta acao', 'error');
  });

  it('as chamadas de tags e imagem não geram o aviso genérico do interceptor', () => {
    setup();
    const http = TestBed.inject(HttpTestingController);
    const events = TestBed.inject(EventService);
    const tags = TestBed.inject(TagService);
    vi.mocked(tags.setEventTags).mockRestore();
    vi.mocked(events.uploadEventImage).mockRestore();
    vi.mocked(events.deleteEventImage).mockRestore();

    tags.setEventTags('e-1', ['t1']).subscribe({ error: () => undefined });
    events
      .uploadEventImage('e-1', new File(['x'], 'capa.png'))
      .subscribe({ error: () => undefined });
    events.deleteEventImage('e-1').subscribe({ error: () => undefined });

    const requests = http.match(() => true).filter((r) => /\/(tags|image)$/.test(r.request.url));
    expect(requests).toHaveLength(3);
    for (const req of requests) {
      expect(req.request.context.get(SKIP_ERROR_NOTIFICATION)).toBe(true);
    }
  });

  describe('alterações não salvas', () => {
    it('novo evento: só pergunta depois de preencher algo, e não depois de salvar', () => {
      const { component } = setup();
      expect(component.hasUnsavedChanges()).toBe(false);

      fillNewEvent(component);
      expect(component.hasUnsavedChanges()).toBe(true);
      expect(component.unsavedChangesMessage()).toMatch(/novo evento ainda não foi salvo/);

      component.onSubmit();
      expect(TestBed.inject(Router).navigate).toHaveBeenCalled();
      expect(component.hasUnsavedChanges()).toBe(false);
    });

    it('criação parcial: o aviso diz que o evento já existe', () => {
      const { component, spies } = setup();
      fillNewEvent(component);
      spies.create.mockReturnValue(of({ ...EVENT, imagem: null }));
      spies.setTags.mockReturnValueOnce(throwError(() => ({ status: 503, error: {} })));

      component.onSubmit();

      expect(component.hasUnsavedChanges()).toBe(true);
      expect(component.unsavedChangesMessage()).toMatch(
        /O evento já foi criado, mas não foi possível salvar as tags/,
      );
    });

    it('sair durante o salvamento: o aviso diz que ele continua e a tela não puxa a pessoa de volta', () => {
      const { component, fixture, spies } = setup();
      fillNewEvent(component);
      const pending = new Subject<EventoRead>();
      spies.create.mockReturnValue(pending);

      component.onSubmit();
      expect(component.hasUnsavedChanges()).toBe(true);
      expect(component.unsavedChangesMessage()).toMatch(/ainda está sendo salvo/);

      fixture.destroy();
      pending.next({ ...EVENT, imagem: null });
      pending.complete();

      expect(spies.notify).toHaveBeenCalledWith('Evento criado com sucesso', 'success');
      expect(spies.navigate).not.toHaveBeenCalled();
    });

    it('edição: o salvamento em andamento conta, mesmo que o campo volte ao valor original', () => {
      const { component, spies } = setup('meetup-angular');
      spies.update.mockReturnValue(new Subject<EventoRead>());
      component.form.controls.horario.setValue('20:00');

      component.onSubmit();
      component.form.controls.horario.setValue('19:00');

      expect(component.hasUnsavedChanges()).toBe(true);
    });

    it('saiu durante o salvamento e as tags falharam: o aviso diz qual evento abrir', () => {
      const { component, fixture, spies } = setup();
      fillNewEvent(component);
      const pending = new Subject<EventoRead>();
      spies.create.mockReturnValue(pending);
      spies.setTags.mockReturnValueOnce(throwError(() => ({ status: 503, error: {} })));

      component.onSubmit();
      fixture.destroy();
      pending.next({ ...EVENT, imagem: null });
      pending.complete();

      expect(spies.notify.mock.calls.at(-1)?.[0]).toMatch(
        /Evento criado, mas não foi possível salvar as tags\. Abra "Meetup Angular" para concluir/,
      );
      expect(spies.navigate).not.toHaveBeenCalled();
    });

    it('depois de um salvamento parcial, uma nova alteração não salva volta ao aviso normal', () => {
      const { component, spies } = setup('meetup-angular');
      spies.setTags.mockReturnValueOnce(throwError(() => ({ status: 503, error: {} })));
      component.form.controls.horario.setValue('20:00');
      component.onSubmit();
      expect(component.unsavedChangesMessage()).toMatch(/já foram salvas, mas não foi possível/);

      component.form.controls.nome.setValue('Meetup Angular renomeado');

      expect(component.hasUnsavedChanges()).toBe(true);
      expect(component.unsavedChangesMessage()).toMatch(
        /alterações neste evento ainda não foram salvas/,
      );
    });

    it('criação parcial seguida de nova alteração: avisa que o evento existe e que a alteração se perde', () => {
      const { component, spies } = setup();
      fillNewEvent(component);
      spies.create.mockReturnValue(of({ ...EVENT, imagem: null }));
      spies.setTags.mockReturnValueOnce(throwError(() => ({ status: 503, error: {} })));
      component.onSubmit();

      component.form.controls.nome.setValue('Meetup Angular SP');

      expect(component.unsavedChangesMessage()).toMatch(
        /O evento já foi criado, mas as últimas alterações ainda não foram salvas/,
      );
    });

    it('edição: nada muda ao abrir; muda ao editar; não pergunta depois de excluir', () => {
      localStorage.setItem(
        'eventos_admin_session',
        JSON.stringify({
          access_token: 't',
          user: { id: 'u-1', email: 'a@exemplo.test', role: 'admin' },
        }),
      );
      onTestFinished(() => localStorage.removeItem('eventos_admin_session'));
      const { component, spies } = setup('meetup-angular');
      expect(component.hasUnsavedChanges()).toBe(false);

      component.form.controls.horario.setValue('20:00');
      expect(component.hasUnsavedChanges()).toBe(true);
      expect(component.unsavedChangesMessage()).toMatch(
        /alterações neste evento ainda não foram salvas/,
      );

      const dialog = TestBed.inject(MatDialog);
      vi.spyOn(dialog, 'open').mockReturnValue({ afterClosed: () => of(true) } as never);
      vi.spyOn(TestBed.inject(EventService), 'deleteEvent').mockReturnValue(of(undefined) as never);
      component.onDelete();

      expect(spies.navigate).toHaveBeenCalled();
      expect(component.hasUnsavedChanges()).toBe(false);
    });
  });

  describe('data passada', () => {
    function setupPast() {
      const result = setup('meetup-angular');
      const past = { ...EVENT, data_evento: '10/01/2020', dia_semana: 'Sexta', tags: [] };
      vi.mocked(TestBed.inject(EventService).getEventBySlugOrId).mockReturnValue(of(past));
      result.component.retryLoad();
      result.fixture.detectChanges();
      return result;
    }

    it('evento que já aconteceu pode ser editado sem mudar a data', () => {
      const { component, spies } = setupPast();

      component.form.controls.link.setValue('https://exemplo.test/gravacao');
      component.onSubmit();

      expect(component.form.controls.data_evento.errors).toBeNull();
      expect(spies.update).toHaveBeenCalledTimes(1);
      expect(spies.update.mock.calls[0][1]).toMatchObject({
        link: 'https://exemplo.test/gravacao',
      });
      expect(spies.update.mock.calls[0][1]).not.toHaveProperty('data_evento');
      expect(spies.update.mock.calls[0][1]).not.toHaveProperty('dia_semana');
    });

    it('não aceita trocar para outra data passada', () => {
      const { component, spies } = setupPast();

      component.form.controls.data_evento.setValue(new Date(2020, 0, 11));
      component.onSubmit();

      expect(component.form.controls.data_evento.hasError('pastDate')).toBe(true);
      expect(spies.update).not.toHaveBeenCalled();
    });

    it('trocar para uma data futura manda a nova data', () => {
      const { component, spies } = setupPast();

      component.form.controls.data_evento.setValue(new Date(2099, 0, 10));
      component.onSubmit();

      expect(spies.update.mock.calls[0][1]).toMatchObject({ data_evento: '10/01/2099' });
    });

    it('na criação, data passada continua bloqueada', () => {
      const { component, spies } = setup();
      fillNewEvent(component);

      component.form.controls.data_evento.setValue(new Date(2020, 0, 10));
      component.onSubmit();

      expect(component.form.controls.data_evento.hasError('pastDate')).toBe(true);
      expect(spies.create).not.toHaveBeenCalled();
    });
  });

  describe('nome duplicado', () => {
    // O jsdom não tem scrollIntoView; a tela o chama ao levar o foco para o Nome.
    const scrollIntoView = vi.fn();
    beforeEach(() => {
      scrollIntoView.mockClear();
      Element.prototype.scrollIntoView = scrollIntoView;
    });
    afterEach(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    });

    const DUPLICATE = () =>
      throwError(() => ({
        status: 409,
        error: { detail: 'Ja existe um evento cadastrado com este nome' },
      }));

    it('salvar não baixa a lista inteira de eventos para conferir o nome', () => {
      const { component, spies } = setup();
      const http = TestBed.inject(HttpTestingController);
      fillNewEvent(component);

      component.onSubmit();

      expect(http.match(`${environment.apiUrl}/events`)).toEqual([]);
      expect(spies.create).toHaveBeenCalledTimes(1);
    });

    it('409 ao criar: marca o Nome com a mesma mensagem, leva o foco para ele e fica na tela', async () => {
      const { component, fixture, spies } = setup();
      document.body.appendChild(fixture.nativeElement);
      fillNewEvent(component);
      spies.create.mockReturnValue(DUPLICATE());

      component.onSubmit();
      fixture.detectChanges();
      await new Promise((resolve) => requestAnimationFrame(resolve));

      expect(component.form.controls.nome.hasError('duplicateName')).toBe(true);
      expect(spies.notify).toHaveBeenCalledTimes(1);
      expect(spies.notify.mock.calls[0][0]).toBe('Já existe um evento cadastrado com este nome');
      expect(document.activeElement).toBe(
        fixture.nativeElement.querySelector('input[formcontrolname=nome]'),
      );
      expect(scrollIntoView).toHaveBeenCalled();
      expect(spies.setTags).not.toHaveBeenCalled();
      expect(spies.navigate).not.toHaveBeenCalled();
      fixture.nativeElement.remove();
    });

    it('409 ao editar: marca o Nome e não salva tags nem imagem', () => {
      const { component, spies } = setup('meetup-angular');
      component.form.controls.nome.setValue('Workshop de CSS');
      spies.update.mockReturnValue(DUPLICATE());

      component.onSubmit();

      expect(spies.update).toHaveBeenCalledTimes(1);
      expect(component.form.controls.nome.hasError('duplicateName')).toBe(true);
      expect(spies.notify.mock.calls.at(-1)![0]).toBe(
        'Já existe um evento cadastrado com este nome',
      );
      expect(spies.setTags).not.toHaveBeenCalled();
      expect(spies.navigate).not.toHaveBeenCalled();
    });

    it('409 nas tags não vira "nome duplicado": é salvamento parcial', () => {
      const { component, spies } = setup();
      fillNewEvent(component);
      spies.setTags.mockReturnValueOnce(
        throwError(() => ({ status: 409, error: { detail: 'Tag repetida' } })),
      );

      component.onSubmit();

      expect(component.form.controls.nome.hasError('duplicateName')).toBe(false);
      expect(spies.notify).toHaveBeenCalledTimes(1);
      expect(spies.notify.mock.calls[0][0]).toMatch(
        /Evento criado, mas não foi possível salvar as tags/,
      );
    });

    it('409 na imagem não vira "nome duplicado": é salvamento parcial', () => {
      const { component, spies } = setup('meetup-angular');
      component.selectedImageFile.set(new File(['x'], 'capa.png', { type: 'image/png' }));
      spies.upload.mockReturnValueOnce(
        throwError(() => ({ status: 409, error: { detail: 'Arquivo repetido' } })),
      );

      component.onSubmit();

      expect(spies.upload).toHaveBeenCalledTimes(1);
      expect(component.form.controls.nome.hasError('duplicateName')).toBe(false);
      expect(spies.notify.mock.calls.at(-1)![0]).toMatch(/Evento atualizado, mas não foi possível/);
    });
  });
});

describe('EventForm (capa do evento)', () => {
  const CAPA = 'https://cdn.exemplo.test/capa.png';
  const EVENT = {
    id: 'e-1',
    slug: 'meetup-angular',
    nome: 'Meetup Angular',
    descricao: null,
    data_evento: '10/01/2099',
    horario: '19:00',
    dia_semana: 'Sábado',
    periodo: 'Noturno',
    link: 'https://exemplo.test/meetup',
    imagem: CAPA,
    modalidade: 'Online',
    endereco: null,
    cidade: null,
    estado: null,
    status: 'publicado',
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
  } as unknown as EventoRead;

  // Dá tempo de o FileReader do jsdom gerar a prévia.
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  const png = (name: string) => new File(['x'], name, { type: 'image/png' });
  /** O input de arquivo, como o navegador entrega no evento change. */
  const pick = (file: File) => ({ target: { files: [file], value: `C:\\fakepath\\${file.name}` } });

  afterEach(() => vi.unstubAllGlobals());

  function setup() {
    TestBed.configureTestingModule({
      imports: [EventForm],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNativeDateAdapter(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ slug: 'meetup-angular' }) } },
        },
      ],
    });
    const events = TestBed.inject(EventService);
    const tags = TestBed.inject(TagService);
    const spies = {
      update: vi.spyOn(events, 'updateEvent').mockReturnValue(of(EVENT)),
      upload: vi.spyOn(events, 'uploadEventImage').mockReturnValue(of(EVENT)),
      notify: vi.spyOn(TestBed.inject(NotificationService), 'showNotification'),
    };
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    vi.spyOn(tags, 'getTags').mockReturnValue(of([]));
    vi.spyOn(tags, 'setEventTags').mockReturnValue(of([]));
    vi.spyOn(events, 'getEventBySlugOrId').mockReturnValue(of({ ...EVENT, tags: [] }));
    vi.spyOn(tags, 'getEventTags').mockReturnValue(of([{ id: 't1', nome: 'Angular' } as TagRead]));
    const fixture = TestBed.createComponent(EventForm);
    fixture.detectChanges();
    return { component: fixture.componentInstance, fixture, spies };
  }

  /** Cada arquivo fica "sendo lido" até o teste mandar terminar. */
  function controlledReads() {
    const pending: { resolve: (b: unknown) => void; reject: (e: unknown) => void }[] = [];
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => new Promise((resolve, reject) => pending.push({ resolve, reject }))),
    );
    const bitmap = { width: 10, height: 10, close: vi.fn() };
    return {
      finish: (i: number) => pending[i].resolve(bitmap),
      fail: (i: number) =>
        pending[i].reject(new DOMException('não decodifica', 'InvalidStateError')),
    };
  }

  it('arquivo que o navegador não lê: mantém a capa atual, avisa no campo e não salva imagem nula', async () => {
    const { component, fixture, spies } = setup();
    const reads = controlledReads();

    component.onImageFileSelected(pick(png('foto.heic')) as unknown as Event);
    reads.fail(0);
    await settle();
    fixture.detectChanges();

    expect(component.form.controls.imagemUrl.value).toBe(CAPA);
    expect(component.imagePreview()).toBe(CAPA);
    expect(component.imageError()).toMatch(/Não foi possível ler esta imagem/);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Não foi possível ler esta imagem',
    );

    component.form.controls.descricao.setValue('<p>Nova descrição</p>');
    component.onSubmit();

    expect(spies.upload).not.toHaveBeenCalled();
    expect(spies.update).toHaveBeenCalledTimes(1);
    expect(spies.update.mock.calls[0][1]).toMatchObject({ imagem: CAPA });
  });

  it('enquanto a imagem é processada, salvar fica bloqueado e a tela diz o porquê', async () => {
    const { component, fixture, spies } = setup();
    const reads = controlledReads();
    component.form.controls.descricao.setValue('<p>Nova descrição</p>');

    component.onImageFileSelected(pick(png('capa-nova.png')) as unknown as Event);
    fixture.detectChanges();

    expect(component.formActionsDisabled()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Processando imagem');
    component.onSubmit();
    expect(spies.update).not.toHaveBeenCalled();
    expect(component.form.controls.imagemUrl.value).toBe(CAPA);

    reads.finish(0);
    await settle();
    fixture.detectChanges();

    expect(component.formActionsDisabled()).toBe(false);
    expect(component.selectedImageFile()?.name).toBe('capa-nova.png');
    component.onSubmit();
    expect(spies.update.mock.calls[0][1]).toMatchObject({ imagem: null });
    expect(spies.upload).toHaveBeenCalledWith(
      'e-1',
      expect.objectContaining({ name: 'capa-nova.png' }),
    );
  });

  it('dois arquivos seguidos: vale o último, mesmo que o primeiro termine depois', async () => {
    const { component } = setup();
    const reads = controlledReads();

    component.onImageFileSelected(pick(png('primeira.png')) as unknown as Event);
    component.onImageFileSelected(pick(png('segunda.png')) as unknown as Event);
    reads.finish(1);
    await settle();
    reads.finish(0);
    await settle();

    expect(component.selectedImageFile()?.name).toBe('segunda.png');
    expect(component.formActionsDisabled()).toBe(false);
  });

  it('uma falha do primeiro arquivo não apaga o segundo, já escolhido', async () => {
    const { component } = setup();
    const reads = controlledReads();

    component.onImageFileSelected(pick(png('primeira.png')) as unknown as Event);
    component.onImageFileSelected(pick(png('segunda.png')) as unknown as Event);
    reads.finish(1);
    await settle();
    reads.fail(0);
    await settle();

    expect(component.selectedImageFile()?.name).toBe('segunda.png');
    expect(component.imageError()).toBeNull();
  });

  it('depois de um erro, o mesmo arquivo pode ser escolhido de novo', async () => {
    const { component } = setup();
    const reads = controlledReads();
    const event = pick(png('foto.heic'));

    component.onImageFileSelected(event as unknown as Event);
    reads.fail(0);
    await settle();

    // Com o campo vazio, o navegador dispara change mesmo para o mesmo arquivo.
    expect(event.target.value).toBe('');
  });

  it('um arquivo inválido escolhido depois cancela o que estava em processamento', async () => {
    const { component } = setup();
    const reads = controlledReads();

    component.onImageFileSelected(pick(png('capa-nova.png')) as unknown as Event);
    component.onImageFileSelected(
      pick(new File(['x'], 'notas.pdf', { type: 'application/pdf' }) as File) as unknown as Event,
    );
    reads.finish(0);
    await settle();

    expect(component.selectedImageFile()).toBeUndefined();
    expect(component.form.controls.imagemUrl.value).toBe(CAPA);
    expect(component.formActionsDisabled()).toBe(true);
  });

  /** A prévia do arquivo fica sendo gerada até o teste mandar terminar. */
  function controlledPreviews() {
    const readers: { onload: (() => void) | null; result: string }[] = [];
    vi.stubGlobal(
      'FileReader',
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        result = 'data:image/png;base64,eA==';
        readAsDataURL() {
          readers.push(this);
        }
      },
    );
    return { finish: (i: number) => readers[i].onload?.() };
  }

  it('remover a imagem antes de a prévia ficar pronta não traz o arquivo de volta', async () => {
    const { component } = setup();
    const reads = controlledReads();
    const previews = controlledPreviews();

    component.onImageFileSelected(pick(png('capa-nova.png')) as unknown as Event);
    reads.finish(0);
    await settle();

    component.onRemoveImage();
    previews.finish(0);
    await settle();

    expect(component.imagePreview()).toBeNull();
    expect(component.selectedImageFile()).toBeUndefined();
    expect(component.imageRemoved()).toBe(true);
  });

  it('um arquivo inválido escolhido enquanto a prévia é gerada não deixa outro arquivo escolhido sem aparecer', async () => {
    const { component } = setup();
    const reads = controlledReads();
    const previews = controlledPreviews();

    component.onImageFileSelected(pick(png('capa-nova.png')) as unknown as Event);
    reads.finish(0);
    await settle();
    component.onImageFileSelected(
      pick(new File(['x'], 'notas.pdf', { type: 'application/pdf' })) as unknown as Event,
    );
    previews.finish(0);
    await settle();

    expect(component.selectedImageFile()).toBeUndefined();
    expect(component.form.controls.imagemUrl.value).toBe(CAPA);
    expect(component.imagePreview()).toBe(CAPA);
  });

  it('digitar uma URL durante o processamento cancela o arquivo em andamento', async () => {
    const { component } = setup();
    const reads = controlledReads();

    component.onImageFileSelected(pick(png('capa-nova.png')) as unknown as Event);
    component.form.controls.imagemUrl.setValue('https://cdn.exemplo.test/outra.png');
    reads.finish(0);
    await settle();

    expect(component.selectedImageFile()).toBeUndefined();
    expect(component.form.controls.imagemUrl.value).toBe('https://cdn.exemplo.test/outra.png');
    expect(component.formActionsDisabled()).toBe(false);
  });
});
