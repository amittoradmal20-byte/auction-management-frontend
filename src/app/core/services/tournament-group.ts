import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, throwError, map, defer, throwIfEmpty } from 'rxjs';

import { SafeIntegerUtil } from '../../shared/utils/safe-integer.util';

import { API_CONFIG } from '../config/api.config';

import {
  TournamentGroupAllocationRequest,
  TournamentGroupAllocationResponse,
  TournamentGroupConfigurationCreateRequest,
  TournamentGroupConfigurationResponse,
  TournamentGroupConfigurationUpdateRequest,
  TournamentGroupCreateRequest,
  TournamentGroupEligibleTeamResponse,
  TournamentGroupRandomAllocationConfirmRequest,
  TournamentGroupRandomAllocationPreviewRequest,
  TournamentGroupRandomAllocationPreviewResponse,
  TournamentGroupResponse,
  TournamentGroupUpdateRequest,
  TournamentGroupValidationResponse,
  TournamentGroupVersionRequest
} from '../models/tournament-group.model';

@Injectable({ providedIn: 'root' })
export class TournamentGroupService {

  private readonly http = inject(HttpClient);

  private readonly apiUrl =
    `${API_CONFIG.BASE_URL}/tournament-group-configurations`;

  // =====================================
  // 1. CREATE CONFIGURATION
  // =====================================

  createConfiguration(
    request: TournamentGroupConfigurationCreateRequest
  ): Observable<TournamentGroupConfigurationResponse> {

    return this.http.post<TournamentGroupConfigurationResponse>(
      this.apiUrl,
      request
    );
  }

  // =====================================
  // 2. GET CONFIGURATION
  // =====================================

  getConfiguration(
    configurationId: string
  ): Observable<TournamentGroupConfigurationResponse> {

    return this.http.get<TournamentGroupConfigurationResponse>(
      `${this.apiUrl}/${configurationId}`
    );
  }

  // =====================================
  // 3. GET CONFIGURATIONS BY TOURNAMENT
  // =====================================

  getConfigurationsByTournament(
    tournamentId: string
  ): Observable<TournamentGroupConfigurationResponse[]> {

    return this.http.get<TournamentGroupConfigurationResponse[]>(
      `${this.apiUrl}/tournament/${tournamentId}`
    );
  }

  // =====================================
  // 4. UPDATE CONFIGURATION
  // =====================================

  updateConfiguration(
    configurationId: string,
    request: TournamentGroupConfigurationUpdateRequest
  ): Observable<TournamentGroupConfigurationResponse> {

    if (!SafeIntegerUtil.isValidVersion(request.expectedVersion)) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    return this.http.put<TournamentGroupConfigurationResponse>(
      `${this.apiUrl}/${configurationId}`,
      request
    );
  }

  // =====================================
  // 5. DELETE CONFIGURATION
  // =====================================

  deleteConfiguration(
    configurationId: string,
    expectedVersion: number
  ): Observable<void> {

    if (!SafeIntegerUtil.isValidVersion(expectedVersion)) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    const params = new HttpParams().set('expectedVersion', String(expectedVersion));

    return this.http.delete<void>(
      `${this.apiUrl}/${configurationId}`,
      { params }
    );
  }

  // =====================================
  // 6. CREATE GROUP
  // =====================================

  createGroup(
    configurationId: string,
    request: TournamentGroupCreateRequest
  ): Observable<TournamentGroupResponse> {

    if (!SafeIntegerUtil.isValidVersion(request.expectedVersion)) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    return this.http.post<TournamentGroupResponse>(
      `${this.apiUrl}/${configurationId}/groups`,
      request
    );
  }

  // =====================================
  // 7. GET GROUPS
  // =====================================

  getGroups(
    configurationId: string
  ): Observable<TournamentGroupResponse[]> {

    return this.http.get<TournamentGroupResponse[]>(
      `${this.apiUrl}/${configurationId}/groups`
    );
  }

  // =====================================
  // 8. GET GROUP
  // =====================================

  getGroup(
    configurationId: string,
    groupId: string
  ): Observable<TournamentGroupResponse> {

    return this.http.get<TournamentGroupResponse>(
      `${this.apiUrl}/${configurationId}/groups/${groupId}`
    );
  }

  // =====================================
  // 9. UPDATE GROUP
  // =====================================

  updateGroup(
    configurationId: string,
    groupId: string,
    request: TournamentGroupUpdateRequest
  ): Observable<TournamentGroupResponse> {

    if (!SafeIntegerUtil.isValidVersion(request.expectedVersion)) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    return this.http.put<TournamentGroupResponse>(
      `${this.apiUrl}/${configurationId}/groups/${groupId}`,
      request
    );
  }

  // =====================================
  // 10. DELETE GROUP
  // =====================================

  deleteGroup(
    configurationId: string,
    groupId: string,
    expectedVersion: number
  ): Observable<void> {

    if (!SafeIntegerUtil.isValidVersion(expectedVersion)) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    const params = new HttpParams().set('expectedVersion', String(expectedVersion));

    return this.http.delete<void>(
      `${this.apiUrl}/${configurationId}/groups/${groupId}`,
      { params }
    );
  }

  // =====================================
  // 11. GET ELIGIBLE TEAMS
  // =====================================

  getEligibleTeams(
    configurationId: string
  ): Observable<TournamentGroupEligibleTeamResponse[]> {

    return this.http.get<TournamentGroupEligibleTeamResponse[]>(
      `${this.apiUrl}/${configurationId}/eligible-teams`
    );
  }

  // =====================================
  // 12. GET UNALLOCATED TEAMS
  // =====================================

  getUnallocatedTeams(
    configurationId: string
  ): Observable<TournamentGroupEligibleTeamResponse[]> {

    return this.http.get<TournamentGroupEligibleTeamResponse[]>(
      `${this.apiUrl}/${configurationId}/unallocated-teams`
    );
  }

  // =====================================
  // 13. GET ALLOCATION
  // =====================================

  getAllocation(
    configurationId: string
  ): Observable<TournamentGroupAllocationResponse> {

    return this.http.get<TournamentGroupAllocationResponse>(
      `${this.apiUrl}/${configurationId}/allocations`
    );
  }

  // =====================================
  // 14. SAVE MANUAL ALLOCATION
  // =====================================

  saveManualAllocation(
    configurationId: string,
    request: TournamentGroupAllocationRequest
  ): Observable<TournamentGroupAllocationResponse> {

    if (!SafeIntegerUtil.isValidVersion(request.expectedVersion)) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    return this.http.put<TournamentGroupAllocationResponse>(
      `${this.apiUrl}/${configurationId}/allocations`,
      request
    );
  }

  // =====================================
  // 15. PREVIEW RANDOM ALLOCATION
  // =====================================

  previewRandomAllocation(
    configurationId: string,
    request: TournamentGroupRandomAllocationPreviewRequest
  ): Observable<TournamentGroupRandomAllocationPreviewResponse> {

    if (!request || !SafeIntegerUtil.isValidVersion(request.expectedVersion)) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    if (request.randomSeed != null && !SafeIntegerUtil.isValidRandomSeed(request.randomSeed)) {
      return throwError(() => new Error('Random seed must be a safe integer.'));
    }

    if (typeof configurationId !== 'string' || !configurationId.trim()) {
      return throwError(() => new Error('Configuration ID is required.'));
    }

    const expectedVersion = request.expectedVersion;
    let randomSeed: number;

    try {
      randomSeed = SafeIntegerUtil.resolveRandomSeed(request.randomSeed);
    } catch (error) {
      return throwError(() => error);
    }

    return this.http.post<TournamentGroupRandomAllocationPreviewResponse>(
      `${this.apiUrl}/${configurationId}/allocations/random/preview`,
      { expectedVersion, randomSeed }
    ).pipe(
      map(response => {
        if (!response || response.configurationId !== configurationId) {
          throw new Error('Random allocation preview returned an invalid configuration.');
        }

        if (!SafeIntegerUtil.isValidVersion(response.expectedVersion) ||
            response.expectedVersion !== expectedVersion) {
          throw new Error('Random allocation preview returned an invalid or unexpected version.');
        }

        if (!SafeIntegerUtil.isValidRandomSeed(response.randomSeed) ||
            response.randomSeed !== randomSeed) {
          throw new Error('Random allocation preview returned an invalid or unexpected seed.');
        }

        if (typeof response.previewSuccessful !== 'boolean' ||
            !Array.isArray(response.groups) ||
            !Array.isArray(response.errors) || !response.errors.every(item => typeof item === 'string') ||
            !Array.isArray(response.warnings) || !response.warnings.every(item => typeof item === 'string')) {
          throw new Error('Random allocation preview returned a malformed response.');
        }

        return response;
      })
    );
  }

  // =====================================
  // 16. CONFIRM RANDOM ALLOCATION
  // =====================================

  confirmRandomAllocation(
    configurationId: string,
    request: TournamentGroupRandomAllocationConfirmRequest
  ): Observable<TournamentGroupAllocationResponse> {

    if (!request || !SafeIntegerUtil.isValidVersion(request.expectedVersion)) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    if (!SafeIntegerUtil.isValidRandomSeed(request.randomSeed)) {
      return throwError(() => new Error('Random seed must be a safe integer.'));
    }

    if (typeof configurationId !== 'string' || !configurationId.trim()) {
      return throwError(() => new Error('Configuration ID is required.'));
    }

    const expectedVersion = request.expectedVersion;
    const randomSeed = request.randomSeed;
    if (!SafeIntegerUtil.isValidVersion(expectedVersion + 1)) {
      return throwError(() => new Error('Next configuration version exceeds the safe integer range.'));
    }

    return this.http.post<TournamentGroupAllocationResponse>(
      `${this.apiUrl}/${configurationId}/allocations/random/confirm`,
      request
    ).pipe(map(response => {
      if (!response || response.configurationId !== configurationId ||
          !SafeIntegerUtil.isValidVersion(response.version) ||
          response.version !== expectedVersion + 1 ||
          response.allocationMethod !== 'RANDOM' || response.status !== 'DRAFT' ||
          !SafeIntegerUtil.isValidRandomSeed(response.randomSeed) ||
          response.randomSeed !== randomSeed ||
          !Array.isArray(response.groups) || !Array.isArray(response.unallocatedTeams)) {
        throw new Error('Unable to verify random allocation confirmation response. The save may have succeeded.');
      }
      return response;
    }));
  }

  // =====================================
  // 17. VALIDATE CONFIGURATION
  // =====================================

  validateConfiguration(
    configurationId: string,
    request: TournamentGroupVersionRequest
  ): Observable<TournamentGroupValidationResponse> {

    if (typeof configurationId !== 'string' || !configurationId.trim()) {
      return throwError(() => new Error('Configuration ID is required.'));
    }

    if (!request || !SafeIntegerUtil.isValidVersion(request.expectedVersion)) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    const expectedVersion = request.expectedVersion;
    if (!SafeIntegerUtil.isValidVersion(expectedVersion + 1)) {
      return throwError(() => new Error('Next configuration version exceeds the safe integer range.'));
    }

    return defer(() => this.http.post<TournamentGroupValidationResponse>(
      `${this.apiUrl}/${configurationId}/validate`,
      { expectedVersion }
    )).pipe(
      throwIfEmpty(() => new Error('Empty validation response. Refresh to verify the configuration.')),
      map(response => {
        if (!response || response.configurationId !== configurationId ||
            typeof response.configurationValid !== 'boolean' ||
            !SafeIntegerUtil.isValidVersion(response.version) ||
            response.version !== expectedVersion + (response.configurationValid ? 1 : 0) ||
            response.status !== (response.configurationValid ? 'READY' : 'DRAFT') ||
            !Array.isArray(response.warnings) || !response.warnings.every(item => typeof item === 'string') ||
            !Array.isArray(response.errors) || !response.errors.every(item => typeof item === 'string') ||
            ![response.totalGroups, response.totalEligibleTeams, response.totalAllocatedTeams,
              response.totalUnallocatedTeams].every(value => SafeIntegerUtil.isValidVersion(value)) ||
            ![response.duplicateTeamsFound, response.allTeamsEligible, response.minimumGroupSizeSatisfied,
              response.allTeamsAllocated, response.balancedGroupSizes].every(value => typeof value === 'boolean')) {
          throw new Error('Unable to verify validation response. Refresh to verify the configuration.');
        }

        if (response.configurationValid && (
            response.errors.length !== 0 || response.totalGroups < 2 ||
            response.totalUnallocatedTeams !== 0 ||
            response.totalAllocatedTeams !== response.totalEligibleTeams ||
            response.duplicateTeamsFound || !response.allTeamsEligible ||
            !response.minimumGroupSizeSatisfied || !response.allTeamsAllocated)) {
          throw new Error('Validation response contains inconsistent readiness results. Refresh the configuration.');
        }

        return response;
      })
    );
  }

  // =====================================
  // 18. REOPEN CONFIGURATION
  // =====================================

  reopenConfiguration(
    configurationId: string,
    request: TournamentGroupVersionRequest
  ): Observable<TournamentGroupConfigurationResponse> {

    if (typeof configurationId !== 'string' || !configurationId.trim()) {
      return throwError(() => new Error('Configuration ID is required.'));
    }

    if (!request || !SafeIntegerUtil.isValidVersion(request.expectedVersion)) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    const expectedVersion = request.expectedVersion;
    if (!SafeIntegerUtil.isValidVersion(expectedVersion + 1)) {
      return throwError(() => new Error('Next configuration version exceeds the safe integer range.'));
    }

    return defer(() => this.http.post<TournamentGroupConfigurationResponse>(
      `${this.apiUrl}/${configurationId}/reopen`,
      { expectedVersion }
    )).pipe(
      throwIfEmpty(() => new Error('Empty reopen response. Refresh to verify the configuration.')),
      map(response => {
        if (!response || response.id !== configurationId ||
            response.status !== 'DRAFT' ||
            !SafeIntegerUtil.isValidVersion(response.version) ||
            response.version !== expectedVersion + 1 ||
            !Array.isArray(response.groups) ||
            ![response.totalGroups, response.totalEligibleTeams, response.totalAllocatedTeams,
              response.totalUnallocatedTeams].every(value => SafeIntegerUtil.isValidVersion(value)) ||
            response.groups.length !== response.totalGroups ||
            (response.allocationMethod !== 'MANUAL' && response.allocationMethod !== 'RANDOM') ||
            (response.randomSeed !== null && !SafeIntegerUtil.isValidRandomSeed(response.randomSeed))) {
          throw new Error('Unable to verify reopen response. The update may have succeeded. Refresh the configuration.');
        }

        return response;
      })
    );
  }
}
