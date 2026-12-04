import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, finalize, Subscription } from 'rxjs';

import { TournamentService } from '../../core/services/tournament';
import { TournamentTeamService } from '../../core/services/tournament-team';
import { TournamentGroupService } from '../../core/services/tournament-group';
import { Tournament } from '../../core/models/tournament/tournament.model';
import { TournamentGroupConfigurationResponse } from '../../core/models/tournament-group.model';

@Component({
  selector: 'app-tournament-groups',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './tournament-groups.html',
  styleUrl: './tournament-groups.scss'
})
export class TournamentGroups implements OnInit {

  // =====================================
  // 1. DEPENDENCY INJECTION
  // =====================================
  private readonly tournamentService = inject(TournamentService);
  private readonly tournamentTeamService = inject(TournamentTeamService);
  private readonly tournamentGroupService = inject(TournamentGroupService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  // =====================================
  // 2. COMPONENT STATE
  // =====================================
  tournaments: Tournament[] = [];
  configurations: TournamentGroupConfigurationResponse[] = [];
  selectedTournamentId = '';
  activeTeamCount = 0;
  loadingTournaments = false;
  loading = false;
  tournamentErrorMessage = '';
  errorMessage = '';
  deleteErrorMessage = '';
  successMessage = '';
  deletingConfigurationId: string | null = null;
  private dataSubscription?: Subscription;
  private initialSelection = true;

  // =====================================
  // 3. INITIALIZATION
  // =====================================
  ngOnInit(): void {
    this.loadTournaments();
  }

  // =====================================
  // 4. LOAD TOURNAMENTS
  // =====================================
  loadTournaments(): void {
    if (this.loadingTournaments || this.deletingConfigurationId) return;
    this.dataSubscription?.unsubscribe();
    this.loading = false;
    this.configurations = [];
    this.activeTeamCount = 0;
    this.loadingTournaments = true;
    this.tournamentErrorMessage = '';
    this.errorMessage = '';
    this.deleteErrorMessage = '';
    this.successMessage = '';

    this.tournamentService.getAllTournaments()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.tournaments = response;
          const requestedId = this.initialSelection
            ? this.route.snapshot.queryParamMap.get('tournamentId')
            : null;
          const exists = (id: string | null) =>
            response.some(tournament => tournament.id === id);
          this.selectedTournamentId = requestedId && exists(requestedId)
            ? requestedId
            : exists(this.selectedTournamentId)
              ? this.selectedTournamentId
              : response[0]?.id ?? '';
          this.initialSelection = false;
          this.loadingTournaments = false;
          this.loadConfigurations();
        },
        error: error => {
          this.tournaments = [];
          this.selectedTournamentId = '';
          this.loadingTournaments = false;
          this.tournamentErrorMessage = this.resolveError(error, 'Unable to load tournaments. Please try again.');
        }
      });
  }

  // =====================================
  // 5. TOURNAMENT SELECTION
  // =====================================
  onTournamentChange(tournamentId: string): void {
    if (this.deletingConfigurationId || this.loadingTournaments) return;
    this.selectedTournamentId = this.tournaments.some(item => item.id === tournamentId)
      ? tournamentId : '';
    this.deleteErrorMessage = '';
    this.successMessage = '';
    this.loadConfigurations();
  }

  // =====================================
  // 6. LOAD CONFIGURATIONS AND ACTIVE TEAMS
  // =====================================
  loadConfigurations(): void {
    if (this.loadingTournaments || this.deletingConfigurationId) return;
    this.dataSubscription?.unsubscribe();
    this.configurations = [];
    this.activeTeamCount = 0;
    this.errorMessage = '';
    this.loading = false;
    if (!this.selectedTournamentId) return;

    const tournamentId = this.selectedTournamentId;
    this.loading = true;
    this.dataSubscription = forkJoin({
      configurations: this.tournamentGroupService.getConfigurationsByTournament(tournamentId),
      teams: this.tournamentTeamService.getTeamsByTournament(tournamentId)
    }).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ configurations, teams }) => {
          this.configurations = configurations;
          this.activeTeamCount = teams.filter(team => team.status === 'ACTIVE').length;
          this.loading = false;
        },
        error: error => {
          this.errorMessage = this.resolveError(error, 'Unable to load tournament groups or teams. Please try again.');
          this.loading = false;
        }
      });
  }

  // =====================================
  // 7. SUMMARY AND ALLOCATION PROGRESS
  // =====================================
  get totalConfigurations(): number { return this.configurations.length; }
  get draftCount(): number { return this.configurations.filter(item => item.status === 'DRAFT').length; }
  get readyCount(): number { return this.configurations.filter(item => item.status === 'READY').length; }
  get lockedCount(): number { return this.configurations.filter(item => item.status === 'LOCKED').length; }

  get selectedTournament(): Tournament | undefined {
    return this.tournaments.find(item => item.id === this.selectedTournamentId);
  }

  getAllocatedEligibleTeams(configuration: TournamentGroupConfigurationResponse): number {
    return Math.max(0, configuration.totalEligibleTeams - configuration.totalUnallocatedTeams);
  }

  getAllocationProgress(configuration: TournamentGroupConfigurationResponse): number {
    if (configuration.totalEligibleTeams <= 0) return 0;
    return Math.min(100, Math.round(this.getAllocatedEligibleTeams(configuration) / configuration.totalEligibleTeams * 100));
  }

  // =====================================
  // 8. DELETE CONFIGURATION
  // =====================================
  canDelete(configuration: TournamentGroupConfigurationResponse): boolean {
    return configuration.status === 'DRAFT' || configuration.status === 'READY';
  }

  deleteConfiguration(configuration: TournamentGroupConfigurationResponse): void {
    if (this.loading || this.loadingTournaments || this.deletingConfigurationId ||
        !this.canDelete(configuration) || configuration.tournamentId !== this.selectedTournamentId ||
        !this.configurations.some(item => item.id === configuration.id && item.version === configuration.version)) return;

    if (!window.confirm(`Delete configuration "${configuration.name}" and its groups and allocations? This cannot be undone.`)) return;

    this.deletingConfigurationId = configuration.id;
    this.deleteErrorMessage = '';
    this.successMessage = '';
    this.tournamentGroupService.deleteConfiguration(configuration.id, configuration.version)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => { this.deletingConfigurationId = null; })
      ).subscribe({
        next: () => {
          this.deletingConfigurationId = null;
          this.successMessage = 'Configuration deleted successfully.';
          this.loadConfigurations();
        },
        error: error => {
          this.deleteErrorMessage = this.resolveError(error, 'Unable to delete configuration. Please try again.');
          if (error?.status === 409) {
            this.deleteErrorMessage += ' Refresh the configurations before retrying.';
          }
        }
      });
  }

  // =====================================
  // 9. ERROR MESSAGE RESOLUTION
  // =====================================
  private resolveError(error: unknown, fallback: string): string {
    const response = error as { error?: { message?: unknown }; message?: unknown; status?: number } | null;
    const message = response?.error?.message;
    if (typeof message === 'string' && message.trim()) return message;
    if (error instanceof Error && response?.status === undefined) return error.message || fallback;
    return fallback;
  }
}
