import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { withRetry } from '../http/api-client';
import { UserProfileRead, UserProfileUpsert } from '../models/user.model';
import { SessionDataService } from './session-data.service';

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  readonly profile = signal<UserProfileRead | null>(null);
  readonly loading = signal(false);

  private readonly sessionData = inject(SessionDataService);

  constructor() {
    this.sessionData.register(() => this.profile.set(null));
  }

  getMyProfile(): Observable<UserProfileRead> {
    this.loading.set(true);
    const generation = this.sessionData.generation;
    return withRetry(this.http.get<UserProfileRead>(`${this.baseUrl}/users/me/profile`), {
      context: 'getMyProfile',
    }).pipe(
      tap({
        next: (profile) => {
          // Perfil pedido antes de um logout não volta para a memória.
          if (generation === this.sessionData.generation) this.profile.set(profile);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      }),
    );
  }

  upsertMyProfile(data: UserProfileUpsert): Observable<UserProfileRead> {
    return this.http.put<UserProfileRead>(`${this.baseUrl}/users/me/profile`, data).pipe(
      tap((profile) => this.profile.set(profile)),
    );
  }
}
