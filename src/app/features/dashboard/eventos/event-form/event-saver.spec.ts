import { TestBed } from '@angular/core/testing';
import { Subject, firstValueFrom, of, throwError } from 'rxjs';
import { EventoCreate, EventoRead } from '../../../../core/models/evento.model';
import { AuthService } from '../../../../core/services/auth.service';
import { EventService } from '../../../../core/services/event.service';
import { TagService } from '../../../../core/services/tag.service';
import { EventSaveRequest, EventSaver } from './event-saver';

describe('EventSaver', () => {
  const EVENT = { id: 'e-1', nome: 'Meetup Angular', imagem: null } as unknown as EventoRead;
  const WITH_IMAGE = { ...EVENT, imagem: 'https://cdn.exemplo.test/capa.png' } as EventoRead;
  const DATA = { nome: 'Meetup Angular' } as EventoCreate;
  const FILE = new File(['x'], 'capa.png', { type: 'image/png' });

  function setup() {
    const events = {
      createEvent: vi.fn(() => of(EVENT)),
      updateEvent: vi.fn(() => of(EVENT)),
      uploadEventImage: vi.fn(() => of(WITH_IMAGE)),
      deleteEventImage: vi.fn(() => of(EVENT)),
    };
    const tags = { setEventTags: vi.fn(() => of([])) };
    const auth = { isAuthenticated: vi.fn(() => true) };
    TestBed.configureTestingModule({
      providers: [
        { provide: EventService, useValue: events },
        { provide: TagService, useValue: tags },
        { provide: AuthService, useValue: auth },
      ],
    });
    return { saver: TestBed.inject(EventSaver), events, tags, auth };
  }

  function request(overrides: Partial<EventSaveRequest> = {}): EventSaveRequest {
    return {
      target: { kind: 'create', data: DATA },
      tagIds: ['t1'],
      image: { kind: 'keep' },
      ...overrides,
    };
  }

  it('cria o evento, salva as tags e devolve "salvo"', async () => {
    const { saver, events, tags } = setup();

    const result = await firstValueFrom(saver.save(request()));

    expect(result).toEqual({ kind: 'saved', event: EVENT });
    expect(events.createEvent).toHaveBeenCalledWith(DATA);
    expect(tags.setEventTags).toHaveBeenCalledWith('e-1', ['t1']);
    expect(events.uploadEventImage).not.toHaveBeenCalled();
    expect(events.deleteEventImage).not.toHaveBeenCalled();
  });

  it('atualiza pelo id e envia a imagem escolhida', async () => {
    const { saver, events } = setup();

    const result = await firstValueFrom(
      saver.save(
        request({
          target: { kind: 'update', id: 'e-1', data: { nome: 'Outro' } },
          image: { kind: 'upload', file: FILE },
        }),
      ),
    );

    expect(result.kind).toBe('saved');
    expect(events.updateEvent).toHaveBeenCalledWith('e-1', { nome: 'Outro' });
    expect(events.uploadEventImage).toHaveBeenCalledWith('e-1', FILE);
  });

  it('remove a imagem só depois de gravar os campos', async () => {
    const { saver, events } = setup();
    const update = new Subject<EventoRead>();
    events.updateEvent.mockReturnValue(update);

    const done = firstValueFrom(
      saver.save(
        request({
          target: { kind: 'update', id: 'e-1', data: {} },
          image: { kind: 'remove' },
        }),
      ),
    );
    expect(events.deleteEventImage).not.toHaveBeenCalled();

    update.next(EVENT);
    update.complete();

    expect((await done).kind).toBe('saved');
    expect(events.deleteEventImage).toHaveBeenCalledWith('e-1');
  });

  it('evento já gravado: não cria nem atualiza, só completa tags e imagem', async () => {
    const { saver, events, tags } = setup();

    await firstValueFrom(
      saver.save(
        request({
          target: { kind: 'existing', event: EVENT },
          image: { kind: 'upload', file: FILE },
        }),
      ),
    );

    expect(events.createEvent).not.toHaveBeenCalled();
    expect(events.updateEvent).not.toHaveBeenCalled();
    expect(tags.setEventTags).toHaveBeenCalledWith('e-1', ['t1']);
    expect(events.uploadEventImage).toHaveBeenCalledWith('e-1', FILE);
  });

  it('avisa que o evento foi gravado antes de salvar as tags', async () => {
    const { saver, tags } = setup();
    const order: string[] = [];
    tags.setEventTags.mockImplementation(() => {
      order.push('tags');
      return of([]);
    });

    await firstValueFrom(
      saver.save(request({ onSaved: (saved) => order.push(`gravado ${saved.id}`) })),
    );

    expect(order).toEqual(['gravado e-1', 'tags']);
  });

  it('tags falham: devolve "parcial" com o que faltou e o motivo da API, sem ponto final', async () => {
    const { saver, tags } = setup();
    tags.setEventTags.mockReturnValue(
      throwError(() => ({ status: 503, error: { detail: 'Serviço indisponível.' } })),
    );

    const result = await firstValueFrom(saver.save(request()));

    expect(result).toEqual({
      kind: 'partial',
      event: EVENT,
      image: null,
      missing: 'salvar as tags',
      reason: 'Serviço indisponível',
    });
  });

  it('tags falham e a imagem sobe: o "parcial" traz a resposta da imagem', async () => {
    const { saver, tags } = setup();
    tags.setEventTags.mockReturnValue(throwError(() => ({ status: 503, error: {} })));

    const result = await firstValueFrom(
      saver.save(request({ image: { kind: 'upload', file: FILE } })),
    );

    expect(result).toMatchObject({
      kind: 'partial',
      image: WITH_IMAGE,
      missing: 'salvar as tags',
      reason: '',
    });
  });

  it('tags e imagem falham: as duas entram no que faltou', async () => {
    const { saver, tags, events } = setup();
    tags.setEventTags.mockReturnValue(throwError(() => ({ status: 503, error: {} })));
    events.deleteEventImage.mockReturnValue(throwError(() => ({ status: 500, error: {} })));

    const result = await firstValueFrom(saver.save(request({ image: { kind: 'remove' } })));

    expect(result).toMatchObject({
      kind: 'partial',
      missing: 'salvar as tags e remover a imagem',
    });
  });

  it('409 ao gravar os campos: devolve "nome repetido" e não salva tags nem imagem', async () => {
    const { saver, events, tags } = setup();
    events.createEvent.mockReturnValue(throwError(() => ({ status: 409, error: {} })));

    const result = await firstValueFrom(
      saver.save(request({ image: { kind: 'upload', file: FILE } })),
    );

    expect(result).toEqual({ kind: 'duplicateName' });
    expect(tags.setEventTags).not.toHaveBeenCalled();
    expect(events.uploadEventImage).not.toHaveBeenCalled();
  });

  it('409 nas tags não é nome repetido: é salvamento parcial', async () => {
    const { saver, tags } = setup();
    tags.setEventTags.mockReturnValue(throwError(() => ({ status: 409, error: {} })));

    const result = await firstValueFrom(saver.save(request()));

    expect(result.kind).toBe('partial');
  });

  it('sessão expirada nas tags: devolve "sessão encerrada", mesmo com o evento já gravado', async () => {
    const { saver, tags, auth } = setup();
    auth.isAuthenticated.mockReturnValue(false);
    tags.setEventTags.mockReturnValue(throwError(() => ({ status: 401, error: {} })));
    const onSaved = vi.fn();

    const result = await firstValueFrom(saver.save(request({ onSaved })));

    expect(result).toEqual({ kind: 'sessionEnded' });
    expect(onSaved).toHaveBeenCalledWith(EVENT);
  });

  it('401 com a sessão ainda ativa nas tags é salvamento parcial', async () => {
    const { saver, tags } = setup();
    tags.setEventTags.mockReturnValue(throwError(() => ({ status: 401, error: {} })));

    const result = await firstValueFrom(saver.save(request()));

    expect(result.kind).toBe('partial');
  });

  it('falha ao gravar os campos: devolve "erro" com o motivo da API ou a mensagem padrão', async () => {
    const { saver, events } = setup();
    events.createEvent.mockReturnValueOnce(
      throwError(() => ({ status: 422, error: { detail: 'Link inválido' } })),
    );
    events.createEvent.mockReturnValueOnce(throwError(() => ({ status: 0 })));

    expect(await firstValueFrom(saver.save(request()))).toEqual({
      kind: 'error',
      message: 'Link inválido',
    });
    expect(await firstValueFrom(saver.save(request()))).toEqual({
      kind: 'error',
      message: 'Erro ao salvar evento',
    });
  });
});
