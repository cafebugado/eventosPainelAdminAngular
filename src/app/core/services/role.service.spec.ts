import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Permissions, Role } from '../models/user.model';
import { AuthService } from './auth.service';
import { RoleService } from './role.service';

/**
 * Matriz esperada, copiada de app/rbac/permissions.py do backend (e da revisão,
 * que lá é require_role(SUPER_ADMIN, ADMIN)). Se o front divergir, a tela mostra
 * uma ação que a API recusa, ou esconde uma que ela aceita.
 */
const BACKEND: Record<keyof Permissions, Role[]> = {
  canCreateEvents: ['super_admin', 'admin', 'moderador', 'participante'],
  canEditEvents: ['super_admin', 'admin', 'moderador', 'participante'],
  canDeleteEvents: ['super_admin', 'admin', 'moderador'],
  canPublishEvents: ['super_admin', 'admin', 'moderador'],
  canReviewEvents: ['super_admin', 'admin'],
  canManageTags: ['super_admin', 'admin', 'moderador'],
  canDeleteTags: ['super_admin', 'admin', 'moderador'],
  canManageContributors: ['super_admin', 'admin'],
  canManageUsers: ['super_admin', 'admin'],
  canUploadImages: ['super_admin', 'admin', 'moderador', 'participante'],
  canSaveSettings: ['super_admin', 'admin', 'moderador'],
  canManageComunidades: ['super_admin', 'admin', 'moderador'],
  canManageGaleria: ['super_admin', 'admin', 'moderador'],
};

function permissionsOf(role: Role | null): Permissions {
  const user = role ? { id: 'u-1', email: 'pessoa@exemplo.test', role } : null;
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: AuthService, useValue: { currentUser: signal(user) } },
    ],
  });
  return TestBed.inject(RoleService).permissions();
}

describe('RoleService: matriz de permissões', () => {
  it.each<Role>(['super_admin', 'admin', 'moderador', 'participante'])(
    '%s tem exatamente as permissões que a API aceita',
    (role) => {
      const expected = Object.fromEntries(
        Object.entries(BACKEND).map(([key, roles]) => [key, roles.includes(role)]),
      );
      expect(permissionsOf(role)).toEqual(expected);
    },
  );

  it('sem sessão, nenhuma permissão', () => {
    expect(Object.values(permissionsOf(null)).some(Boolean)).toBe(false);
  });
});
