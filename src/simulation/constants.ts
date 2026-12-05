export const CANVAS_SIZE = 900;
export const CENTER = 450;

export const LANE_WIDTH = 44;
export const HALF_ROAD = LANE_WIDTH * 2; // 88px (total 176px road)
export const ROAD_MIN = CENTER - HALF_ROAD; // 362
export const ROAD_MAX = CENTER + HALF_ROAD; // 538

export const CROSSWALK_INNER = 358;
export const CROSSWALK_OUTER = 330;

// Unified 1D path coordinates (s from -60 to 970)
export const STOP_LINE_S = 320;
export const BOX_ENTER_S = 362;
export const BOX_EXIT_S = 542;
export const SPAWN_S = -65;
export const DESPAWN_S = 975;

// Lane center offsets from road centerline (right-hand traffic)
export const INNER_LANE_OFFSET = 22;
export const OUTER_LANE_OFFSET = 66;

export type Direction = 'N' | 'S' | 'E' | 'W';
export type VehicleType = 'sedan' | 'suv' | 'bus' | 'ambulance';

export interface VehicleSpec {
  length: number;
  width: number;
  maxSpeed: number;
  accel: number;
  decel: number;
}

export const VEHICLE_SPECS: Record<VehicleType, VehicleSpec> = {
  sedan: {
    length: 34,
    width: 18,
    maxSpeed: 156,
    accel: 122,
    decel: 220,
  },
  suv: {
    length: 40,
    width: 20,
    maxSpeed: 146,
    accel: 112,
    decel: 205,
  },
  bus: {
    length: 58,
    width: 22,
    maxSpeed: 120,
    accel: 84,
    decel: 170,
  },
  ambulance: {
    length: 48,
    width: 21,
    maxSpeed: 315,
    accel: 250,
    decel: 290,
  },
};

export const VEHICLE_PALETTE = [
  { body: '#64748b', roof: '#94a3b8', accent: '#cbd5e1' }, // Slate Silver
  { body: '#2563eb', roof: '#3b82f6', accent: '#93c5fd' }, // Electric Blue
  { body: '#0d9488', roof: '#14b8a6', accent: '#5eead4' }, // Urban Teal
  { body: '#cbd5e1', roof: '#e2e8f0', accent: '#f8fafc' }, // Pearl White
  { body: '#475569', roof: '#64748b', accent: '#94a3b8' }, // Graphite
  { body: '#dc2626', roof: '#ef4444', accent: '#fca5a5' }, // Crimson
  { body: '#d97706', roof: '#f59e0b', accent: '#fcd34d' }, // Amber Taxi/Fleet
];
