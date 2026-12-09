import { SafeIntegerUtil } from '../../../../shared/utils/safe-integer.util';
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

import {
  TournamentGroupConfigurationResponse,
  TournamentGroupValidationResponse
} from '../../../../core/models/tournament-group.model';

interface ReadinessCheck {
  label: string;
  description: string;
  state: 'passed' | 'failed' | 'warning' | 'pending';
}

@Component({
  selector: 'app-configuration-validation',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuration-validation.html',
  styleUrl: './configuration-validation.scss'
})
export class ConfigurationValidation {

  // ==========================================
  // 1. COMPONENT INPUTS AND OUTPUTS
  // ==========================================

  @Input() configuration: TournamentGroupConfigurationResponse | null = null;
  @Input() validationResult: TournamentGroupValidationResponse | null = null;
  @Input() isValidating = false;
  @Input() isReopening = false;
  @Input() actionsBlocked = true;
  @Input() errorMessage = '';

  @Output() validateConfiguration = new EventEmitter<void>();
  @Output() reopenConfiguration = new EventEmitter<void>();

  // ==========================================
  // 2. CONFIGURATION LIFECYCLE
  // ==========================================

  get isDraft(): boolean {
    return this.configuration?.status === 'DRAFT';
  }

  get isReady(): boolean {
    return this.configuration?.status === 'READY';
  }

  get isLocked(): boolean {
    return this.configuration?.status === 'LOCKED';
  }

  get isBusy(): boolean {
    return this.isValidating || this.isReopening;
  }

  // ==========================================
  // 3. CONFIGURATION STATISTICS
  // ==========================================

  get totalLeagueMatches(): number {
    return (this.configuration?.groups ?? []).reduce((total, group) => {
      const count = group.teams.filter(team => team.status === 'ACTIVE').length;
      return total + count * (count - 1) / 2;
    }, 0);
  }

  // ==========================================
  // 4. CURRENT BACKEND VALIDATION RESULT
  // ==========================================

  get currentResult(): TournamentGroupValidationResponse | null {
    const config = this.configuration;
    const result = this.validationResult;

    if (!config || !result || this.actionsBlocked || this.isBusy ||
        result.configurationId !== config.id ||
        !SafeIntegerUtil.isValidVersion(config.version) ||
        !SafeIntegerUtil.isValidVersion(result.version) ||
        !this.isConsistentResult(result, config) ||
        result.version !== config.version || result.status !== config.status) {
      return null;
    }

    return result;
  }

  private isConsistentResult(result: TournamentGroupValidationResponse,
    config: TournamentGroupConfigurationResponse): boolean {
    const flags = [result.configurationValid, result.minimumGroupSizeSatisfied,
      result.allTeamsAllocated, result.allTeamsEligible, result.duplicateTeamsFound,
      result.balancedGroupSizes];
    if (!flags.every(value => typeof value === 'boolean') ||
        !Array.isArray(result.errors) || !Array.isArray(result.warnings) ||
        ![...result.errors, ...result.warnings].every(message => typeof message === 'string' && !!message.trim())) return false;
    const counts = [result.totalGroups, result.totalEligibleTeams, result.totalAllocatedTeams, result.totalUnallocatedTeams];
    if (!counts.every(value => SafeIntegerUtil.isValidVersion(value)) ||
        result.totalGroups !== config.totalGroups || result.totalEligibleTeams !== config.totalEligibleTeams ||
        result.totalAllocatedTeams !== config.totalAllocatedTeams || result.totalUnallocatedTeams !== config.totalUnallocatedTeams) return false;
    return result.configurationValid
      ? result.status === 'READY' && result.errors.length === 0 && result.totalGroups >= 2 &&
        result.minimumGroupSizeSatisfied && result.allTeamsAllocated && result.allTeamsEligible &&
        !result.duplicateTeamsFound && result.totalUnallocatedTeams === 0 &&
        result.totalAllocatedTeams === result.totalEligibleTeams &&
        (config.allocationMethod === 'MANUAL' || result.balancedGroupSizes)
      : result.status === 'DRAFT' && result.errors.length > 0;
  }

  get allocationProgress(): number {
    const config = this.configuration;
    if (!config || !SafeIntegerUtil.isValidVersion(config.totalEligibleTeams) ||
        !SafeIntegerUtil.isValidVersion(config.totalUnallocatedTeams) || config.totalEligibleTeams === 0) return 0;
    return Math.round(Math.max(0, Math.min(1, (config.totalEligibleTeams - config.totalUnallocatedTeams) / config.totalEligibleTeams)) * 100);
  }

  get localChecksAvailable(): boolean {
    return !!this.configuration && !this.actionsBlocked && !this.isBusy;
  }

  private get localGroupSizes(): number[] {
    return (this.configuration?.groups ?? []).map(group => group.teams.filter(team => team.status === 'ACTIVE').length);
  }

  get warnings(): string[] {
    return this.currentResult?.warnings ?? [];
  }

  get errors(): string[] {
    return this.currentResult?.errors ?? [];
  }

  get readinessChecks(): ReadinessCheck[] {
    const result = this.currentResult;
    const config = this.configuration;
    const state = (passed: boolean | undefined): ReadinessCheck['state'] =>
      passed === undefined ? 'pending' : passed ? 'passed' : 'failed';

    const local = this.localChecksAvailable;
    const sizes = local ? this.localGroupSizes : [];
    const ids = local ? (config?.groups ?? []).flatMap(group => group.teams.map(team => team.tournamentTeamId)) : [];
    const balanced = sizes.length >= 2 && Math.max(...sizes) - Math.min(...sizes) <= 1;
    return [
      {
        label: 'Minimum groups',
        description: 'At least two groups are required.',
        state: state(result ? result.totalGroups >= 2 : local ? sizes.length >= 2 : undefined)
      },
      {
        label: 'Minimum group size',
        description: 'At least two eligible teams per group.',
        state: state(result?.minimumGroupSizeSatisfied ?? (local ? sizes.length >= 2 && sizes.every(size => size >= 2) : undefined))
      },
      {
        label: 'Team allocation',
        description: 'All eligible teams must be allocated.',
        state: state(result?.allTeamsAllocated ?? (local ? config?.totalUnallocatedTeams === 0 && config.totalEligibleTeams === config.totalAllocatedTeams : undefined))
      },
      {
        label: 'Team eligibility',
        description: 'All assigned teams must be eligible.',
        state: state(result?.allTeamsEligible)
      },
      {
        label: 'Duplicate assignments',
        description: 'Each team must belong to only one group.',
        state: state(result ? !result.duplicateTeamsFound : local ? new Set(ids).size === ids.length : undefined)
      },
      {
        label: 'Group balance',
        description: 'Balanced sizes are mandatory for random allocation.',
        state: !result && (!local || sizes.length < 2) ? 'pending' : (result?.balancedGroupSizes ?? balanced) ? 'passed' :
          config?.allocationMethod === 'MANUAL' ? 'warning' : 'failed'
      }
    ];
  }

  // ==========================================
  // 5. ACTION AVAILABILITY
  // ==========================================

  private get hasSafeNextVersion(): boolean {
    const version = this.configuration?.version;
    return SafeIntegerUtil.isValidVersion(version) && SafeIntegerUtil.isValidVersion(version + 1);
  }

  get canValidate(): boolean {
    return this.isDraft && !this.isBusy && !this.actionsBlocked && this.hasSafeNextVersion;
  }

  get canReopen(): boolean {
    return this.isReady && !this.isBusy && !this.actionsBlocked && this.hasSafeNextVersion;
  }

  // ==========================================
  // 6. USER ACTIONS
  // ==========================================

  validate(): void {
    if (this.canValidate) {
      this.validateConfiguration.emit();
    }
  }

  reopen(): void {
    if (this.canReopen) {
      this.reopenConfiguration.emit();
    }
  }
}
