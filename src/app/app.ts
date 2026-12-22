import { Component, signal, ChangeDetectionStrategy, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from './core/services/theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.scss',
})
export class App {
  protected readonly title = signal('eventos-painel-admin');

  constructor() {
    // Cria o serviço já na abertura, para o tema salvo valer também no login,
    // que fica fora do dashboard.
    inject(ThemeService);
  }
}
