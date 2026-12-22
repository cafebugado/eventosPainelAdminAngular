import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { GithubCommit, RepoStats } from '../../../core/models/github.model';
import { GithubService } from '../../../core/services/github.service';
import { GithubStats } from './github-stats';

const STATS = { stars: 7, forks: 2, open_issues: 1, open_prs: 0 } as RepoStats;
const COMMIT = {
  sha: 'a1',
  message: 'feat: agenda',
  author: 'Ana',
  date: '2026-12-01T10:00:00Z',
  html_url: '#',
} as GithubCommit;

describe('GithubStats', () => {
  function setup(
    overrides: Partial<Record<'stats' | 'commits' | 'prs' | 'contributors', Observable<never>>>,
  ) {
    TestBed.configureTestingModule({
      imports: [GithubStats],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(GithubService);
    vi.spyOn(service, 'getRepoStats').mockReturnValue(overrides.stats ?? of(STATS));
    vi.spyOn(service, 'getRecentCommits').mockReturnValue(overrides.commits ?? of([COMMIT]));
    vi.spyOn(service, 'getRecentPRs').mockReturnValue(overrides.prs ?? of([]));
    vi.spyOn(service, 'getTopContributors').mockReturnValue(overrides.contributors ?? of([]));
    const fixture = TestBed.createComponent(GithubStats);
    fixture.detectChanges();
    return fixture;
  }

  it('não fica carregando para sempre quando os contribuidores falham, e mostra as outras seções', () => {
    const fixture = setup({ contributors: throwError(() => ({ status: 502 })) });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('mat-spinner')).toBeNull();
    expect(el.textContent).toContain('feat: agenda');
    expect(el.textContent).toContain('Estrelas');
    expect(el.querySelectorAll('app-load-error')).toHaveLength(1);
    expect(el.textContent).not.toContain('Nenhum contribuidor encontrado');
  });

  it('uma falha nos commits não vira "Nenhum commit encontrado"', () => {
    const fixture = setup({ commits: throwError(() => ({ status: 0 })) });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).not.toContain('Nenhum commit encontrado');
    expect(el.querySelectorAll('app-load-error')).toHaveLength(1);
    expect(el.textContent).toContain('Estrelas');
  });

  it('atualizar no meio do carregamento ignora a rodada anterior', () => {
    const slowCommits = new Subject<never>();
    const fixture = setup({ commits: slowCommits });
    const component = fixture.componentInstance;
    const service = TestBed.inject(GithubService);
    vi.mocked(service.getRecentCommits).mockReturnValue(of([COMMIT]));

    component.refreshPanel(0);
    slowCommits.error({ status: 502 });
    fixture.detectChanges();

    const panel = component.panels()[0];
    expect(panel.failed).toEqual([]);
    expect(panel.loading).toBe(false);
    expect(panel.commits).toEqual([COMMIT]);
  });
});
