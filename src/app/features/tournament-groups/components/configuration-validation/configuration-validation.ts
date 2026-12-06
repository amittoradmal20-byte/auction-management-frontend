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
        result.version !== config.version || result.status !== config.status) {
      return null;
    }

    return result;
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

    return [
      {
        label: 'Minimum groups',
        description: 'At least two groups are required.',
        state: state(result ? result.totalGroups >= 2 : undefined)
      },
      {
        label: 'Minimum group size',
        description: 'At least two eligible teams per group.',
        state: state(result?.minimumGroupSizeSatisfied)
      },
      {
        label: 'Team allocation',
        description: 'All eligible teams must be allocated.',
        state: state(result?.allTeamsAllocated)
      },
      {
        label: 'Team eligibility',
        description: 'All assigned teams must be eligible.',
        state: state(result?.allTeamsEligible)
      },
      {
        label: 'Duplicate assignments',
        description: 'Each team must belong to only one group.',
        state: state(result ? !result.duplicateTeamsFound : undefined)
      },
      {
        label: 'Group balance',
        description: 'Balanced sizes are mandatory for random allocation.',
        state: !result ? 'pending' : result.balancedGroupSizes ? 'passed' :
          config?.allocationMethod === 'MANUAL' ? 'warning' : 'failed'
      }
    ];
  }

  // ==========================================
  // 5. ACTION AVAILABILITY
  // ==========================================

  get canValidate(): boolean {
    return this.isDraft && !this.isBusy && !this.actionsBlocked;
  }

  get canReopen(): boolean {
    return this.isReady && !this.isBusy && !this.actionsBlocked;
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
