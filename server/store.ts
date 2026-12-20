import 'dotenv/config';
import { Pool } from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
} from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type {
  ActivityEvent,
  AvailabilitySnapshot,
  AvailabilityUpdate,
  CapacityStatus,
  ColdWaveAlert,
  DashboardPayload,
  FreshnessTier,
  OverviewMetrics,
  ShelterDetailPayload,
  ShelterRecord,
  ShelterTurnAwaySummary,
  ShelterView,
  TurnAwayAnalytics,
  TurnAwayRecord,
  TurnAwaysPayload,
  TurnAwayTimeBucket,
  WeatherState,
} from '../src/types/alaav.ts';

interface PersistedDatabase {
  shelters: ShelterRecord[];
  updates: AvailabilityUpdate[];
  snapshots: AvailabilitySnapshot[];
  turnaways: TurnAwayRecord[];
  alerts: ColdWaveAlert[];
  activity: ActivityEvent[];
  weatherState: WeatherState;
  lastSmsAt: string | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'alaav-db.json');

export function calculateOccupancyPercent(totalBeds: number, freeBeds: number): number {
  if (totalBeds <= 0) return 0;
  const clampedFree = Math.max(0, Math.min(totalBeds, freeBeds));
  const occupied = totalBeds - clampedFree;
  return Math.round((occupied / totalBeds) * 100);
}

export function getCapacityStatus(occupancyPercent: number): CapacityStatus {
  if (occupancyPercent >= 90) return 'red';
  if (occupancyPercent >= 70) return 'yellow';
  return 'green';
}

export function getFreshnessTier(
  staleMinutes: number,
  agingThresholdMinutes = 45,
  staleThresholdMinutes = 90
): FreshnessTier {
  if (staleMinutes >= staleThresholdMinutes) return 'stale';
  if (staleMinutes >= agingThresholdMinutes) return 'aging';
  return 'fresh';
}

export function enrichShelter(
  shelter: ShelterRecord,
  agingThresholdMinutes = 45,
  staleThresholdMinutes = 90,
  nowMs = Date.now()
): ShelterView {
  const occupiedBeds = Math.max(0, shelter.totalBeds - shelter.freeBeds);
  const occupancyPercent = calculateOccupancyPercent(shelter.totalBeds, shelter.freeBeds);
  const status = getCapacityStatus(occupancyPercent);
  const updatedMs = new Date(shelter.lastUpdatedAt).getTime();
  const staleMinutes = Number.isFinite(updatedMs)
    ? Math.max(0, Math.floor((nowMs - updatedMs) / 60000))
    : 999;
  const freshness = getFreshnessTier(
    staleMinutes,
    agingThresholdMinutes,
    staleThresholdMinutes
  );

  return {
    ...shelter,
    occupiedBeds,
    occupancyPercent,
    status,
    freshness,
    isStale: freshness === 'stale',
    staleMinutes,
  };
}

export function getOperationalTonightStart(now = new Date()): Date {
  const start = new Date(now);
  // Winter night-shelter shift opens at 17:00; before 17:00, the active shift started yesterday at 17:00.
  if (start.getHours() < 17) {
    start.setDate(start.getDate() - 1);
  }
  start.setHours(17, 0, 0, 0);
  return start;
}

function buildSnapshotsFromUpdates(
  shelters: ShelterRecord[],
  updates: AvailabilityUpdate[]
): AvailabilitySnapshot[] {
  // Reconstruct mathematically exact historical network snapshots by walking backwards
  // through recorded AvailabilityUpdate deltas from current shelter bed counts.
  const freeByShelter = new Map<string, number>();
  const totalBedsByShelter = new Map<string, number>();
  let totalBeds = 0;

  for (const s of shelters) {
    freeByShelter.set(s.id, s.freeBeds);
    totalBedsByShelter.set(s.id, s.totalBeds);
    totalBeds += s.totalBeds;
  }

  const orderedDesc = [...updates].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const snapshots: AvailabilitySnapshot[] = [];

  const computePoint = (id: string, timestamp: string, trigger: string, shelterId?: string) => {
    let available = 0;
    let critical = 0;
    for (const [sid, free] of freeByShelter.entries()) {
      available += free;
      const tot = totalBedsByShelter.get(sid) || 0;
      if (calculateOccupancyPercent(tot, free) >= 90) {
        critical += 1;
      }
    }
    const occupied = Math.max(0, totalBeds - available);
    const occupancyPercent = totalBeds > 0 ? Math.round((occupied / totalBeds) * 100) : 0;
    return {
      id,
      timestamp,
      totalBeds,
      totalAvailableBeds: available,
      totalOccupiedBeds: occupied,
      occupancyPercent,
      criticalSheltersCount: critical,
      trigger,
      shelterId,
    };
  };

  // Walk backwards through update events so every historical point reflects actual recorded deltas
  for (let i = 0; i < orderedDesc.length; i += 1) {
    const upd = orderedDesc[i];
    snapshots.push(
      computePoint(
        `SNP-${upd.id}`,
        upd.createdAt,
        `SMS ${upd.rawMessage}`,
        upd.shelterId
      )
    );
    freeByShelter.set(upd.shelterId, upd.previousFreeBeds);
  }

  // Baseline point prior to earliest recorded update
  if (orderedDesc.length > 0) {
    const earliest = orderedDesc[orderedDesc.length - 1];
    const baselineIso = new Date(new Date(earliest.createdAt).getTime() - 10 * 60_000).toISOString();
    snapshots.push(computePoint('SNP-BASELINE', baselineIso, 'Shift baseline'));
  }

  return snapshots.sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
}

function buildTurnAwayTimeline(records: TurnAwayRecord[]): TurnAwayTimeBucket[] {
  const ordered = [...records].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const buckets = new Map<string, TurnAwayTimeBucket>();
  for (const r of ordered) {
    const dt = new Date(r.createdAt);
    if (Number.isNaN(dt.getTime())) continue;
    // Bucket by 15-minute window for clean time-series continuity
    const bucketDate = new Date(dt);
    bucketDate.setMinutes(Math.floor(dt.getMinutes() / 15) * 15, 0, 0);
    const key = bucketDate.toISOString();
    const label = bucketDate.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, {
        label,
        timestamp: key,
        peopleCount: r.count,
        eventCount: 1,
      });
    } else {
      existing.peopleCount += r.count;
      existing.eventCount += 1;
    }
  }

  return Array.from(buckets.values()).sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
}

function buildSeedDatabase(): PersistedDatabase {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();

  const shelters: ShelterRecord[] = [
    {
      id: 'S01',
      name: 'Kashmere Gate ISBT Rain Basera',
      zone: 'North Delhi',
      location: 'Kashmere Gate, Ring Road',
      address: 'Gate 3, Maharana Pratap ISBT Complex, Delhi 110006',
      lat: 28.6675,
      lng: 77.2282,
      totalBeds: 120,
      freeBeds: 22,
      caretakerName: 'Ramesh Kumar',
      caretakerPhone: '+91-98110-44101',
      lastUpdatedAt: minsAgo(14),
      lastUpdateSource: 'SMS Gateway',
      notes: 'Men & transit workers; hot water & blankets stocked.',
    },
    {
      id: 'S02',
      name: 'Yamuna Pushta Sector-B',
      zone: 'Central-North',
      location: 'Nigambodh Ghat Approach',
      address: 'Pushta Road, Opposite Geeta Colony Flyover, Delhi 110006',
      lat: 28.6612,
      lng: 77.2435,
      totalBeds: 90,
      freeBeds: 34,
      caretakerName: 'Suresh Yadav',
      caretakerPhone: '+91-98110-44102',
      lastUpdatedAt: minsAgo(26),
      lastUpdateSource: 'SMS Gateway',
      notes: 'Family & senior citizen partitioned hall.',
    },
    {
      id: 'S03',
      name: 'Paharganj Railway Approach',
      zone: 'Central Delhi',
      location: 'New Delhi Rly Station West',
      address: 'Chuna Mandi Lane 4, Paharganj, New Delhi 110055',
      lat: 28.6428,
      lng: 77.2169,
      totalBeds: 80,
      freeBeds: 14,
      caretakerName: 'Manoj Tiwari',
      caretakerPhone: '+91-98110-44103',
      lastUpdatedAt: minsAgo(19),
      lastUpdateSource: 'SMS Gateway',
    },
    {
      id: 'S04',
      name: 'Sarai Kale Khan Transit Hall',
      zone: 'South-East',
      location: 'Sarai Kale Khan ISBT',
      address: 'Ring Road Junction, Near Nizamuddin Bridge, New Delhi 110013',
      lat: 28.5892,
      lng: 77.2584,
      totalBeds: 100,
      freeBeds: 5,
      caretakerName: 'Harish Meena',
      caretakerPhone: '+91-98110-44104',
      lastUpdatedAt: minsAgo(9),
      lastUpdateSource: 'SMS Gateway',
      notes: 'High winter influx from inter-state bus arrivals.',
    },
    {
      id: 'S05',
      name: 'AIIMS Trauma Overpass Shelter',
      zone: 'South Delhi',
      location: 'Ansari Nagar East',
      address: 'Aurobindo Marg Service Lane, New Delhi 110029',
      lat: 28.5672,
      lng: 77.21,
      totalBeds: 70,
      freeBeds: 18,
      caretakerName: 'Sunita Devi',
      caretakerPhone: '+91-98110-44105',
      lastUpdatedAt: minsAgo(31),
      lastUpdateSource: 'SMS Gateway',
      notes: 'Serves patient attendants and women.',
    },
    {
      id: 'S06',
      name: 'Anand Vihar Terminal East',
      zone: 'East Delhi',
      location: 'Anand Vihar ISBT',
      address: 'Patparganj Industrial Road, Delhi 110092',
      lat: 28.6469,
      lng: 77.316,
      totalBeds: 110,
      freeBeds: 46,
      caretakerName: 'Vikram Singh',
      caretakerPhone: '+91-98110-44106',
      lastUpdatedAt: minsAgo(49),
      lastUpdateSource: 'SMS Gateway',
    },
    {
      id: 'S07',
      name: 'Azadpur Mandi North Gate',
      zone: 'North-West',
      location: 'Azadpur Sabzi Mandi',
      address: 'GT Karnal Road, Azadpur, Delhi 110033',
      lat: 28.7076,
      lng: 77.1755,
      totalBeds: 85,
      freeBeds: 11,
      caretakerName: 'Dinesh Chauhan',
      caretakerPhone: '+91-98110-44107',
      lastUpdatedAt: minsAgo(22),
      lastUpdateSource: 'SMS Gateway',
      notes: 'Daily wage loaders; peak intake after 21:00.',
    },
    {
      id: 'S08',
      name: 'Karol Bagh Ajmal Khan Park',
      zone: 'West-Central',
      location: 'Karol Bagh Metro Sector',
      address: 'DB Gupta Road, Block 14A, New Delhi 110005',
      lat: 28.6515,
      lng: 77.1905,
      totalBeds: 60,
      freeBeds: 27,
      caretakerName: 'Prakash Nair',
      caretakerPhone: '+91-98110-44108',
      lastUpdatedAt: minsAgo(96),
      lastUpdateSource: 'SMS Gateway',
      notes: 'Check-in overdue; caretaker phone reached.',
    },
    {
      id: 'S09',
      name: 'Shahdara GT Road Shelter',
      zone: 'North-East',
      location: 'Shahdara Chowk',
      address: 'Near Metro Pillar 198, Shahdara, Delhi 110032',
      lat: 28.6736,
      lng: 77.2896,
      totalBeds: 65,
      freeBeds: 24,
      caretakerName: 'Anil Sharma',
      caretakerPhone: '+91-98110-44109',
      lastUpdatedAt: minsAgo(135),
      lastUpdateSource: 'SMS Gateway',
      notes: 'Awaiting evening caretaker SMS check-in.',
    },
    {
      id: 'S10',
      name: 'Lodhi Road Institutional Annex',
      zone: 'Central-South',
      location: 'Lodhi Colony',
      address: 'Meherchand Market Lane, New Delhi 110003',
      lat: 28.5877,
      lng: 77.2266,
      totalBeds: 55,
      freeBeds: 29,
      caretakerName: 'Kavita Verma',
      caretakerPhone: '+91-98110-44110',
      lastUpdatedAt: minsAgo(58),
      lastUpdateSource: 'SMS Gateway',
      notes: 'Dedicated women and children wing.',
    },
    {
      id: 'S11',
      name: 'Rohini Sector-3 Community Hall',
      zone: 'North-West',
      location: 'Rohini Sector 3',
      address: 'Naharpur Road, Rohini, Delhi 110085',
      lat: 28.7042,
      lng: 77.1095,
      totalBeds: 75,
      freeBeds: 38,
      caretakerName: 'Rajesh Gupta',
      caretakerPhone: '+91-98110-44111',
      lastUpdatedAt: minsAgo(67),
      lastUpdateSource: 'SMS Gateway',
    },
    {
      id: 'S12',
      name: 'Nizamuddin Dargah Approach',
      zone: 'South-East',
      location: 'Hazrat Nizamuddin West',
      address: 'Lala Lajpat Rai Marg Service Road, New Delhi 110013',
      lat: 28.5919,
      lng: 77.2421,
      totalBeds: 80,
      freeBeds: 12,
      caretakerName: 'Imran Khan',
      caretakerPhone: '+91-98110-44112',
      lastUpdatedAt: minsAgo(12),
      lastUpdateSource: 'SMS Gateway',
    },
    {
      id: 'S13',
      name: 'Old Delhi Fatehpuri Porta-Cabin',
      zone: 'Central-North',
      location: 'Chandni Chowk West',
      address: 'Fatehpuri Chowk, Opposite Town Hall, Delhi 110006',
      lat: 28.6562,
      lng: 77.2225,
      totalBeds: 75,
      freeBeds: 3,
      caretakerName: 'Deepak Joshi',
      caretakerPhone: '+91-98110-44113',
      lastUpdatedAt: minsAgo(6),
      lastUpdateSource: 'SMS Gateway',
      notes: 'Near capacity; overflow referred to S02 Yamuna Pushta.',
    },
  ];

  const updates: AvailabilityUpdate[] = [
    {
      id: 'UPD-1001',
      shelterId: 'S13',
      shelterName: 'Old Delhi Fatehpuri Porta-Cabin',
      previousFreeBeds: 8,
      freeBeds: 3,
      totalBeds: 75,
      occupancyPercent: 96,
      status: 'red',
      source: 'SMS Gateway',
      senderPhone: '+91-98110-44113',
      rawMessage: 'FREE S13 3',
      createdAt: minsAgo(6),
    },
    {
      id: 'UPD-1002',
      shelterId: 'S04',
      shelterName: 'Sarai Kale Khan Transit Hall',
      previousFreeBeds: 11,
      freeBeds: 5,
      totalBeds: 100,
      occupancyPercent: 95,
      status: 'red',
      source: 'SMS Gateway',
      senderPhone: '+91-98110-44104',
      rawMessage: 'FREE S04 5',
      createdAt: minsAgo(9),
    },
    {
      id: 'UPD-1003',
      shelterId: 'S12',
      shelterName: 'Nizamuddin Dargah Approach',
      previousFreeBeds: 19,
      freeBeds: 12,
      totalBeds: 80,
      occupancyPercent: 85,
      status: 'yellow',
      source: 'SMS Gateway',
      senderPhone: '+91-98110-44112',
      rawMessage: 'FREE S12 12',
      createdAt: minsAgo(12),
    },
    {
      id: 'UPD-1004',
      shelterId: 'S01',
      shelterName: 'Kashmere Gate ISBT Rain Basera',
      previousFreeBeds: 28,
      freeBeds: 22,
      totalBeds: 120,
      occupancyPercent: 82,
      status: 'yellow',
      source: 'SMS Gateway',
      senderPhone: '+91-98110-44101',
      rawMessage: 'FREE S01 22',
      createdAt: minsAgo(14),
    },
    {
      id: 'UPD-1005',
      shelterId: 'S03',
      shelterName: 'Paharganj Railway Approach',
      previousFreeBeds: 20,
      freeBeds: 14,
      totalBeds: 80,
      occupancyPercent: 83,
      status: 'yellow',
      source: 'SMS Gateway',
      senderPhone: '+91-98110-44103',
      rawMessage: 'FREE S03 14',
      createdAt: minsAgo(19),
    },
    {
      id: 'UPD-1006',
      shelterId: 'S07',
      shelterName: 'Azadpur Mandi North Gate',
      previousFreeBeds: 17,
      freeBeds: 11,
      totalBeds: 85,
      occupancyPercent: 87,
      status: 'yellow',
      source: 'SMS Gateway',
      senderPhone: '+91-98110-44107',
      rawMessage: 'FREE S07 11',
      createdAt: minsAgo(22),
    },
    {
      id: 'UPD-1007',
      shelterId: 'S02',
      shelterName: 'Yamuna Pushta Sector-B',
      previousFreeBeds: 42,
      freeBeds: 34,
      totalBeds: 90,
      occupancyPercent: 62,
      status: 'green',
      source: 'SMS Gateway',
      senderPhone: '+91-98110-44102',
      rawMessage: 'FREE S02 34',
      createdAt: minsAgo(26),
    },
    {
      id: 'UPD-1008',
      shelterId: 'S05',
      shelterName: 'AIIMS Trauma Overpass Shelter',
      previousFreeBeds: 25,
      freeBeds: 18,
      totalBeds: 70,
      occupancyPercent: 74,
      status: 'yellow',
      source: 'SMS Gateway',
      senderPhone: '+91-98110-44105',
      rawMessage: 'FREE S05 18',
      createdAt: minsAgo(31),
    },
  ];

  const snapshots = buildSnapshotsFromUpdates(shelters, updates);

  const turnaways: TurnAwayRecord[] = [
    {
      id: 'TA-2001',
      shelterId: 'S13',
      shelterName: 'Old Delhi Fatehpuri Porta-Cabin',
      zone: 'Central-North',
      count: 6,
      source: 'SMS Caretaker',
      senderPhone: '+91-98110-44113',
      rawMessage: 'TURNED S13 6',
      createdAt: minsAgo(5),
    },
    {
      id: 'TA-2002',
      shelterId: 'S04',
      shelterName: 'Sarai Kale Khan Transit Hall',
      zone: 'South-East',
      count: 4,
      source: 'SMS Caretaker',
      senderPhone: '+91-98110-44104',
      rawMessage: 'TURNED S04 4',
      createdAt: minsAgo(8),
    },
    {
      id: 'TA-2003',
      shelterId: 'S12',
      shelterName: 'Nizamuddin Dargah Approach',
      zone: 'South-East',
      count: 3,
      source: 'SMS Caretaker',
      senderPhone: '+91-98110-44112',
      rawMessage: 'TURNED S12 3',
      createdAt: minsAgo(16),
    },
    {
      id: 'TA-2004',
      shelterId: 'S13',
      shelterName: 'Old Delhi Fatehpuri Porta-Cabin',
      zone: 'Central-North',
      count: 2,
      source: 'SMS Outreach Team',
      senderPhone: '+91-98110-44900',
      rawMessage: 'TURNED S13 2',
      createdAt: minsAgo(28),
    },
    {
      id: 'TA-2005',
      shelterId: 'S04',
      shelterName: 'Sarai Kale Khan Transit Hall',
      zone: 'South-East',
      count: 5,
      source: 'SMS Caretaker',
      senderPhone: '+91-98110-44104',
      rawMessage: 'TURNED S04 5',
      createdAt: new Date(now - 26 * 3600_000).toISOString(),
    },
  ];

  const weatherState: WeatherState = {
    coldWaveWarningActive: true,
    isSimulated: true,
    forecastMinTempC: 4.2,
    advisoryLabel: 'Simulated Cold-Wave Advisory (Demo Feed)',
    criticalThresholdPercent: 90,
    agingThresholdMinutes: 45,
    staleThresholdMinutes: 90,
    updatedAt: minsAgo(45),
    updatedBy: 'System Demo Feed',
  };

  const alerts: ColdWaveAlert[] = [
    {
      id: 'ALT-3001',
      shelterId: 'S13',
      shelterName: 'Old Delhi Fatehpuri Porta-Cabin',
      zone: 'Central-North',
      severity: 'critical',
      occupancyPercent: 96,
      freeBeds: 3,
      totalBeds: 75,
      reason: 'Occupancy reached 96% (>= 90% threshold) during active cold-wave warning.',
      weatherCondition: 'Simulated Cold-Wave Advisory · Forecast 4.2°C',
      isSimulatedWeather: true,
      acknowledged: false,
      acknowledgedBy: null,
      acknowledgedAt: null,
      resolved: false,
      resolvedAt: null,
      resolvedReason: null,
      createdAt: minsAgo(6),
    },
    {
      id: 'ALT-3002',
      shelterId: 'S04',
      shelterName: 'Sarai Kale Khan Transit Hall',
      zone: 'South-East',
      severity: 'critical',
      occupancyPercent: 95,
      freeBeds: 5,
      totalBeds: 100,
      reason: 'Occupancy reached 95% (>= 90% threshold) during active cold-wave warning.',
      weatherCondition: 'Simulated Cold-Wave Advisory · Forecast 4.2°C',
      isSimulatedWeather: true,
      acknowledged: false,
      acknowledgedBy: null,
      acknowledgedAt: null,
      resolved: false,
      resolvedAt: null,
      resolvedReason: null,
      createdAt: minsAgo(9),
    },
    {
      id: 'ALT-3003',
      shelterId: 'S07',
      shelterName: 'Azadpur Mandi North Gate',
      zone: 'North-West',
      severity: 'warning',
      occupancyPercent: 91,
      freeBeds: 8,
      totalBeds: 85,
      reason: 'Earlier peak occupancy 91% triggered dispatch check; overflow blankets delivered.',
      weatherCondition: 'Simulated Cold-Wave Advisory · Forecast 4.2°C',
      isSimulatedWeather: true,
      acknowledged: true,
      acknowledgedBy: 'Night Ops Coordinator',
      acknowledgedAt: minsAgo(35),
      resolved: true,
      resolvedAt: minsAgo(22),
      resolvedReason: 'FREE S07 11 brought occupancy to 87% (< 90% threshold).',
      createdAt: minsAgo(52),
    },
  ];

  const activity: ActivityEvent[] = [
    {
      id: 'ACT-4001',
      type: 'turnaway',
      shelterId: 'S13',
      shelterName: 'Old Delhi Fatehpuri Porta-Cabin',
      message: '6 people reported turned away at Old Delhi Fatehpuri Porta-Cabin (S13)',
      severity: 'critical',
      source: 'SMS Caretaker',
      createdAt: minsAgo(5),
    },
    {
      id: 'ACT-4002',
      type: 'alert',
      shelterId: 'S13',
      shelterName: 'Old Delhi Fatehpuri Porta-Cabin',
      message: 'Cold-wave alert generated for S13 (96% occupancy, 3 beds free)',
      severity: 'critical',
      source: 'Alert Evaluator',
      createdAt: minsAgo(6),
    },
    {
      id: 'ACT-4003',
      type: 'availability',
      shelterId: 'S13',
      shelterName: 'Old Delhi Fatehpuri Porta-Cabin',
      message: 'Caretaker updated availability at S13 to 3 free beds (96% occupied)',
      severity: 'warning',
      source: 'SMS Gateway',
      createdAt: minsAgo(6),
    },
    {
      id: 'ACT-4009',
      type: 'seeker',
      shelterId: 'S02',
      shelterName: 'Yamuna Pushta Sector-B',
      message: 'Seeker SMS inquiry (SHELTER CENTRAL) replied with S02 (34 free), S03 (14 free)',
      severity: 'info',
      source: 'SMS Seeker',
      createdAt: minsAgo(7),
    },
    {
      id: 'ACT-4004',
      type: 'turnaway',
      shelterId: 'S04',
      shelterName: 'Sarai Kale Khan Transit Hall',
      message: '4 people reported turned away at Sarai Kale Khan Transit Hall (S04)',
      severity: 'critical',
      source: 'SMS Caretaker',
      createdAt: minsAgo(8),
    },
    {
      id: 'ACT-4005',
      type: 'alert',
      shelterId: 'S04',
      shelterName: 'Sarai Kale Khan Transit Hall',
      message: 'Cold-wave alert generated for S04 (95% occupancy, 5 beds free)',
      severity: 'critical',
      source: 'Alert Evaluator',
      createdAt: minsAgo(9),
    },
    {
      id: 'ACT-4006',
      type: 'availability',
      shelterId: 'S12',
      shelterName: 'Nizamuddin Dargah Approach',
      message: 'Caretaker updated availability at S12 to 12 free beds (85% occupied)',
      severity: 'info',
      source: 'SMS Gateway',
      createdAt: minsAgo(12),
    },
    {
      id: 'ACT-4007',
      type: 'availability',
      shelterId: 'S01',
      shelterName: 'Kashmere Gate ISBT Rain Basera',
      message: 'Caretaker updated availability at S01 to 22 free beds (82% occupied)',
      severity: 'info',
      source: 'SMS Gateway',
      createdAt: minsAgo(14),
    },
    {
      id: 'ACT-4008',
      type: 'acknowledgement',
      shelterId: 'S07',
      shelterName: 'Azadpur Mandi North Gate',
      message: 'Night Ops Coordinator acknowledged alert for S07 Azadpur Mandi',
      severity: 'info',
      source: 'Coordinator Console',
      createdAt: minsAgo(35),
    },
  ];

  return {
    shelters,
    updates,
    snapshots,
    turnaways,
    alerts,
    activity,
    weatherState,
    lastSmsAt: minsAgo(5),
  };
}

function isConfiguredEnvValue(value?: string): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !/^(MY_|YOUR_|REPLACE_|EXAMPLE_)/i.test(trimmed);
}

function isValidEndpointUrl(value?: string): value is string {
  if (!isConfiguredEnvValue(value)) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export class AlaavStore {
  private rawDynamoClient: DynamoDBClient | null = null;
  private dynamoClient: DynamoDBDocumentClient | null = null;
  private postgresPool: Pool | null = null;
  private tablePrefix: string;
  private storageMode: 'dynamodb' | 'postgres' | 'local' = 'local';
  private cache: PersistedDatabase | null = null;
  private tablesVerified = false;

  constructor() {
    this.tablePrefix = process.env.DYNAMODB_TABLE_PREFIX || 'alaav_';
    const region = isConfiguredEnvValue(process.env.AWS_REGION)
      ? process.env.AWS_REGION.trim()
      : undefined;
    const keyId = isConfiguredEnvValue(process.env.AWS_ACCESS_KEY_ID)
      ? process.env.AWS_ACCESS_KEY_ID.trim()
      : undefined;
    const secret = isConfiguredEnvValue(process.env.AWS_SECRET_ACCESS_KEY)
      ? process.env.AWS_SECRET_ACCESS_KEY.trim()
      : undefined;
    const endpoint = isValidEndpointUrl(process.env.DYNAMODB_ENDPOINT)
      ? process.env.DYNAMODB_ENDPOINT.trim()
      : undefined;

    const hasAwsCreds = Boolean(region && ((keyId && secret) || endpoint));

    if (hasAwsCreds && region) {
      const client = new DynamoDBClient({
        region,
        maxAttempts: 2,
        ...(endpoint ? { endpoint } : {}),
        ...(keyId && secret
          ? {
              credentials: {
                accessKeyId: keyId,
                secretAccessKey: secret,
              },
            }
          : endpoint
            ? {
                credentials: {
                  accessKeyId: 'local',
                  secretAccessKey: 'local',
                },
              }
            : {}),
      });
      this.rawDynamoClient = client;
      this.dynamoClient = DynamoDBDocumentClient.from(client);
      this.storageMode = 'dynamodb';
    }

    if (isConfiguredEnvValue(process.env.DATABASE_URL)) {
      this.postgresPool = new Pool({
        connectionString: process.env.DATABASE_URL.trim(),
        ssl: { rejectUnauthorized: false },
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
      });

      if (!this.dynamoClient) {
        this.storageMode = 'postgres';
      }
    }
  }

  getStorageMode(): 'dynamodb' | 'postgres' | 'local' {
    return this.storageMode;
  }

  private tableName(suffix: string): string {
    return `${this.tablePrefix}${suffix}`;
  }

  private async ensureDynamoTables(): Promise<void> {
    if (!this.rawDynamoClient || this.tablesVerified) return;

    const tableSpecs: Array<{ suffix: string; pk: string }> = [
      { suffix: 'shelters', pk: 'id' },
      { suffix: 'updates', pk: 'id' },
      { suffix: 'snapshots', pk: 'id' },
      { suffix: 'turnaways', pk: 'id' },
      { suffix: 'alerts', pk: 'id' },
      { suffix: 'activity', pk: 'id' },
      { suffix: 'config', pk: 'key' },
    ];

    for (const spec of tableSpecs) {
      const name = this.tableName(spec.suffix);
      try {
        await this.rawDynamoClient.send(
          new DescribeTableCommand({ TableName: name })
        );
      } catch (err) {
        const errName = (err as { name?: string })?.name || '';
        if (errName !== 'ResourceNotFoundException') {
          throw err;
        }
        await this.rawDynamoClient.send(
          new CreateTableCommand({
            TableName: name,
            KeySchema: [{ AttributeName: spec.pk, KeyType: 'HASH' }],
            AttributeDefinitions: [{ AttributeName: spec.pk, AttributeType: 'S' }],
            BillingMode: 'PAY_PER_REQUEST',
          })
        );
        // Wait briefly for table to become active
        for (let attempt = 0; attempt < 15; attempt += 1) {
          const desc = await this.rawDynamoClient.send(
            new DescribeTableCommand({ TableName: name })
          );
          if (desc.Table?.TableStatus === 'ACTIVE') break;
          await new Promise((r) => setTimeout(r, 400));
        }
      }
    }

    this.tablesVerified = true;
  }

  private normalizeDb(raw: PersistedDatabase): PersistedDatabase {
    const agingThresholdMinutes = raw.weatherState?.agingThresholdMinutes ?? 45;
    const staleThresholdMinutes = raw.weatherState?.staleThresholdMinutes ?? 90;
    const weatherState: WeatherState = {
      ...raw.weatherState,
      agingThresholdMinutes,
      staleThresholdMinutes,
    };

    const alerts: ColdWaveAlert[] = (raw.alerts || []).map((a) => ({
      ...a,
      resolved: Boolean(a.resolved),
      resolvedAt: a.resolvedAt ?? null,
      resolvedReason: a.resolvedReason ?? null,
    }));

    const snapshots =
      Array.isArray(raw.snapshots) && raw.snapshots.length > 0
        ? raw.snapshots
        : buildSnapshotsFromUpdates(raw.shelters, raw.updates || []);

    return {
      ...raw,
      weatherState,
      alerts,
      snapshots,
    };
  }

  private ensureLocalLoaded(): PersistedDatabase {
    if (this.cache) return this.cache;

    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (fs.existsSync(DATA_FILE)) {
      try {
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as PersistedDatabase;
        if (Array.isArray(parsed.shelters) && parsed.shelters.length > 0) {
          this.cache = this.normalizeDb(parsed);
          return this.cache;
        }
      } catch {
        // Re-seed if malformed
      }
    }

    const seeded = buildSeedDatabase();
    this.cache = seeded;
    this.persistLocal(seeded);
    return seeded;
  }

  private persistLocal(db: PersistedDatabase): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DATA_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DATA_FILE);
  }

  private async persistDatabase(db: PersistedDatabase): Promise<void> {
    if (this.postgresPool) {
      await this.postgresPool.query(
        `INSERT INTO alaav_state (id, data, updated_at)
         VALUES ('main', $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE
         SET data = EXCLUDED.data, updated_at = NOW()`,
        [JSON.stringify(db)]
      );
      return;
    }

    this.persistLocal(db);
  }
  private async loadDatabase(): Promise<PersistedDatabase> {
    if (this.dynamoClient) {
      try {
        await this.ensureDynamoTables();
        const [
          sheltersRes,
          updatesRes,
          snapshotsRes,
          turnawaysRes,
          alertsRes,
          activityRes,
          configRes,
        ] = await Promise.all([
          this.dynamoClient.send(new ScanCommand({ TableName: this.tableName('shelters') })),
          this.dynamoClient.send(new ScanCommand({ TableName: this.tableName('updates') })),
          this.dynamoClient.send(new ScanCommand({ TableName: this.tableName('snapshots') })),
          this.dynamoClient.send(new ScanCommand({ TableName: this.tableName('turnaways') })),
          this.dynamoClient.send(new ScanCommand({ TableName: this.tableName('alerts') })),
          this.dynamoClient.send(new ScanCommand({ TableName: this.tableName('activity') })),
          this.dynamoClient.send(new ScanCommand({ TableName: this.tableName('config') })),
        ]);

        const shelters = (sheltersRes.Items || []) as ShelterRecord[];
        if (shelters.length === 0) {
          const seeded = buildSeedDatabase();
          await this.seedDynamoTables(seeded);
          return seeded;
        }

        const configItems = (configRes.Items || []) as Array<Record<string, unknown>>;
        const weatherConfig = configItems.find((i) => i.key === 'weather_simulation');
        const metaConfig = configItems.find((i) => i.key === 'gateway_meta');

        return this.normalizeDb({
          shelters,
          updates: (updatesRes.Items || []) as AvailabilityUpdate[],
          snapshots: (snapshotsRes.Items || []) as AvailabilitySnapshot[],
          turnaways: (turnawaysRes.Items || []) as TurnAwayRecord[],
          alerts: (alertsRes.Items || []) as ColdWaveAlert[],
          activity: (activityRes.Items || []) as ActivityEvent[],
          weatherState:
            (weatherConfig?.value as WeatherState) || buildSeedDatabase().weatherState,
          lastSmsAt: (metaConfig?.lastSmsAt as string | null) || null,
        });
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        console.log(
          `[AlaavStore] DynamoDB unavailable (${reason}); using local persistent store.`
        );
        this.storageMode = this.postgresPool ? 'postgres' : 'local';
        this.dynamoClient = null;
        this.rawDynamoClient = null;
      }
    }

    if (this.postgresPool) {
      try {
        await this.postgresPool.query(`
          CREATE TABLE IF NOT EXISTS alaav_state (
            id TEXT PRIMARY KEY,
            data JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);

        const result = await this.postgresPool.query(
          "SELECT data FROM alaav_state WHERE id = 'main' LIMIT 1"
        );

        if (result.rows.length > 0) {
          return this.normalizeDb(result.rows[0].data as PersistedDatabase);
        }

        const seeded = buildSeedDatabase();
        await this.persistDatabase(seeded);
        return seeded;
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        console.error(
          `[AlaavStore] PostgreSQL unavailable (${reason}); falling back to local storage.`
        );
        this.storageMode = 'local';
        await this.postgresPool.end().catch(() => undefined);
        this.postgresPool = null;
      }
    }

    return this.ensureLocalLoaded();
  }

  private async seedDynamoTables(seeded: PersistedDatabase): Promise<void> {
    if (!this.dynamoClient) return;
    await Promise.all([
      ...seeded.shelters.map((s) =>
        this.dynamoClient!.send(new PutCommand({ TableName: this.tableName('shelters'), Item: s }))
      ),
      ...seeded.updates.map((u) =>
        this.dynamoClient!.send(new PutCommand({ TableName: this.tableName('updates'), Item: u }))
      ),
      ...seeded.snapshots.map((sn) =>
        this.dynamoClient!.send(new PutCommand({ TableName: this.tableName('snapshots'), Item: sn }))
      ),
      ...seeded.turnaways.map((t) =>
        this.dynamoClient!.send(new PutCommand({ TableName: this.tableName('turnaways'), Item: t }))
      ),
      ...seeded.alerts.map((a) =>
        this.dynamoClient!.send(new PutCommand({ TableName: this.tableName('alerts'), Item: a }))
      ),
      ...seeded.activity.map((act) =>
        this.dynamoClient!.send(new PutCommand({ TableName: this.tableName('activity'), Item: act }))
      ),
      this.dynamoClient.send(
        new PutCommand({
          TableName: this.tableName('config'),
          Item: { key: 'weather_simulation', value: seeded.weatherState },
        })
      ),
      this.dynamoClient.send(
        new PutCommand({
          TableName: this.tableName('config'),
          Item: { key: 'gateway_meta', lastSmsAt: seeded.lastSmsAt },
        })
      ),
    ]);
  }

  private createCurrentSnapshot(
    db: PersistedDatabase,
    trigger: string,
    shelterId?: string,
    timestamp = new Date().toISOString()
  ): AvailabilitySnapshot {
    const totalBeds = db.shelters.reduce((acc, s) => acc + s.totalBeds, 0);
    const totalAvailableBeds = db.shelters.reduce((acc, s) => acc + s.freeBeds, 0);
    const totalOccupiedBeds = Math.max(0, totalBeds - totalAvailableBeds);
    const occupancyPercent =
      totalBeds > 0 ? Math.round((totalOccupiedBeds / totalBeds) * 100) : 0;
    const criticalSheltersCount = db.shelters.filter(
      (s) =>
        calculateOccupancyPercent(s.totalBeds, s.freeBeds) >=
        (db.weatherState.criticalThresholdPercent || 90)
    ).length;

    return {
      id: `SNP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      timestamp,
      totalBeds,
      totalAvailableBeds,
      totalOccupiedBeds,
      occupancyPercent,
      criticalSheltersCount,
      trigger,
      shelterId,
    };
  }

  async getDashboard(): Promise<DashboardPayload> {
    const db = await this.loadDatabase();
    const now = new Date();
    const agingThreshold = db.weatherState.agingThresholdMinutes || 45;
    const staleThreshold = db.weatherState.staleThresholdMinutes || 90;

    const shelters = db.shelters
      .map((s) => enrichShelter(s, agingThreshold, staleThreshold, now.getTime()))
      .sort((a, b) => a.id.localeCompare(b.id));

    const totalBeds = shelters.reduce((acc, s) => acc + s.totalBeds, 0);
    const totalAvailableBeds = shelters.reduce((acc, s) => acc + s.freeBeds, 0);
    const verifiedAvailableBeds = shelters
      .filter((s) => !s.isStale)
      .reduce((acc, s) => acc + s.freeBeds, 0);
    const unverifiedStaleBeds = totalAvailableBeds - verifiedAvailableBeds;
    const overallOccupancyPercent = calculateOccupancyPercent(totalBeds, totalAvailableBeds);

    const tonightStart = getOperationalTonightStart(now).getTime();
    const tonightTurnAways = db.turnaways.filter(
      (t) => new Date(t.createdAt).getTime() >= tonightStart
    );

    const byShelterMap = new Map<string, ShelterTurnAwaySummary>();
    for (const r of tonightTurnAways) {
      const existing = byShelterMap.get(r.shelterId);
      if (!existing) {
        byShelterMap.set(r.shelterId, {
          shelterId: r.shelterId,
          shelterName: r.shelterName,
          zone: r.zone,
          totalPeople: r.count,
          eventCount: 1,
          lastReportedAt: r.createdAt,
        });
      } else {
        existing.totalPeople += r.count;
        existing.eventCount += 1;
        if (new Date(r.createdAt).getTime() > new Date(existing.lastReportedAt).getTime()) {
          existing.lastReportedAt = r.createdAt;
        }
      }
    }

    const byShelter = Array.from(byShelterMap.values()).sort(
      (a, b) => b.totalPeople - a.totalPeople
    );
    const repeatedShelters = byShelter.filter((s) => s.eventCount > 1);

    const turnAwayAnalytics: TurnAwayAnalytics = {
      totalPeopleTonight: tonightTurnAways.reduce((acc, t) => acc + t.count, 0),
      totalEventsTonight: tonightTurnAways.length,
      byShelter,
      repeatedShelters,
      timeline: buildTurnAwayTimeline(tonightTurnAways),
    };

    const metrics: OverviewMetrics = {
      totalShelters: shelters.length,
      totalBeds,
      totalAvailableBeds,
      verifiedAvailableBeds,
      unverifiedStaleBeds,
      overallOccupancyPercent,
      criticalSheltersCount: shelters.filter((s) => s.status === 'red').length,
      warningSheltersCount: shelters.filter((s) => s.status === 'yellow').length,
      freshSheltersCount: shelters.filter((s) => s.freshness === 'fresh').length,
      agingSheltersCount: shelters.filter((s) => s.freshness === 'aging').length,
      staleSheltersCount: shelters.filter((s) => s.freshness === 'stale').length,
      peopleTurnedAwayTonight: turnAwayAnalytics.totalPeopleTonight,
      turnAwayEventsTonight: turnAwayAnalytics.totalEventsTonight,
      unacknowledgedAlertsCount: db.alerts.filter((a) => !a.acknowledged && !a.resolved).length,
      resolvedAlertsCount: db.alerts.filter((a) => a.resolved).length,
    };

    const snapshots = [...db.snapshots]
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      .slice(-48);

    const recentActivity = [...db.activity]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 30);

    const alerts = [...db.alerts].sort((a, b) => {
      if (a.resolved !== b.resolved) return a.resolved ? 1 : -1;
      if (a.acknowledged !== b.acknowledged) return a.acknowledged ? 1 : -1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return {
      metrics,
      shelters,
      snapshots,
      turnAwayAnalytics,
      recentActivity,
      alerts,
      weatherState: db.weatherState,
      storageMode: this.storageMode,
      lastSmsAt: db.lastSmsAt,
      serverTime: now.toISOString(),
    };
  }

  async getShelterDetail(shelterId: string): Promise<ShelterDetailPayload | null> {
    const db = await this.loadDatabase();
    const normalizedId = shelterId.trim().toUpperCase();
    const record = db.shelters.find((s) => s.id.toUpperCase() === normalizedId);
    if (!record) return null;

    const shelter = enrichShelter(
      record,
      db.weatherState.agingThresholdMinutes,
      db.weatherState.staleThresholdMinutes
    );
    const recentUpdates = db.updates
      .filter((u) => u.shelterId.toUpperCase() === normalizedId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 25);

    const turnAwayHistory = db.turnaways
      .filter((t) => t.shelterId.toUpperCase() === normalizedId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 25);

    const alerts = db.alerts
      .filter((a) => a.shelterId.toUpperCase() === normalizedId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      shelter,
      recentUpdates,
      turnAwayHistory,
      alerts,
    };
  }

  async getTurnAways(params: {
    range?: string;
    shelterId?: string;
    from?: string;
    to?: string;
  }): Promise<TurnAwaysPayload> {
    const db = await this.loadDatabase();
    const now = new Date();
    const range = params.range || 'tonight';

    let records = [...db.turnaways];

    if (range === 'tonight') {
      const tonightStart = getOperationalTonightStart(now).getTime();
      records = records.filter((r) => new Date(r.createdAt).getTime() >= tonightStart);
    } else if (range === 'today') {
      const todayStart = new Date(now);
      todayStart.setHours(0, 0, 0, 0);
      records = records.filter((r) => new Date(r.createdAt).getTime() >= todayStart.getTime());
    } else if (range === '7d') {
      const weekAgo = now.getTime() - 7 * 24 * 3600_000;
      records = records.filter((r) => new Date(r.createdAt).getTime() >= weekAgo);
    }

    if (params.from) {
      const fromMs = new Date(params.from).getTime();
      if (Number.isFinite(fromMs)) {
        records = records.filter((r) => new Date(r.createdAt).getTime() >= fromMs);
      }
    }

    if (params.to) {
      const toDate = new Date(params.to);
      toDate.setHours(23, 59, 59, 999);
      const toMs = toDate.getTime();
      if (Number.isFinite(toMs)) {
        records = records.filter((r) => new Date(r.createdAt).getTime() <= toMs);
      }
    }

    if (params.shelterId && params.shelterId !== 'ALL') {
      const targetId = params.shelterId.trim().toUpperCase();
      records = records.filter((r) => r.shelterId.toUpperCase() === targetId);
    }

    records.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const byShelter = new Map<string, ShelterTurnAwaySummary>();
    for (const r of records) {
      const existing = byShelter.get(r.shelterId);
      if (!existing) {
        byShelter.set(r.shelterId, {
          shelterId: r.shelterId,
          shelterName: r.shelterName,
          zone: r.zone,
          totalPeople: r.count,
          eventCount: 1,
          lastReportedAt: r.createdAt,
        });
      } else {
        existing.totalPeople += r.count;
        existing.eventCount += 1;
        if (new Date(r.createdAt).getTime() > new Date(existing.lastReportedAt).getTime()) {
          existing.lastReportedAt = r.createdAt;
        }
      }
    }

    const shelterBreakdown = Array.from(byShelter.values()).sort(
      (a, b) => b.totalPeople - a.totalPeople
    );

    return {
      records,
      totalPeopleTurnedAway: records.reduce((acc, r) => acc + r.count, 0),
      totalEvents: records.length,
      shelterBreakdown,
      timeline: buildTurnAwayTimeline(records),
      range,
    };
  }

  async evaluateColdWaveAlerts(): Promise<ColdWaveAlert[]> {
    const db = await this.loadDatabase();
    if (!db.weatherState.coldWaveWarningActive) {
      return [];
    }

    const threshold = db.weatherState.criticalThresholdPercent || 90;
    const createdAlerts: ColdWaveAlert[] = [];
    const nowIso = new Date().toISOString();

    for (const shelter of db.shelters) {
      const occ = calculateOccupancyPercent(shelter.totalBeds, shelter.freeBeds);
      if (occ < threshold) continue;

      const hasOpenAlert = db.alerts.some(
        (a) => a.shelterId === shelter.id && !a.acknowledged && !a.resolved
      );
      if (hasOpenAlert) continue;

      const alert: ColdWaveAlert = {
        id: `ALT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        shelterId: shelter.id,
        shelterName: shelter.name,
        zone: shelter.zone,
        severity: 'critical',
        occupancyPercent: occ,
        freeBeds: shelter.freeBeds,
        totalBeds: shelter.totalBeds,
        reason: `Occupancy reached ${occ}% (>= ${threshold}% threshold) during active cold-wave warning.`,
        weatherCondition: `${db.weatherState.advisoryLabel} · Forecast ${db.weatherState.forecastMinTempC}°C`,
        isSimulatedWeather: db.weatherState.isSimulated,
        acknowledged: false,
        acknowledgedBy: null,
        acknowledgedAt: null,
        resolved: false,
        resolvedAt: null,
        resolvedReason: null,
        createdAt: nowIso,
      };

      const act: ActivityEvent = {
        id: `ACT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        type: 'alert',
        shelterId: shelter.id,
        shelterName: shelter.name,
        message: `Cold-wave alert generated for ${shelter.id} (${occ}% occupancy, ${shelter.freeBeds} beds free)`,
        severity: 'critical',
        source: 'Alert Evaluator',
        createdAt: nowIso,
      };

      db.alerts.unshift(alert);
      db.activity.unshift(act);
      createdAlerts.push(alert);

      if (this.dynamoClient) {
        await Promise.all([
          this.dynamoClient.send(
            new PutCommand({ TableName: this.tableName('alerts'), Item: alert })
          ),
          this.dynamoClient.send(
            new PutCommand({ TableName: this.tableName('activity'), Item: act })
          ),
        ]);
      }
    }

    if (!this.dynamoClient && createdAlerts.length > 0) {
      await this.persistDatabase(db);
    }

    return createdAlerts;
  }

  async acknowledgeAlert(
    alertId: string,
    coordinatorName: string
  ): Promise<{ alert: ColdWaveAlert; alreadyAcknowledged: boolean } | null> {
    const db = await this.loadDatabase();
    const target = db.alerts.find((a) => a.id === alertId);
    if (!target) return null;

    if (target.acknowledged) {
      return { alert: target, alreadyAcknowledged: true };
    }

    const nowIso = new Date().toISOString();
    target.acknowledged = true;
    target.acknowledgedBy = coordinatorName.trim() || 'Night Ops Coordinator';
    target.acknowledgedAt = nowIso;

    const act: ActivityEvent = {
      id: `ACT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      type: 'acknowledgement',
      shelterId: target.shelterId,
      shelterName: target.shelterName,
      message: `${target.acknowledgedBy} acknowledged alert for ${target.shelterId} ${target.shelterName}`,
      severity: 'info',
      source: 'Coordinator Console',
      createdAt: nowIso,
    };

    db.activity.unshift(act);

    if (this.dynamoClient) {
      await Promise.all([
        this.dynamoClient.send(
          new UpdateCommand({
            TableName: this.tableName('alerts'),
            Key: { id: target.id },
            UpdateExpression:
              'SET acknowledged = :ack, acknowledgedBy = :by, acknowledgedAt = :at',
            ExpressionAttributeValues: {
              ':ack': true,
              ':by': target.acknowledgedBy,
              ':at': nowIso,
            },
          })
        ),
        this.dynamoClient.send(
          new PutCommand({ TableName: this.tableName('activity'), Item: act })
        ),
      ]);
    } else {
      await this.persistDatabase(db);
    }

    return { alert: target, alreadyAcknowledged: false };
  }

  async resolveAlert(
    alertId: string,
    coordinatorName: string,
    reason?: string
  ): Promise<{ alert: ColdWaveAlert; alreadyResolved: boolean } | null> {
    const db = await this.loadDatabase();
    const target = db.alerts.find((a) => a.id === alertId);
    if (!target) return null;

    if (target.resolved) {
      return { alert: target, alreadyResolved: true };
    }

    const nowIso = new Date().toISOString();
    if (!target.acknowledged) {
      target.acknowledged = true;
      target.acknowledgedBy = coordinatorName.trim() || 'Night Ops Coordinator';
      target.acknowledgedAt = nowIso;
    }

    target.resolved = true;
    target.resolvedAt = nowIso;
    target.resolvedReason =
      reason?.trim() || `Resolved by ${coordinatorName.trim() || 'Night Ops Coordinator'}.`;

    const act: ActivityEvent = {
      id: `ACT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      type: 'acknowledgement',
      shelterId: target.shelterId,
      shelterName: target.shelterName,
      message: `Alert ${target.id} resolved for ${target.shelterId}: ${target.resolvedReason}`,
      severity: 'info',
      source: 'Coordinator Console',
      createdAt: nowIso,
    };

    db.activity.unshift(act);

    if (this.dynamoClient) {
      await Promise.all([
        this.dynamoClient.send(
          new UpdateCommand({
            TableName: this.tableName('alerts'),
            Key: { id: target.id },
            UpdateExpression:
              'SET acknowledged = :ack, acknowledgedBy = :by, acknowledgedAt = :ackAt, resolved = :res, resolvedAt = :resAt, resolvedReason = :resReason',
            ExpressionAttributeValues: {
              ':ack': true,
              ':by': target.acknowledgedBy,
              ':ackAt': target.acknowledgedAt,
              ':res': true,
              ':resAt': nowIso,
              ':resReason': target.resolvedReason,
            },
          })
        ),
        this.dynamoClient.send(
          new PutCommand({ TableName: this.tableName('activity'), Item: act })
        ),
      ]);
    } else {
      await this.persistDatabase(db);
    }

    return { alert: target, alreadyResolved: false };
  }

  async setWeatherSimulation(active: boolean, actor = 'Coordinator Demo Control'): Promise<{
    weatherState: WeatherState;
    generatedAlerts: ColdWaveAlert[];
  }> {
    const db = await this.loadDatabase();
    const nowIso = new Date().toISOString();

    db.weatherState = {
      ...db.weatherState,
      coldWaveWarningActive: active,
      isSimulated: true,
      forecastMinTempC: active ? 4.2 : 11.4,
      advisoryLabel: active
        ? 'Simulated Cold-Wave Advisory (Demo Feed)'
        : 'Simulated Normal Night Weather (Demo Feed)',
      updatedAt: nowIso,
      updatedBy: actor,
    };

    const act: ActivityEvent = {
      id: `ACT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      type: 'weather',
      message: active
        ? 'Simulated cold-wave warning enabled (Demo control)'
        : 'Simulated cold-wave warning disabled (Demo control)',
      severity: active ? 'warning' : 'info',
      source: 'Simulation Control',
      createdAt: nowIso,
    };
    db.activity.unshift(act);

    if (this.dynamoClient) {
      await Promise.all([
        this.dynamoClient.send(
          new PutCommand({
            TableName: this.tableName('config'),
            Item: { key: 'weather_simulation', value: db.weatherState },
          })
        ),
        this.dynamoClient.send(
          new PutCommand({ TableName: this.tableName('activity'), Item: act })
        ),
      ]);
    } else {
      await this.persistDatabase(db);
    }

    const generatedAlerts = active ? await this.evaluateColdWaveAlerts() : [];
    return { weatherState: db.weatherState, generatedAlerts };
  }

  async processIncomingSms(params: {
    senderPhone: string;
    message: string;
    timestamp?: string;
  }): Promise<{
    ok: boolean;
    command: 'FREE' | 'TURNED' | 'SHELTER' | 'STATUS' | 'UNKNOWN';
    reply: string;
    shelter?: ShelterView;
    turnAway?: TurnAwayRecord;
    generatedAlerts?: ColdWaveAlert[];
  }> {
    const raw = params.message.trim();
    const parts = raw.split(/\s+/);
    const verb = (parts[0] || '').toUpperCase();
    const senderPhone = params.senderPhone.trim() || 'Unknown Sender';
    const eventTime =
      params.timestamp && Number.isFinite(new Date(params.timestamp).getTime())
        ? new Date(params.timestamp).toISOString()
        : new Date().toISOString();

    const db = await this.loadDatabase();

    if (verb === 'FREE' && parts.length >= 3) {
      const shelterId = parts[1].toUpperCase();
      const freeCount = Number.parseInt(parts[2], 10);

      if (!Number.isFinite(freeCount) || freeCount < 0) {
        return {
          ok: false,
          command: 'FREE',
          reply: `Invalid bed count "${parts[2]}". Format: FREE <SHELTER_ID> <BEDS>`,
        };
      }

      const shelter = db.shelters.find((s) => s.id.toUpperCase() === shelterId);
      if (!shelter) {
        return {
          ok: false,
          command: 'FREE',
          reply: `Shelter ${shelterId} not found in Alaav registry.`,
        };
      }

      const clampedFree = Math.min(shelter.totalBeds, freeCount);
      const previousFreeBeds = shelter.freeBeds;
      shelter.freeBeds = clampedFree;
      shelter.lastUpdatedAt = eventTime;
      shelter.lastUpdateSource = 'SMS Gateway';
      db.lastSmsAt = eventTime;

      const enriched = enrichShelter(
        shelter,
        db.weatherState.agingThresholdMinutes,
        db.weatherState.staleThresholdMinutes
      );

      const updateRecord: AvailabilityUpdate = {
        id: `UPD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        shelterId: shelter.id,
        shelterName: shelter.name,
        previousFreeBeds,
        freeBeds: clampedFree,
        totalBeds: shelter.totalBeds,
        occupancyPercent: enriched.occupancyPercent,
        status: enriched.status,
        source: 'SMS Gateway',
        senderPhone,
        rawMessage: raw,
        createdAt: eventTime,
      };

      const snapshot = this.createCurrentSnapshot(
        db,
        `SMS ${raw}`,
        shelter.id,
        eventTime
      );

      const act: ActivityEvent = {
        id: `ACT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        type: 'availability',
        shelterId: shelter.id,
        shelterName: shelter.name,
        message: `Caretaker updated availability at ${shelter.id} to ${clampedFree} free beds (${enriched.occupancyPercent}% occupied)`,
        severity: enriched.status === 'red' ? 'warning' : 'info',
        source: 'SMS Gateway',
        createdAt: eventTime,
      };

      // Auto-resolve open alerts for this shelter if occupancy dropped below critical threshold
      const threshold = db.weatherState.criticalThresholdPercent || 90;
      const autoResolvedAlerts: ColdWaveAlert[] = [];
      if (enriched.occupancyPercent < threshold) {
        for (const alert of db.alerts) {
          if (alert.shelterId === shelter.id && !alert.resolved) {
            alert.resolved = true;
            alert.resolvedAt = eventTime;
            alert.resolvedReason = `SMS ${raw} brought occupancy to ${enriched.occupancyPercent}% (< ${threshold}% threshold).`;
            autoResolvedAlerts.push(alert);
          }
        }
      }

      db.updates.unshift(updateRecord);
      db.snapshots.push(snapshot);
      db.activity.unshift(act);

      if (this.dynamoClient) {
        await Promise.all([
          this.dynamoClient.send(
            new PutCommand({ TableName: this.tableName('shelters'), Item: shelter })
          ),
          this.dynamoClient.send(
            new PutCommand({ TableName: this.tableName('updates'), Item: updateRecord })
          ),
          this.dynamoClient.send(
            new PutCommand({ TableName: this.tableName('snapshots'), Item: snapshot })
          ),
          this.dynamoClient.send(
            new PutCommand({ TableName: this.tableName('activity'), Item: act })
          ),
          ...autoResolvedAlerts.map((alert) =>
            this.dynamoClient!.send(
              new PutCommand({ TableName: this.tableName('alerts'), Item: alert })
            )
          ),
          this.dynamoClient.send(
            new PutCommand({
              TableName: this.tableName('config'),
              Item: { key: 'gateway_meta', lastSmsAt: db.lastSmsAt },
            })
          ),
        ]);
      } else {
        await this.persistDatabase(db);
      }

      const generatedAlerts = await this.evaluateColdWaveAlerts();

      return {
        ok: true,
        command: 'FREE',
        reply: `ALAAV: ${shelter.id} updated to ${clampedFree}/${shelter.totalBeds} free beds (${enriched.occupancyPercent}% occupied).`,
        shelter: enriched,
        generatedAlerts,
      };
    }

    if (verb === 'TURNED' && parts.length >= 3) {
      const shelterId = parts[1].toUpperCase();
      const count = Number.parseInt(parts[2], 10);

      if (!Number.isFinite(count) || count <= 0) {
        return {
          ok: false,
          command: 'TURNED',
          reply: `Invalid turn-away count "${parts[2]}". Format: TURNED <SHELTER_ID> <COUNT>`,
        };
      }

      const shelter = db.shelters.find((s) => s.id.toUpperCase() === shelterId);
      if (!shelter) {
        return {
          ok: false,
          command: 'TURNED',
          reply: `Shelter ${shelterId} not found in Alaav registry.`,
        };
      }

      db.lastSmsAt = eventTime;

      const turnAway: TurnAwayRecord = {
        id: `TA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        shelterId: shelter.id,
        shelterName: shelter.name,
        zone: shelter.zone,
        count,
        source: 'SMS Caretaker',
        senderPhone,
        rawMessage: raw,
        createdAt: eventTime,
      };

      const act: ActivityEvent = {
        id: `ACT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        type: 'turnaway',
        shelterId: shelter.id,
        shelterName: shelter.name,
        message: `${count} ${count === 1 ? 'person' : 'people'} reported turned away at ${shelter.name} (${shelter.id})`,
        severity: 'critical',
        source: 'SMS Caretaker',
        createdAt: eventTime,
      };

      db.turnaways.unshift(turnAway);
      db.activity.unshift(act);

      if (this.dynamoClient) {
        await Promise.all([
          this.dynamoClient.send(
            new PutCommand({ TableName: this.tableName('turnaways'), Item: turnAway })
          ),
          this.dynamoClient.send(
            new PutCommand({ TableName: this.tableName('activity'), Item: act })
          ),
          this.dynamoClient.send(
            new PutCommand({
              TableName: this.tableName('config'),
              Item: { key: 'gateway_meta', lastSmsAt: db.lastSmsAt },
            })
          ),
        ]);
      } else {
        await this.persistDatabase(db);
      }

      return {
        ok: true,
        command: 'TURNED',
        reply: `ALAAV: Recorded ${count} turn-away(s) at ${shelter.id}. Coordinator alerted.`,
        turnAway,
      };
    }

    if (verb === 'SHELTER') {
      const query = parts.slice(1).join(' ').trim().toLowerCase();
      const enrichedAll = db.shelters.map((s) =>
        enrichShelter(
          s,
          db.weatherState.agingThresholdMinutes,
          db.weatherState.staleThresholdMinutes
        )
      );

      let candidates = enrichedAll.filter((s) => !s.isStale && s.freeBeds > 0);
      if (query) {
        const matched = candidates.filter(
          (s) =>
            s.id.toLowerCase().includes(query) ||
            s.name.toLowerCase().includes(query) ||
            s.zone.toLowerCase().includes(query) ||
            s.location.toLowerCase().includes(query)
        );
        if (matched.length > 0) {
          candidates = matched;
        }
      }

      candidates.sort((a, b) => b.freeBeds - a.freeBeds);
      const top = candidates.slice(0, 3);
      db.lastSmsAt = eventTime;

      const replySummary =
        top.length > 0
          ? top.map((s) => `${s.id} (${s.freeBeds} free)`).join(', ')
          : 'No verified beds available; contact control room';

      const act: ActivityEvent = {
        id: `ACT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        type: 'seeker',
        shelterId: top[0]?.id,
        shelterName: top[0]?.name,
        message: `Seeker SMS inquiry (${raw}) replied with ${replySummary}`,
        severity: 'info',
        source: 'SMS Seeker',
        createdAt: eventTime,
      };

      db.activity.unshift(act);

      if (this.dynamoClient) {
        await Promise.all([
          this.dynamoClient.send(
            new PutCommand({ TableName: this.tableName('activity'), Item: act })
          ),
          this.dynamoClient.send(
            new PutCommand({
              TableName: this.tableName('config'),
              Item: { key: 'gateway_meta', lastSmsAt: db.lastSmsAt },
            })
          ),
        ]);
      } else {
        await this.persistDatabase(db);
      }

      return {
        ok: true,
        command: 'SHELTER',
        reply:
          top.length > 0
            ? `ALAAV Shelters available: ${top
                .map((s) => `${s.id} ${s.name} (${s.freeBeds} free, ${s.location})`)
                .join(' | ')}`
            : 'ALAAV: No verified open beds nearby right now. Call helpline 1967.',
        shelter: top[0],
      };
    }

    if (verb === 'STATUS' && parts.length >= 2) {
      const shelterId = parts[1].toUpperCase();
      const shelter = db.shelters.find((s) => s.id.toUpperCase() === shelterId);
      if (!shelter) {
        return {
          ok: false,
          command: 'STATUS',
          reply: `Shelter ${shelterId} not found.`,
        };
      }
      const enriched = enrichShelter(
        shelter,
        db.weatherState.agingThresholdMinutes,
        db.weatherState.staleThresholdMinutes
      );
      return {
        ok: true,
        command: 'STATUS',
        reply: `ALAAV ${shelter.id} (${shelter.name}): ${shelter.freeBeds}/${shelter.totalBeds} free (${enriched.occupancyPercent}%).`,
        shelter: enriched,
      };
    }

    return {
      ok: false,
      command: 'UNKNOWN',
      reply:
        'Unrecognized SMS command. Use: FREE <ID> <BEDS>, TURNED <ID> <COUNT>, or SHELTER [AREA].',
    };
  }
}

export const alaavStore = new AlaavStore();
