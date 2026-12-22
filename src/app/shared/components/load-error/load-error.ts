import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

/**
 * Aviso de falha ao carregar dados, com botão para tentar de novo.
 * Usado no lugar da lista ou dos números quando a API não respondeu, para que
 * erro não pareça lista vazia nem zero.
 */
@Component({
  selector: 'app-load-error',
  imports: [MatButtonModule],
  templateUrl: './load-error.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './load-error.scss',
})
export class LoadError {
  readonly message = input('Não foi possível carregar os dados');
  readonly retry = output<void>();
}
