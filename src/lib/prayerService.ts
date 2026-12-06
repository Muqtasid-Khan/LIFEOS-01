import { CalculationMethod, Coordinates, Madhab, PrayerTimes, HighLatitudeRule } from 'adhan';
import type { PrayerCalcMethod } from '../../shared/constants.ts';

export interface PrayerAdjustments {
  fajr: number;
  sunrise: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
}

export const DEFAULT_PRAYER_ADJUSTMENTS: PrayerAdjustments = {
  fajr: 0,
  sunrise: 0,
  dhuhr: 0,
  asr: 0,
  maghrib: 0,
  isha: 0,
};

export interface CalculatedDayPrayers {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
  nextPrayer: 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha' | 'none';
  nextPrayerTime: Date | null;
}

export interface CityPreset {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  defaultMethod: PrayerCalcMethod;
}

export const CITY_PRESETS: CityPreset[] = [
  { name: 'Karachi', country: 'PK', latitude: 24.8607, longitude: 67.0011, defaultMethod: 'Karachi' },
  { name: 'Lahore', country: 'PK', latitude: 31.5204, longitude: 74.3587, defaultMethod: 'Karachi' },
  { name: 'Islamabad', country: 'PK', latitude: 33.6844, longitude: 73.0479, defaultMethod: 'Karachi' },
  { name: 'Makkah', country: 'SA', latitude: 21.3891, longitude: 39.8579, defaultMethod: 'UmmAlQura' },
  { name: 'Madinah', country: 'SA', latitude: 24.5247, longitude: 39.5692, defaultMethod: 'UmmAlQura' },
  { name: 'Riyadh', country: 'SA', latitude: 24.7136, longitude: 46.6753, defaultMethod: 'UmmAlQura' },
  { name: 'Dubai', country: 'AE', latitude: 25.2048, longitude: 55.2708, defaultMethod: 'Dubai' },
  { name: 'Istanbul', country: 'TR', latitude: 41.0082, longitude: 28.9784, defaultMethod: 'Turkey' },
  { name: 'Cairo', country: 'EG', latitude: 30.0444, longitude: 31.2357, defaultMethod: 'Egyptian' },
  { name: 'Kuala Lumpur', country: 'MY', latitude: 3.139, longitude: 101.6869, defaultMethod: 'Singapore' },
  { name: 'London', country: 'GB', latitude: 51.5072, longitude: -0.1276, defaultMethod: 'MoonsightingCommittee' },
  { name: 'Toronto', country: 'CA', latitude: 43.6532, longitude: -79.3832, defaultMethod: 'NorthAmerica' },
  { name: 'New York', country: 'US', latitude: 40.7128, longitude: -74.006, defaultMethod: 'NorthAmerica' },
  { name: 'Delhi', country: 'IN', latitude: 28.6139, longitude: 77.209, defaultMethod: 'Karachi' },
  { name: 'Jakarta', country: 'ID', latitude: -6.2088, longitude: 106.8456, defaultMethod: 'Singapore' },
];

export function resolveAdhanParams(
  methodName: string,
  asrMethod: 'standard' | 'hanafi',
  adjustments: Partial<PrayerAdjustments> = {}
) {
  const map: Record<string, () => ReturnType<typeof CalculationMethod.MuslimWorldLeague>> = {
    MuslimWorldLeague: () => CalculationMethod.MuslimWorldLeague(),
    NorthAmerica: () => CalculationMethod.NorthAmerica(),
    Egyptian: () => CalculationMethod.Egyptian(),
    Karachi: () => CalculationMethod.Karachi(),
    UmmAlQura: () => CalculationMethod.UmmAlQura(),
    Dubai: () => CalculationMethod.Dubai(),
    MoonsightingCommittee: () => CalculationMethod.MoonsightingCommittee(),
    Qatar: () => CalculationMethod.Qatar(),
    Kuwait: () => CalculationMethod.Kuwait(),
    Singapore: () => CalculationMethod.Singapore(),
    Tehran: () => CalculationMethod.Tehran(),
    Turkey: () => CalculationMethod.Turkey(),
  };

  const factory = map[methodName] ?? map.MuslimWorldLeague;
  const params = factory();
  params.madhab = asrMethod === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule = HighLatitudeRule.recommended(new Coordinates(0, 0));

  const clampAdj = (val: unknown) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.max(-30, Math.min(30, Math.round(n)));
  };

  params.adjustments.fajr = clampAdj(adjustments.fajr);
  params.adjustments.sunrise = clampAdj(adjustments.sunrise);
  params.adjustments.dhuhr = clampAdj(adjustments.dhuhr);
  params.adjustments.asr = clampAdj(adjustments.asr);
  params.adjustments.maghrib = clampAdj(adjustments.maghrib);
  params.adjustments.isha = clampAdj(adjustments.isha);

  return params;
}

export function calculatePrayerTimesForDate(
  date: Date,
  latitude: number,
  longitude: number,
  methodName: string,
  asrMethod: 'standard' | 'hanafi',
  adjustmentsJson?: string
): CalculatedDayPrayers {
  let adjustments: Partial<PrayerAdjustments> = {};
  if (adjustmentsJson) {
    try {
      adjustments = JSON.parse(adjustmentsJson) as Partial<PrayerAdjustments>;
    } catch {
      adjustments = {};
    }
  }

  const coords = new Coordinates(latitude, longitude);
  const params = resolveAdhanParams(methodName, asrMethod, adjustments);
  params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  const pt = new PrayerTimes(coords, date, params);

  const rawNext = pt.nextPrayer(date);
  let nextPrayer: CalculatedDayPrayers['nextPrayer'] = 'none';
  if (rawNext === 'fajr') nextPrayer = 'fajr';
  else if (rawNext === 'sunrise') nextPrayer = 'sunrise';
  else if (rawNext === 'dhuhr') nextPrayer = 'dhuhr';
  else if (rawNext === 'asr') nextPrayer = 'asr';
  else if (rawNext === 'maghrib') nextPrayer = 'maghrib';
  else if (rawNext === 'isha') nextPrayer = 'isha';

  const nextPrayerTime = nextPrayer === 'none' ? null : pt.timeForPrayer(rawNext);

  return {
    fajr: pt.fajr,
    sunrise: pt.sunrise,
    dhuhr: pt.dhuhr,
    asr: pt.asr,
    maghrib: pt.maghrib,
    isha: pt.isha,
    nextPrayer,
    nextPrayerTime,
  };
}

export function isHijriRamadan(date: Date, timeZone: string): boolean {
  try {
    const parts = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', {
      timeZone,
      month: 'numeric',
    }).formatToParts(date);
    const monthPart = parts.find((p) => p.type === 'month')?.value;
    return monthPart === '9';
  } catch {
    return false;
  }
}

export function parsePrayerAdjustments(raw?: string): PrayerAdjustments {
  if (!raw) return { ...DEFAULT_PRAYER_ADJUSTMENTS };
  try {
    const parsed = JSON.parse(raw) as Partial<PrayerAdjustments>;
    return {
      fajr: Number(parsed.fajr) || 0,
      sunrise: Number(parsed.sunrise) || 0,
      dhuhr: Number(parsed.dhuhr) || 0,
      asr: Number(parsed.asr) || 0,
      maghrib: Number(parsed.maghrib) || 0,
      isha: Number(parsed.isha) || 0,
    };
  } catch {
    return { ...DEFAULT_PRAYER_ADJUSTMENTS };
  }
}
