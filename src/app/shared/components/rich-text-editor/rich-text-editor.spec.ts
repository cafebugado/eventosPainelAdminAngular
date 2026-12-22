import { TestBed } from '@angular/core/testing';
import { RichTextEditor } from './rich-text-editor';

describe('RichTextEditor', () => {
  it('cada botão da barra tem nome acessível, não só tooltip', () => {
    const fixture = TestBed.createComponent(RichTextEditor);
    fixture.detectChanges();

    const names = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.toolbar button'),
    ).map((button) => button.getAttribute('aria-label'));

    expect(names).toEqual(['Negrito', 'Itálico', 'Lista', 'Lista numerada', 'Link']);
  });
});
