import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';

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

    if (!Number.isSafeInteger(request.expectedVersion) || request.expectedVersion < 0) {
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

    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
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

    if (!Number.isSafeInteger(request.expectedVersion) || request.expectedVersion < 0) {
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

    if (!Number.isSafeInteger(request.expectedVersion) || request.expectedVersion < 0) {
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

    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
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

    if (!Number.isSafeInteger(request.expectedVersion) || request.expectedVersion < 0) {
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

    if (!Number.isSafeInteger(request.expectedVersion) || request.expectedVersion < 0) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    if (request.randomSeed != null && !Number.isSafeInteger(request.randomSeed)) {
      return throwError(() => new Error('Random seed must be a safe integer.'));
    }

    return this.http.post<TournamentGroupRandomAllocationPreviewResponse>(
      `${this.apiUrl}/${configurationId}/allocations/random/preview`,
      request
    );
  }

  // =====================================
  // 16. CONFIRM RANDOM ALLOCATION
  // =====================================

  confirmRandomAllocation(
    configurationId: string,
    request: TournamentGroupRandomAllocationConfirmRequest
  ): Observable<TournamentGroupAllocationResponse> {

    if (!Number.isSafeInteger(request.expectedVersion) || request.expectedVersion < 0) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    if (!Number.isSafeInteger(request.randomSeed)) {
      return throwError(() => new Error('Random seed must be a safe integer.'));
    }

    return this.http.post<TournamentGroupAllocationResponse>(
      `${this.apiUrl}/${configurationId}/allocations/random/confirm`,
      request
    );
  }

  // =====================================
  // 17. VALIDATE CONFIGURATION
  // =====================================

  validateConfiguration(
    configurationId: string,
    request: TournamentGroupVersionRequest
  ): Observable<TournamentGroupValidationResponse> {

    if (!Number.isSafeInteger(request.expectedVersion) || request.expectedVersion < 0) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    return this.http.post<TournamentGroupValidationResponse>(
      `${this.apiUrl}/${configurationId}/validate`,
      request
    );
  }

  // =====================================
  // 18. REOPEN CONFIGURATION
  // =====================================

  reopenConfiguration(
    configurationId: string,
    request: TournamentGroupVersionRequest
  ): Observable<TournamentGroupConfigurationResponse> {

    if (!Number.isSafeInteger(request.expectedVersion) || request.expectedVersion < 0) {
      return throwError(() => new Error('Expected version must be a non-negative safe integer.'));
    }

    return this.http.post<TournamentGroupConfigurationResponse>(
      `${this.apiUrl}/${configurationId}/reopen`,
      request
    );
  }
}
