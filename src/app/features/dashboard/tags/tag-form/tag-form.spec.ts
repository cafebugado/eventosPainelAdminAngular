import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { TagRead } from '../../../../core/models/tag.model';
import { TagService } from '../../../../core/services/tag.service';
import { TagForm } from './tag-form';

const TAG = { id: 't-1', nome: 'Angular', cor: '#dd0031' } as TagRead;

function setup(id?: string) {
  TestBed.configureTestingModule({
    imports: [TagForm],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } },
      },
    ],
  });
  const tags = TestBed.inject(TagService);
  vi.spyOn(tags, 'getTags').mockReturnValue(of([TAG]));
  const create = vi.spyOn(tags, 'createTag').mockReturnValue(of(TAG));
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(TagForm);
  fixture.detectChanges();
  return { component: fixture.componentInstance, fixture, create, navigate };
}

describe('TagForm (alterações não salvas)', () => {
  it('nova tag: só pergunta depois de preencher, e não depois de salvar', () => {
    const { component, create, navigate } = setup();
    expect(component.hasUnsavedChanges()).toBe(false);

    component.form.controls.nome.setValue('Vue');
    expect(component.hasUnsavedChanges()).toBe(true);

    component.onSubmit();
    expect(create).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/admin/dashboard/tags']);
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  it('edição: nada muda ao abrir a tag; muda ao trocar a cor', () => {
    const { component } = setup('t-1');
    expect(component.form.controls.nome.value).toBe('Angular');
    expect(component.hasUnsavedChanges()).toBe(false);

    component.form.controls.cor.setValue('#000000');
    expect(component.hasUnsavedChanges()).toBe(true);

    component.form.controls.cor.setValue('#dd0031');
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  it('sair durante o salvamento: o aviso diz que ele continua e a tela não puxa a pessoa de volta', () => {
    const { component, fixture, create, navigate } = setup();
    const pending = new Subject<TagRead>();
    create.mockReturnValue(pending);
    component.form.controls.nome.setValue('Vue');

    component.onSubmit();
    expect(component.hasUnsavedChanges()).toBe(true);
    expect(component.unsavedChangesMessage()).toMatch(/ainda está sendo salva/);

    fixture.destroy();
    pending.next(TAG);
    pending.complete();

    expect(navigate).not.toHaveBeenCalled();
  });
});
