import { Component, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTabsModule } from '@angular/material/tabs';
import { Observable, Subscription, finalize } from 'rxjs';
import {
  ContributorInfo,
  GithubCommit,
  GithubPR,
  RepoStats,
} from '../../../core/models/github.model';
import { GithubService } from '../../../core/services/github.service';
import { LoadError } from '../../../shared/components/load-error/load-error';

type RepoSection = 'stats' | 'commits' | 'prs' | 'contributors';

interface RepoPanelState {
  repo: string;
  label: string;
  stats: RepoStats | null;
  commits: GithubCommit[];
  prs: GithubPR[];
  contributors: ContributorInfo[];
  loading: boolean;
  /** Seções cuja chamada falhou; as outras continuam visíveis. */
  failed: RepoSection[];
}

const REPOS: { repo: string; label: string }[] = [
  { repo: 'cafebugado/eventos', label: 'Frontend' },
  { repo: 'cafebugado/eventosBackend', label: 'Backend' },
];

@Component({
  selector: 'app-github-stats',
  imports: [
    LoadError,
    DatePipe,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTabsModule,
  ],
  templateUrl: './github-stats.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './github-stats.scss',
})
export class GithubStats implements OnInit {
  private readonly githubService = inject(GithubService);

  readonly panels = signal<RepoPanelState[]>(
    REPOS.map((r) => ({
      ...r,
      stats: null,
      commits: [],
      prs: [],
      contributors: [],
      loading: false,
      failed: [],
    })),
  );

  // Uma rodada por painel: atualizar cancela a anterior e ignora o que ela ainda devolver.
  private readonly rounds = new Map<number, Subscription>();

  ngOnInit(): void {
    this.refreshAll();
  }

  refreshAll(): void {
    this.panels().forEach((_, index) => this.refreshPanel(index));
  }

  refreshPanel(index: number): void {
    const { repo } = this.panels()[index];
    const round = new Subscription();
    const previous = this.rounds.get(index);
    this.rounds.set(index, round);
    previous?.unsubscribe();
    const current = () => this.rounds.get(index) === round;
    this.updatePanel(index, { loading: true, failed: [] });

    // O painel sai do carregamento quando as quatro chamadas terminam, com sucesso ou não.
    let pending = 4;
    const load = <K extends RepoSection>(section: K, source: Observable<RepoPanelState[K]>) =>
      source
        .pipe(
          finalize(() => {
            if (--pending === 0 && current()) this.updatePanel(index, { loading: false });
          }),
        )
        .subscribe({
          next: (value) => {
            if (current()) this.updatePanel(index, { [section]: value });
          },
          error: () => {
            if (current()) {
              this.updatePanel(index, { failed: [...this.panels()[index].failed, section] });
            }
          },
        });

    round.add(load('stats', this.githubService.getRepoStats(repo)));
    round.add(load('commits', this.githubService.getRecentCommits(repo)));
    round.add(load('prs', this.githubService.getRecentPRs(repo)));
    round.add(load('contributors', this.githubService.getTopContributors(repo)));
  }

  private updatePanel(index: number, partial: Partial<RepoPanelState>): void {
    this.panels.update((panels) => panels.map((p, i) => (i === index ? { ...p, ...partial } : p)));
  }

  prStateLabel(state: GithubPR['state']): string {
    return { merged: 'Mesclado', open: 'Aberto', closed: 'Fechado' }[state];
  }
}
