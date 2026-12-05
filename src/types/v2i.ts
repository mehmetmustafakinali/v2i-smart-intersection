export type LightColor = 'R' | 'Y' | 'G';

export type IntersectionMode = 'NORMAL' | 'CLEARING' | 'ALL_RED' | 'EMERGENCY';

export type EmergencyLane = 'NONE' | 'A' | 'B';

export type V2ICommand = 'A' | 'B' | 'N';

export interface IntersectionState {
  lightA: LightColor;
  lightB: LightColor;
  mode: IntersectionMode;
  lane: EmergencyLane;
  remainingMs: number;
  phaseTotalMs: number;
  source: 'demo' | 'hardware';
  updatedAt: number;
}

export interface EventLogEntry {
  id: string;
  timestamp: string;
  category: 'SYSTEM' | 'TX' | 'PHASE' | 'AMBULANCE' | 'ERROR';
  message: string;
}

export interface SerialLogEntry {
  id: string;
  timestamp: string;
  direction: 'RX' | 'TX' | 'SYS';
  raw: string;
  simulated?: boolean;
}

export interface KpiStats {
  passedAmbulances: number;
  estimatedTimeSavedSec: number;
  activeVehicles: number;
  averageWaitSec: number;
}
