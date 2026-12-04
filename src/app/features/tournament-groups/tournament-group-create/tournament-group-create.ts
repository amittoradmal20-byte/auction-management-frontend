import { Component, OnInit, DestroyRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators, ValidatorFn } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { TournamentService } from '../../../core/services/tournament';
import { TournamentTeamService } from '../../../core/services/tournament-team';
import { TournamentGroupService } from '../../../core/services/tournament-group';
import { Tournament } from '../../../core/models/tournament/tournament.model';
import {
  TournamentGroupConfigurationCreateRequest,
  TournamentGroupConfigurationResponse
} from '../../../core/models/tournament-group.model';

const nonBlank: ValidatorFn = control =>
  typeof control.value === 'string' && control.value.trim().length > 0
    ? null : { blank: true };

const integerValidator: ValidatorFn = control =>
  Number.isSafeInteger(control.value) ? null : { integer: true };

@Component({
  selector: 'app-tournament-group-create',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './tournament-group-create.html',
  styleUrl: './tournament-group-create.scss'
})
export class TournamentGroupCreate implements OnInit {

  // =====================================
  // 1. DEPENDENCY INJECTION
  // =====================================
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly tournamentService = inject(TournamentService);
  private readonly tournamentTeamService = inject(TournamentTeamService);
  private readonly tournamentGroupService = inject(TournamentGroupService);

  // =====================================
  // 2. COMPONENT STATE
  // =====================================
  tournaments: Tournament[] = [];
  activeTeamCount: number | null = null;
  loadingTournaments = false;
  loadingTeams = false;
  isSubmitting = false;
  tournamentErrorMessage = '';
  teamErrorMessage = '';
  errorMessage = '';
  savedConfiguration: TournamentGroupConfigurationResponse | null = null;
  private teamSubscription?: Subscription;

  // =====================================
  // 3. REACTIVE FORM
  // =====================================
  configurationForm = this.fb.nonNullable.group({
    tournamentId: ['', Validators.required],
    name: ['', [Validators.required, nonBlank, Validators.maxLength(150)]],
    description: ['', Validators.maxLength(500)],
    numberOfGroups: [2, [Validators.required, integerValidator, Validators.min(2)]]
  });

  // =====================================
  // 4. INITIALIZATION
  // =====================================
  ngOnInit(): void {
    this.configurationForm.controls.tournamentId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.onTournamentChange());
    this.loadTournaments();
  }

  // =====================================
  // 5. DERIVED STATE
  // =====================================
  get selectedTournamentId(): string {
    return this.configurationForm.controls.tournamentId.value;
  }

  get selectedTournament(): Tournament | undefined {
    return this.tournaments.find(t => t.id === this.selectedTournamentId);
  }

  get maximumGroups(): number {
    return Math.floor((this.selectedTournament?.maxTeams ?? 0) / 2);
  }

  get canSubmit(): boolean {
    return this.configurationForm.valid && !!this.selectedTournament &&
      this.maximumGroups >= 2 && !this.loadingTournaments &&
      !this.loadingTeams && !this.tournamentErrorMessage &&
      !this.teamErrorMessage && this.activeTeamCount !== null &&
      !this.isSubmitting && !this.savedConfiguration;
  }

  get insufficientActiveTeams(): boolean {
    return this.activeTeamCount !== null &&
      this.activeTeamCount < 2 * this.configurationForm.controls.numberOfGroups.value;
  }

  // =====================================
  // 6. LOAD TOURNAMENTS
  // =====================================
  loadTournaments(): void {
    if (this.loadingTournaments || this.isSubmitting || this.savedConfiguration) return;
    this.loadingTournaments = true;
    this.tournamentErrorMessage = '';
    this.tournamentService.getAllTournaments()
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loadingTournaments = false))
      .subscribe({
        next: tournaments => {
          this.tournaments = tournaments;
          const requestedId = this.selectedTournamentId || this.route.snapshot.queryParamMap.get('tournamentId');
          const selectedId = tournaments.find(t => t.id === requestedId)?.id ?? tournaments[0]?.id ?? '';
          this.configurationForm.controls.tournamentId.setValue(selectedId);
        },
        error: error => {
          this.tournamentErrorMessage = this.resolveError(error, 'Unable to load tournaments.');
        }
      });
  }

  // =====================================
  // 7. TOURNAMENT SELECTION AND GROUP LIMITS
  // =====================================
  private onTournamentChange(): void {
    this.errorMessage = '';
    const control = this.configurationForm.controls.numberOfGroups;
    control.setValidators([
      Validators.required, integerValidator, Validators.min(2), Validators.max(this.maximumGroups)
    ]);
    if (control.value > this.maximumGroups) {
      control.setValue(Math.max(2, this.maximumGroups), { emitEvent: false });
    }
    control.updateValueAndValidity({ emitEvent: false });
    this.loadTournamentTeams();
  }

  loadTournamentTeams(): void {
    if (this.isSubmitting || this.savedConfiguration) return;
    this.teamSubscription?.unsubscribe();
    this.activeTeamCount = null;
    this.teamErrorMessage = '';
    this.loadingTeams = false;
    if (!this.selectedTournament) return;
    this.loadingTeams = true;
    this.teamSubscription = this.tournamentTeamService.getTeamsByTournament(this.selectedTournamentId)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loadingTeams = false))
      .subscribe({
        next: teams => this.activeTeamCount = teams.filter(team => team.status === 'ACTIVE').length,
        error: error => this.teamErrorMessage = this.resolveError(error, 'Unable to load tournament teams.')
      });
  }

  // =====================================
  // 8. INFORMATIONAL GROUP DISTRIBUTION
  // =====================================
  get estimatedGroups(): { name: string; teamCount: number; leagueMatches: number }[] {
    const count = this.configurationForm.controls.numberOfGroups.value;
    if (this.activeTeamCount === null || !this.selectedTournament ||
        !Number.isSafeInteger(count) || count < 2 || count > this.maximumGroups) return [];
    const base = Math.floor(this.activeTeamCount / count);
    const remainder = this.activeTeamCount % count;
    return Array.from({ length: count }, (_, index) => {
      const teamCount = base + (index < remainder ? 1 : 0);
      return { name: this.groupName(index), teamCount, leagueMatches: teamCount * (teamCount - 1) / 2 };
    });
  }

  get estimatedLeagueMatches(): number {
    return this.estimatedGroups.reduce((sum, group) => sum + group.leagueMatches, 0);
  }

  private groupName(index: number): string {
    let name = '';
    for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) {
      name = String.fromCharCode(65 + (value - 1) % 26) + name;
    }
    return `Group ${name}`;
  }

  // =====================================
  // 9. CREATE CONFIGURATION
  // =====================================
  createConfiguration(): void {
    if (!this.canSubmit) {
      this.configurationForm.markAllAsTouched();
      return;
    }
    const value = this.configurationForm.getRawValue();
    const request: TournamentGroupConfigurationCreateRequest = {
      tournamentId: value.tournamentId,
      name: value.name.trim(),
      description: value.description.trim() || null,
      numberOfGroups: value.numberOfGroups
    };
    this.isSubmitting = true;
    this.errorMessage = '';
    this.configurationForm.disable({ emitEvent: false });
    this.tournamentGroupService.createConfiguration(request)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.isSubmitting = false;
        if (!this.savedConfiguration) this.configurationForm.enable({ emitEvent: false });
      }))
      .subscribe({
        next: response => {
          this.savedConfiguration = response;
          this.openCreatedConfiguration();
        },
        error: error => this.errorMessage = this.resolveError(error, 'Unable to create configuration. Please verify the list before retrying if the request outcome is uncertain.')
      });
  }

  // =====================================
  // 10. NAVIGATION AND ERROR HANDLING
  // =====================================
  openCreatedConfiguration(): void {
    if (!this.savedConfiguration) return;
    void this.router.navigate(['/tournament-groups', this.savedConfiguration.id])
      .then(success => {
        if (!success) this.errorMessage = 'Configuration saved. Please open its details again.';
      })
      .catch(() => this.errorMessage = 'Configuration saved. Unable to open details. Please try again.');
  }

  private resolveError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && typeof error.error?.message === 'string') {
      return error.error.message;
    }
    return fallback;
  }
}
