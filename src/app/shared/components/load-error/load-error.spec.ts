import { TestBed } from '@angular/core/testing';
import { LoadError } from './load-error';

describe('LoadError', () => {
  it('mostra a mensagem e avisa quando a pessoa pede para tentar de novo', () => {
    const fixture = TestBed.createComponent(LoadError);
    fixture.componentRef.setInput('message', 'Não foi possível carregar os eventos');
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Não foi possível carregar os eventos',
    );
    element.querySelector('button')!.click();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
