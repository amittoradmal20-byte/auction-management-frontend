// Tournament Group Management API models.
// UUID and LocalDateTime values are transported as JSON strings.
// Java Long values use JSON numbers; seeds and versions must be safe integers.

// ==========================================
// 1. ENUM TYPES
// ==========================================

export type TournamentGroupConfigurationStatus = 'DRAFT' | 'READY' | 'LOCKED';
export type GroupAllocationMethod = 'MANUAL' | 'RANDOM';

// ==========================================
// 2. REQUEST INTERFACES
// ==========================================

export interface TournamentGroupConfigurationCreateRequest {
  tournamentId: string;
  name: string;
  description?: string | null;
  numberOfGroups: number;
}

export interface TournamentGroupConfigurationUpdateRequest {
  expectedVersion: number;
  name: string;
  description?: string | null;
}

export interface TournamentGroupCreateRequest {
  expectedVersion: number;
  name: string;
  description?: string | null;
  displayOrder: number;
}

export interface TournamentGroupUpdateRequest {
  expectedVersion: number;
  name: string;
  description?: string | null;
  displayOrder: number;
}

export interface TournamentGroupVersionRequest {
  expectedVersion: number;
}

export interface TournamentGroupAllocationItemRequest {
  groupId: string;
  tournamentTeamIds: string[];
}

export interface TournamentGroupAllocationRequest {
  expectedVersion: number;
  groups: TournamentGroupAllocationItemRequest[];
}

export interface TournamentGroupRandomAllocationPreviewRequest {
  expectedVersion: number;
  randomSeed?: number | null;
}

export interface TournamentGroupRandomAllocationConfirmRequest {
  expectedVersion: number;
  randomSeed: number;
  groups: TournamentGroupAllocationItemRequest[];
}

// ==========================================
// 3. RESPONSE INTERFACES
// ==========================================

export interface TournamentGroupTeamResponse {
  id: string | null;
  configurationId: string;
  groupId: string;
  displayOrder: number;
  tournamentTeamId: string;
  teamId: string;
  teamName: string;
  teamShortName: string | null;
  teamLogoUrl: string | null;
  status: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface TournamentGroupEligibleTeamResponse {
  tournamentTeamId: string;
  teamId: string;
  teamName: string;
  teamShortName: string | null;
  teamLogoUrl: string | null;
  status: string;
  groupId: string | null;
  groupName: string | null;
  allocated: boolean;
}

export interface TournamentGroupResponse {
  id: string;
  configurationId: string;
  name: string;
  description: string | null;
  displayOrder: number;
  totalTeams: number;
  teams: TournamentGroupTeamResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface TournamentGroupConfigurationResponse {
  id: string;
  tournamentId: string;
  tournamentName: string;
  name: string;
  description: string | null;
  status: TournamentGroupConfigurationStatus;
  allocationMethod: GroupAllocationMethod;
  randomSeed: number | null;
  version: number;
  totalGroups: number;
  totalEligibleTeams: number;
  totalAllocatedTeams: number;
  totalUnallocatedTeams: number;
  groups: TournamentGroupResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface TournamentGroupAllocationResponse {
  configurationId: string;
  version: number;
  allocationMethod: GroupAllocationMethod;
  randomSeed: number | null;
  status: TournamentGroupConfigurationStatus;
  totalGroups: number;
  totalEligibleTeams: number;
  totalAllocatedTeams: number;
  totalUnallocatedTeams: number;
  groups: TournamentGroupResponse[];
  unallocatedTeams: TournamentGroupEligibleTeamResponse[];
}

export interface TournamentGroupRandomAllocationPreviewResponse {
  configurationId: string;
  expectedVersion: number;
  randomSeed: number;
  previewSuccessful: boolean;
  totalGroups: number;
  totalEligibleTeams: number;
  totalAllocatedTeams: number;
  totalUnallocatedTeams: number;
  balancedGroupSizes: boolean;
  groups: TournamentGroupResponse[];
  warnings: string[];
  errors: string[];
}

export interface TournamentGroupValidationResponse {
  configurationId: string;
  status: TournamentGroupConfigurationStatus;
  version: number;
  configurationValid: boolean;
  totalGroups: number;
  totalEligibleTeams: number;
  totalAllocatedTeams: number;
  totalUnallocatedTeams: number;
  duplicateTeamsFound: boolean;
  allTeamsEligible: boolean;
  minimumGroupSizeSatisfied: boolean;
  allTeamsAllocated: boolean;
  balancedGroupSizes: boolean;
  warnings: string[];
  errors: string[];
}
