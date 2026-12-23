import { Component, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { ROLE_LABELS, Role, UserRoleRead } from '../../../core/models/user.model';
import { AuthService } from '../../../core/services/auth.service';
import { RoleService } from '../../../core/services/role.service';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { RoleLabelPipe } from '../../../shared/pipes/role-label.pipe';
import { NotificationService } from '../../../shared/services/notification.service';
import { LoadError } from '../../../shared/components/load-error/load-error';

/** O que a pessoa passa a poder fazer ao ser promovida. */
const PROMOTION_NOTES: Partial<Record<Role, string>> = {
  admin:
    'Como Administrador, ela passa a poder revisar, publicar e excluir eventos de qualquer pessoa e cuidar de contribuintes.',
  super_admin:
    'Como Super Admin, ela passa a poder fazer tudo no painel, inclusive mudar a permissão e remover o acesso de qualquer pessoa.',
};

@Component({
  selector: 'app-users',
  imports: [
    LoadError,
    MatButtonModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTableModule,
    RoleLabelPipe,
  ],
  templateUrl: './users.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './users.scss',
})
export class Users implements OnInit {
  private readonly roleService = inject(RoleService);
  private readonly authService = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly notification = inject(NotificationService);

  readonly roles: Role[] = ['super_admin', 'admin', 'moderador', 'participante'];
  readonly users = signal<UserRoleRead[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  /** Linhas com mudança de permissão em andamento. */
  readonly updatingUserIds = signal<ReadonlySet<string>>(new Set());
  readonly columns = ['nome', 'email', 'role', 'acoes'];

  readonly currentUserId = this.authService.currentUser()?.id;
  readonly isSuperAdmin = this.roleService.role() === 'super_admin';

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.roleService.getUsers().subscribe({
      next: (users) => {
        this.users.set(users);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }

  isCurrentUser(user: UserRoleRead): boolean {
    return user.user_id === this.currentUserId;
  }

  isUpdating(user: UserRoleRead): boolean {
    return this.updatingUserIds().has(user.user_id);
  }

  changeRole(user: UserRoleRead, role: Role, select: MatSelect): void {
    if (role === user.role) return;

    // Com a lista fechada, a seta e a digitação trocam o valor a cada tecla. Em vez de
    // perguntar a cada passo, volta ao valor real e abre a lista para a pessoa escolher.
    if (!select.panelOpen) {
      select.value = user.role;
      // Depois de emitir a mudança, o próprio MatSelect fecha a lista: abre só depois disso.
      queueMicrotask(() => select.open());
      return;
    }

    const name =
      [user.nome, user.sobrenome].filter(Boolean).join(' ') || user.email || user.user_id;
    // `roles` vai da maior para a menor permissão.
    const promoted = this.roles.indexOf(role) < this.roles.indexOf(user.role);
    const note = promoted ? PROMOTION_NOTES[role] : undefined;
    const ref = this.dialog.open(ConfirmDialog, {
      data: {
        title: 'Mudar permissão',
        message:
          `Mudar a permissão de "${name}" de ${ROLE_LABELS[user.role]} para ${ROLE_LABELS[role]}?` +
          (note ? ` ${note}` : ''),
        confirmLabel: 'Mudar permissão',
      },
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) {
        select.value = user.role;
        return;
      }

      this.setUpdating(user, true);
      this.roleService.assignUserRole(user.user_id, role).subscribe({
        next: () => {
          this.setUpdating(user, false);
          this.notification.showNotification('Permissão atualizada com sucesso', 'success');
          this.loadUsers();
        },
        error: () => {
          this.setUpdating(user, false);
          select.value = user.role;
        },
      });
    });
  }

  private setUpdating(user: UserRoleRead, updating: boolean): void {
    this.updatingUserIds.update((ids) => {
      const next = new Set(ids);
      if (updating) next.add(user.user_id);
      else next.delete(user.user_id);
      return next;
    });
  }

  removeRole(user: UserRoleRead): void {
    const ref = this.dialog.open(ConfirmDialog, {
      data: {
        title: 'Remover acesso',
        message: `Tem certeza que deseja remover o acesso de "${user.nome ?? user.email ?? user.user_id}"?`,
      },
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) return;

      this.roleService.removeUserRole(user.user_id).subscribe({
        next: () => {
          this.notification.showNotification('Acesso removido com sucesso', 'success');
          this.loadUsers();
        },
      });
    });
  }
}
