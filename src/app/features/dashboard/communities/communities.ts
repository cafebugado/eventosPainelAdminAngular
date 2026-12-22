import { Component, OnInit, inject, ChangeDetectionStrategy, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { CommunityRead } from '../../../core/models/community.model';
import { CommunityService } from '../../../core/services/community.service';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { NotificationService } from '../../../shared/services/notification.service';
import {
  CommunityFormDialog,
  CommunityFormDialogData,
  CommunityFormDialogResult,
} from './community-form-dialog/community-form-dialog';
import { LoadError } from '../../../shared/components/load-error/load-error';

@Component({
  selector: 'app-communities',
  imports: [LoadError, MatButtonModule, MatCardModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './communities.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './communities.scss',
})
export class Communities implements OnInit {
  private readonly communityService = inject(CommunityService);
  private readonly dialog = inject(MatDialog);
  private readonly notification = inject(NotificationService);

  readonly communities = this.communityService.communities;
  readonly loading = this.communityService.loading;
  readonly loadError = signal(false);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loadError.set(false);
    this.communityService.getCommunities().subscribe({ error: () => this.loadError.set(true) });
  }

  openCreateDialog(): void {
    this.openFormDialog({});
  }

  openEditDialog(community: CommunityRead): void {
    this.openFormDialog({ community });
  }

  private openFormDialog(data: CommunityFormDialogData): void {
    // O diálogo faz o salvamento e só fecha com `true` em caso de sucesso.
    const ref = this.dialog.open<CommunityFormDialog, CommunityFormDialogData, CommunityFormDialogResult>(
      CommunityFormDialog,
      { data },
    );

    ref.afterClosed().subscribe((saved) => {
      if (!saved) return;

      this.notification.showNotification(
        data.community ? 'Comunidade atualizada com sucesso' : 'Comunidade criada com sucesso',
        'success',
      );
      this.load();
    });
  }

  deleteCommunity(community: CommunityRead): void {
    const ref = this.dialog.open(ConfirmDialog, {
      data: {
        title: 'Excluir comunidade',
        message: `Tem certeza que deseja excluir a comunidade "${community.nome}"?`,
      },
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) return;

      this.communityService.deleteCommunity(community.id).subscribe({
        next: () => {
          this.notification.showNotification('Comunidade excluída com sucesso', 'success');
          this.load();
        },
      });
    });
  }
}
