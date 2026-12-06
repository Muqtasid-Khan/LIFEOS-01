import {
  getLanguageMeta,
  type ClockFormat,
  type DateFormatOption,
  type LocaleCode,
  type NumeralSystem,
  type UnitSystem,
} from '../../shared/constants.ts';

export interface FormatPreferences {
  locale: LocaleCode;
  timeZone: string;
  dateFormat: DateFormatOption;
  clock: ClockFormat;
  currency: string;
  numeralSystem: NumeralSystem;
  units: UnitSystem;
}

export function getIntlLocale(locale: LocaleCode, numeralSystem: NumeralSystem = 'latn'): string {
  const base = getLanguageMeta(locale).bcp47;
  return numeralSystem === 'arab' ? `${base}-u-nu-arabext` : `${base}-u-nu-latn`;
}

export function formatNumber(
  value: number,
  locale: LocaleCode,
  numeralSystem: NumeralSystem = 'latn',
  options?: Intl.NumberFormatOptions
): string {
  return new Intl.NumberFormat(getIntlLocale(locale, numeralSystem), options).format(value);
}

export function formatCurrencyMinor(
  minorAmount: number,
  currencyCode: string,
  locale: LocaleCode,
  numeralSystem: NumeralSystem = 'latn'
): string {
  const majorAmount = minorAmount / 100;
  try {
    return new Intl.NumberFormat(getIntlLocale(locale, numeralSystem), {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(majorAmount);
  } catch {
    return `${currencyCode} ${majorAmount.toFixed(2)}`;
  }
}

export function formatTimeInZone(
  date: Date,
  prefs: Pick<FormatPreferences, 'locale' | 'timeZone' | 'clock' | 'numeralSystem'>
): string {
  try {
    return new Intl.DateTimeFormat(getIntlLocale(prefs.locale, prefs.numeralSystem), {
      timeZone: prefs.timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: prefs.clock === '12h',
    }).format(date);
  } catch {
    return date.toLocaleTimeString();
  }
}

export function formatDisplayTime(
  date: Date,
  prefs: Pick<FormatPreferences, 'locale' | 'timeZone' | 'clock' | 'numeralSystem'> | null | undefined
): string {
  return formatTimeInZone(
    date,
    prefs ?? {
      locale: 'en',
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      clock: '12h',
      numeralSystem: 'latn',
    }
  );
}

export function formatDateInZone(
  date: Date,
  prefs: Pick<FormatPreferences, 'locale' | 'timeZone' | 'dateFormat' | 'numeralSystem'>
): string {
  const intlLoc = getIntlLocale(prefs.locale, prefs.numeralSystem);
  try {
    if (prefs.dateFormat === 'dd MMM yyyy') {
      return new Intl.DateTimeFormat(intlLoc, {
        timeZone: prefs.timeZone,
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(date);
    }

    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: prefs.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);

    const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const month = parts.find((p) => p.type === 'month')?.value ?? '01';
    const day = parts.find((p) => p.type === 'day')?.value ?? '01';

    const localizeDigits = (str: string) =>
      prefs.numeralSystem === 'arab'
        ? str.replace(/\d/g, (d) => String.fromCharCode(0x06f0 + Number(d)))
        : str;

    if (prefs.dateFormat === 'dd/MM/yyyy') return localizeDigits(`${day}/${month}/${year}`);
    if (prefs.dateFormat === 'MM/dd/yyyy') return localizeDigits(`${month}/${day}/${year}`);
    return localizeDigits(`${year}-${month}-${day}`);
  } catch {
    return date.toDateString();
  }
}

export function formatFullDisplayDate(
  date: Date,
  prefs: Pick<FormatPreferences, 'locale' | 'timeZone' | 'numeralSystem'>
): string {
  try {
    return new Intl.DateTimeFormat(getIntlLocale(prefs.locale, prefs.numeralSystem), {
      timeZone: prefs.timeZone,
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

export function formatHijriDate(
  date: Date,
  locale: LocaleCode,
  timeZone: string,
  numeralSystem: NumeralSystem = 'latn'
): string | null {
  try {
    const base = getLanguageMeta(locale).bcp47;
    const nu = numeralSystem === 'arab' ? 'arabext' : 'latn';
    return new Intl.DateTimeFormat(`${base}-u-ca-islamic-umalqura-nu-${nu}`, {
      timeZone,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return null;
  }
}

export function getCountryDefaults(countryCode: string): {
  currency: string;
  weekStart: 0 | 1 | 6;
  clock: ClockFormat;
  units: UnitSystem;
} {
  const code = countryCode.toUpperCase();
  const defaults: Record<
    string,
    { currency: string; weekStart: 0 | 1 | 6; clock: ClockFormat; units: UnitSystem }
  > = {
    US: { currency: 'USD', weekStart: 0, clock: '12h', units: 'imperial' },
    CA: { currency: 'CAD', weekStart: 0, clock: '12h', units: 'metric' },
    GB: { currency: 'GBP', weekStart: 1, clock: '24h', units: 'metric' },
    PK: { currency: 'PKR', weekStart: 1, clock: '12h', units: 'metric' },
    AE: { currency: 'AED', weekStart: 6, clock: '12h', units: 'metric' },
    SA: { currency: 'SAR', weekStart: 0, clock: '12h', units: 'metric' },
    EG: { currency: 'EGP', weekStart: 6, clock: '12h', units: 'metric' },
    IN: { currency: 'INR', weekStart: 1, clock: '12h', units: 'metric' },
    BD: { currency: 'BDT', weekStart: 0, clock: '12h', units: 'metric' },
    CN: { currency: 'CNY', weekStart: 1, clock: '24h', units: 'metric' },
    JP: { currency: 'JPY', weekStart: 0, clock: '24h', units: 'metric' },
    KR: { currency: 'KRW', weekStart: 0, clock: '12h', units: 'metric' },
    ID: { currency: 'IDR', weekStart: 1, clock: '24h', units: 'metric' },
    DE: { currency: 'EUR', weekStart: 1, clock: '24h', units: 'metric' },
    FR: { currency: 'EUR', weekStart: 1, clock: '24h', units: 'metric' },
    ES: { currency: 'EUR', weekStart: 1, clock: '24h', units: 'metric' },
    IT: { currency: 'EUR', weekStart: 1, clock: '24h', units: 'metric' },
    BR: { currency: 'BRL', weekStart: 0, clock: '24h', units: 'metric' },
    RU: { currency: 'RUB', weekStart: 1, clock: '24h', units: 'metric' },
    AU: { currency: 'AUD', weekStart: 1, clock: '12h', units: 'metric' },
    MY: { currency: 'MYR', weekStart: 1, clock: '12h', units: 'metric' },
    TR: { currency: 'TRY', weekStart: 1, clock: '24h', units: 'metric' },
  };
  return defaults[code] ?? { currency: 'USD', weekStart: 1, clock: '12h', units: 'metric' };
}

export const COMMON_COUNTRIES = [
  { code: 'US', labelKey: 'countries.US' },
  { code: 'GB', labelKey: 'countries.GB' },
  { code: 'CA', labelKey: 'countries.CA' },
  { code: 'AU', labelKey: 'countries.AU' },
  { code: 'PK', labelKey: 'countries.PK' },
  { code: 'SA', labelKey: 'countries.SA' },
  { code: 'AE', labelKey: 'countries.AE' },
  { code: 'EG', labelKey: 'countries.EG' },
  { code: 'IN', labelKey: 'countries.IN' },
  { code: 'BD', labelKey: 'countries.BD' },
  { code: 'CN', labelKey: 'countries.CN' },
  { code: 'JP', labelKey: 'countries.JP' },
  { code: 'KR', labelKey: 'countries.KR' },
  { code: 'ID', labelKey: 'countries.ID' },
  { code: 'MY', labelKey: 'countries.MY' },
  { code: 'TR', labelKey: 'countries.TR' },
  { code: 'DE', labelKey: 'countries.DE' },
  { code: 'FR', labelKey: 'countries.FR' },
  { code: 'ES', labelKey: 'countries.ES' },
  { code: 'IT', labelKey: 'countries.IT' },
  { code: 'BR', labelKey: 'countries.BR' },
  { code: 'RU', labelKey: 'countries.RU' },
] as const;

export function getSupportedTimeZones(): string[] {
  try {
    const intlAny = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    if (typeof intlAny.supportedValuesOf === 'function') {
      return intlAny.supportedValuesOf('timeZone');
    }
  } catch {
    // fallback below
  }
  return [
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Berlin',
    'Asia/Dubai',
    'Asia/Riyadh',
    'Asia/Karachi',
    'Asia/Kolkata',
    'Asia/Kuala_Lumpur',
    'Asia/Tokyo',
    'Australia/Sydney',
  ];
}
