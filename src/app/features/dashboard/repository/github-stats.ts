import { Component, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTabsModule } from '@angular/material/tabs';
import { Observable, finalize } from 'rxjs';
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

  ngOnInit(): void {
    this.refreshAll();
  }

  refreshAll(): void {
    this.panels().forEach((_, index) => this.refreshPanel(index));
  }

  refreshPanel(index: number): void {
    const { repo } = this.panels()[index];
    this.updatePanel(index, { loading: true, failed: [] });

    // O painel sai do carregamento quando as quatro chamadas terminam, com sucesso ou não.
    let pending = 4;
    const load = <K extends RepoSection>(section: K, source: Observable<RepoPanelState[K]>) =>
      source
        .pipe(
          finalize(() => {
            if (--pending === 0) this.updatePanel(index, { loading: false });
          }),
        )
        .subscribe({
          next: (value) => this.updatePanel(index, { [section]: value }),
          error: () =>
            this.updatePanel(index, { failed: [...this.panels()[index].failed, section] }),
        });

    load('stats', this.githubService.getRepoStats(repo));
    load('commits', this.githubService.getRecentCommits(repo));
    load('prs', this.githubService.getRecentPRs(repo));
    load('contributors', this.githubService.getTopContributors(repo));
  }

  private updatePanel(index: number, partial: Partial<RepoPanelState>): void {
    this.panels.update((panels) => panels.map((p, i) => (i === index ? { ...p, ...partial } : p)));
  }

  prStateLabel(state: GithubPR['state']): string {
    return { merged: 'Mesclado', open: 'Aberto', closed: 'Fechado' }[state];
  }
}
