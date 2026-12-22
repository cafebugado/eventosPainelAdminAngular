import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { GaleriaAlbumRead, GaleriaFotoRead } from '../../../core/models/gallery.model';
import { GalleryService } from '../../../core/services/gallery.service';
import { Gallery } from './gallery';

describe('Gallery', () => {
  it('com a API fora do ar, mostra o erro em vez de "Nenhum álbum cadastrado" e tenta de novo', async () => {
    TestBed.configureTestingModule({
      imports: [Gallery],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const load = vi
      .spyOn(TestBed.inject(GalleryService), 'getAlbuns')
      .mockImplementation(() => throwError(() => ({ status: 0 })));
    const fixture = TestBed.createComponent(Gallery);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('app-load-error')).not.toBeNull();
    expect(el.textContent).not.toContain('Nenhum álbum cadastrado');

    const calls = load.mock.calls.length;
    el.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await fixture.whenStable();
    expect(load.mock.calls.length).toBe(calls + 1);
  });

  describe('enviar foto', () => {
    const ALBUM = { id: 'a-1', titulo: 'Meetup', fotos: [] } as unknown as GaleriaAlbumRead;
    const pick = (name: string) => ({
      target: {
        files: [new File(['x'], name, { type: 'image/png' })],
        value: `C:\\fakepath\\${name}`,
      },
    });

    function setup() {
      TestBed.configureTestingModule({
        imports: [Gallery],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
      });
      const service = TestBed.inject(GalleryService);
      vi.spyOn(service, 'getAlbuns').mockReturnValue(of([ALBUM]));
      const component = TestBed.createComponent(Gallery).componentInstance;
      return { component, service };
    }

    it('depois de uma falha no envio, o mesmo arquivo pode ser escolhido de novo', () => {
      const { component, service } = setup();
      vi.spyOn(service, 'uploadFoto').mockReturnValue(throwError(() => ({ status: 503 })));
      const event = pick('foto.png');

      component.onFileSelected(ALBUM, event as unknown as Event);

      expect(event.target.value).toBe('');
    });

    it('não envia de novo enquanto um envio está em andamento', () => {
      const { component, service } = setup();
      const pending = new Subject<GaleriaFotoRead>();
      const upload = vi.spyOn(service, 'uploadFoto').mockReturnValue(pending);

      component.onFileSelected(ALBUM, pick('foto.png') as unknown as Event);
      component.onFileSelected(ALBUM, pick('foto.png') as unknown as Event);
      expect(upload).toHaveBeenCalledTimes(1);
      expect(component.isUploading(ALBUM.id)).toBe(true);

      pending.error({ status: 503 });
      expect(component.isUploading(ALBUM.id)).toBe(false);
      component.onFileSelected(ALBUM, pick('foto.png') as unknown as Event);
      expect(upload).toHaveBeenCalledTimes(2);
    });
  });
});
