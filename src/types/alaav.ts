export type CapacityStatus = 'green' | 'yellow' | 'red';

export type FreshnessTier = 'fresh' | 'aging' | 'stale';

export type ConnectionStatus = 'connected' | 'reconnecting' | 'offline' | 'unavailable';

export interface ShelterRecord {
  id: string;
  name: string;
  zone: string;
  location: string;
  address: string;
  lat: number;
  lng: number;
  totalBeds: number;
  freeBeds: number;
  caretakerName: string;
  caretakerPhone: string;
  lastUpdatedAt: string;
  lastUpdateSource: 'SMS Gateway' | 'Initial Seed' | 'Coordinator Sync';
  notes?: string;
}

export interface ShelterView extends ShelterRecord {
  occupiedBeds: number;
  occupancyPercent: number;
  status: CapacityStatus;
  freshness: FreshnessTier;
  isStale: boolean;
  staleMinutes: number;
}

export interface AvailabilityUpdate {
  id: string;
  shelterId: string;
  shelterName: string;
  previousFreeBeds: number;
  freeBeds: number;
  totalBeds: number;
  occupancyPercent: number;
  status: CapacityStatus;
  source: string;
  senderPhone: string;
  rawMessage: string;
  createdAt: string;
}

export interface AvailabilitySnapshot {
  id: string;
  timestamp: string;
  totalBeds: number;
  totalAvailableBeds: number;
  totalOccupiedBeds: number;
  occupancyPercent: number;
  criticalSheltersCount: number;
  trigger: string;
  shelterId?: string;
}

export interface TurnAwayRecord {
  id: string;
  shelterId: string;
  shelterName: string;
  zone: string;
  count: number;
  source: string;
  senderPhone: string;
  rawMessage: string;
  createdAt: string;
}

export interface ShelterTurnAwaySummary {
  shelterId: string;
  shelterName: string;
  zone: string;
  totalPeople: number;
  eventCount: number;
  lastReportedAt: string;
}

export interface TurnAwayTimeBucket {
  label: string;
  timestamp: string;
  peopleCount: number;
  eventCount: number;
}

export type AlertSeverity = 'critical' | 'warning';

export interface ColdWaveAlert {
  id: string;
  shelterId: string;
  shelterName: string;
  zone: string;
  severity: AlertSeverity;
  occupancyPercent: number;
  freeBeds: number;
  totalBeds: number;
  reason: string;
  weatherCondition: string;
  isSimulatedWeather: boolean;
  acknowledged: boolean;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  resolved: boolean;
  resolvedAt: string | null;
  resolvedReason: string | null;
  createdAt: string;
}

export interface ActivityEvent {
  id: string;
  type: 'availability' | 'turnaway' | 'seeker' | 'alert' | 'acknowledgement' | 'weather';
  shelterId?: string;
  shelterName?: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  source: string;
  createdAt: string;
}

export interface WeatherState {
  coldWaveWarningActive: boolean;
  isSimulated: boolean;
  forecastMinTempC: number;
  advisoryLabel: string;
  criticalThresholdPercent: number;
  agingThresholdMinutes: number;
  staleThresholdMinutes: number;
  updatedAt: string;
  updatedBy: string;
}

export interface OverviewMetrics {
  totalShelters: number;
  totalBeds: number;
  totalAvailableBeds: number;
  verifiedAvailableBeds: number;
  unverifiedStaleBeds: number;
  overallOccupancyPercent: number;
  criticalSheltersCount: number;
  warningSheltersCount: number;
  freshSheltersCount: number;
  agingSheltersCount: number;
  staleSheltersCount: number;
  peopleTurnedAwayTonight: number;
  turnAwayEventsTonight: number;
  unacknowledgedAlertsCount: number;
  resolvedAlertsCount: number;
}

export interface TurnAwayAnalytics {
  totalPeopleTonight: number;
  totalEventsTonight: number;
  byShelter: ShelterTurnAwaySummary[];
  repeatedShelters: ShelterTurnAwaySummary[];
  timeline: TurnAwayTimeBucket[];
}

export interface DashboardPayload {
  metrics: OverviewMetrics;
  shelters: ShelterView[];
  snapshots: AvailabilitySnapshot[];
  turnAwayAnalytics: TurnAwayAnalytics;
  recentActivity: ActivityEvent[];
  alerts: ColdWaveAlert[];
  weatherState: WeatherState;
  storageMode: 'dynamodb' | 'postgres' | 'local';
  lastSmsAt: string | null;
  serverTime: string;
}

export interface ShelterDetailPayload {
  shelter: ShelterView;
  recentUpdates: AvailabilityUpdate[];
  turnAwayHistory: TurnAwayRecord[];
  alerts: ColdWaveAlert[];
}

export interface TurnAwaysPayload {
  records: TurnAwayRecord[];
  totalPeopleTurnedAway: number;
  totalEvents: number;
  shelterBreakdown: ShelterTurnAwaySummary[];
  timeline: TurnAwayTimeBucket[];
  range: string;
}

export interface SmsWebhookPayload {
  from?: string;
  phone?: string;
  sender?: string;
  message?: string;
  text?: string;
  body?: string;
  timestamp?: string;
}
