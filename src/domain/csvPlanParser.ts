import type {
  ExercisePrescription,
  NlmReference,
  WeightUnit,
  WorkoutDay,
} from './types';

export interface ParseWarning {
  rowNumber: number;
  field?: string;
  message: string;
}

export interface ParsePlanResult {
  days: WorkoutDay[];
  warnings: ParseWarning[];
  exerciseCount: number;
}

type ColumnName =
  | 'day_number'
  | 'day_name'
  | 'exercise'
  | 'sets'
  | 'reps'
  | 'rest_seconds'
  | 'target_rpe'
  | 'target_weight'
  | 'weight_unit'
  | 'nlm_ref'
  | 'notes';

const REQUIRED_COLUMNS: readonly ColumnName[] = [
  'day_number',
  'day_name',
  'exercise',
  'sets',
  'reps',
  'rest_seconds',
];

const KNOWN_COLUMNS: ReadonlySet<string> = new Set<ColumnName>([
  'day_number',
  'day_name',
  'exercise',
  'sets',
  'reps',
  'rest_seconds',
  'target_rpe',
  'target_weight',
  'weight_unit',
  'nlm_ref',
  'notes',
]);

interface RawCsvRow {
  rowNumber: number;
  fields: string[];
}

export function generateId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function defaultPlanName(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `Training Plan — ${year}-${month}-${day}`;
}

export function parseNlmRefs(raw: string): {
  refs: NlmReference[];
  unrecognized: string[];
} {
  const refs: NlmReference[] = [];
  const unrecognized: string[] = [];

  const tokens = raw
    .split(/[;,]/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);

  for (const token of tokens) {
    const pmidMatch = /^PMID:?\s*(\d+)$/i.exec(token);
    if (pmidMatch) {
      const id = pmidMatch[1];
      refs.push({
        raw: `PMID:${id}`,
        kind: 'PMID',
        id,
        url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
      });
      continue;
    }

    const pmcMatch = /^PMC\s*(\d+)$/i.exec(token);
    if (pmcMatch) {
      const id = pmcMatch[1];
      refs.push({
        raw: `PMC${id}`,
        kind: 'PMC',
        id,
        url: `https://pmc.ncbi.nlm.nih.gov/articles/PMC${id}/`,
      });
      continue;
    }

    unrecognized.push(token);
  }

  return { refs, unrecognized };
}

function stripMarkdownFences(rawInput: string): string {
  let text = rawInput.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  text = text.replace(/^(?:[ \t]*\n)+/, '');

  const openingFence = /^```[^\n]*\n?/.exec(text);
  if (openingFence) {
    text = text.slice(openingFence[0].length);
  }

  text = text.replace(/(?:\n[ \t]*)+$/, '');

  const closingFence = /(?:^|\n)[ \t]*```[ \t]*$/.exec(text);
  if (closingFence) {
    text = text.slice(0, closingFence.index);
  }

  text = text.replace(/^(?:[ \t]*\n)+/, '');
  return text;
}

function parseRfc4180Rows(input: string): RawCsvRow[] {
  const rows: RawCsvRow[] = [];
  let fields: string[] = [];
  let field = '';
  let inQuotes = false;
  let logicalRowNumber = 1;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(field);
      field = '';
    } else if (ch === '\n') {
      fields.push(field);
      if (fields.some((cell) => cell.trim().length > 0)) {
        rows.push({ rowNumber: logicalRowNumber, fields });
      }
      fields = [];
      field = '';
      logicalRowNumber += 1;
    } else {
      field += ch;
    }
  }

  fields.push(field);
  if (fields.some((cell) => cell.trim().length > 0)) {
    rows.push({ rowNumber: logicalRowNumber, fields });
  }

  return rows;
}

function normalizeWeightUnit(raw: string): WeightUnit | undefined {
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'lb' || normalized === 'lbs') {
    return 'lb';
  }
  if (normalized === 'kg' || normalized === 'kgs') {
    return 'kg';
  }
  return undefined;
}

function parseRestSeconds(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }

  if (/^\d+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 10);
  }

  const secondsMatch = /^(\d+)\s*(?:s|sec|secs|second|seconds)$/i.exec(trimmed);
  if (secondsMatch) {
    return Number.parseInt(secondsMatch[1], 10);
  }

  const minutesMatch = /^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)$/i.exec(trimmed);
  if (minutesMatch) {
    return Math.round(Number.parseFloat(minutesMatch[1]) * 60);
  }

  const clockMatch = /^(\d+):([0-5]\d)$/.exec(trimmed);
  if (clockMatch) {
    return Number.parseInt(clockMatch[1], 10) * 60 + Number.parseInt(clockMatch[2], 10);
  }

  return undefined;
}

interface DayAccumulator {
  dayNumber: number;
  dayName: string;
  hasExplicitDayName: boolean;
  exercises: ExercisePrescription[];
}

export function parsePlanCsv(
  rawInput: string,
  defaultWeightUnit: WeightUnit,
  idFactory: () => string = generateId,
): ParsePlanResult {
  const warnings: ParseWarning[] = [];
  const cleaned = stripMarkdownFences(rawInput);

  if (cleaned.trim().length === 0) {
    warnings.push({
      rowNumber: 1,
      message: 'CSV input is empty.',
    });
    return { days: [], warnings, exerciseCount: 0 };
  }

  const rows = parseRfc4180Rows(cleaned);
  if (rows.length === 0) {
    warnings.push({
      rowNumber: 1,
      message: 'CSV input is empty.',
    });
    return { days: [], warnings, exerciseCount: 0 };
  }

  const headerRow = rows[0];
  const columnIndex: Partial<Record<ColumnName, number>> = {};
  headerRow.fields.forEach((rawHeader, index) => {
    const normalized = rawHeader.replace(/^\uFEFF/, '').trim().toLowerCase();
    if (KNOWN_COLUMNS.has(normalized) && columnIndex[normalized as ColumnName] === undefined) {
      columnIndex[normalized as ColumnName] = index;
    }
  });

  const missingRequired = REQUIRED_COLUMNS.filter(
    (column) => columnIndex[column] === undefined,
  );
  if (missingRequired.length > 0) {
    warnings.push({
      rowNumber: headerRow.rowNumber,
      message: `Missing required CSV column(s): ${missingRequired.join(', ')}.`,
    });
    return { days: [], warnings, exerciseCount: 0 };
  }

  const readCell = (fields: string[], column: ColumnName): string => {
    const index = columnIndex[column];
    if (index === undefined) {
      return '';
    }
    return fields[index] ?? '';
  };

  const dayMap = new Map<number, DayAccumulator>();

  for (let i = 1; i < rows.length; i += 1) {
    const { rowNumber, fields } = rows[i];

    const rawDayNumber = readCell(fields, 'day_number').trim();
    const dayPrefixMatch = /^day\s+(.+)$/i.exec(rawDayNumber);
    const dayNumberToken = dayPrefixMatch ? dayPrefixMatch[1].trim() : rawDayNumber;
    if (dayPrefixMatch) {
      warnings.push({
        rowNumber,
        field: 'day_number',
        message: `Normalized "${rawDayNumber}" to "${dayNumberToken}".`,
      });
    }

    if (!/^\d+$/.test(dayNumberToken) || Number.parseInt(dayNumberToken, 10) < 1) {
      warnings.push({
        rowNumber,
        field: 'day_number',
        message: `Invalid day_number "${rawDayNumber}"; row skipped.`,
      });
      continue;
    }
    const dayNumber = Number.parseInt(dayNumberToken, 10);

    const exercise = readCell(fields, 'exercise').trim();
    if (exercise.length === 0) {
      warnings.push({
        rowNumber,
        field: 'exercise',
        message: 'Missing exercise name; row skipped.',
      });
      continue;
    }

    const rawSets = readCell(fields, 'sets').trim();
    if (!/^\d+$/.test(rawSets) || Number.parseInt(rawSets, 10) < 1) {
      warnings.push({
        rowNumber,
        field: 'sets',
        message: `Invalid sets "${rawSets}"; row skipped.`,
      });
      continue;
    }
    const sets = Number.parseInt(rawSets, 10);

    const rawDayName = readCell(fields, 'day_name').trim();
    const hasExplicitDayName = rawDayName.length > 0;
    const dayName = hasExplicitDayName ? rawDayName : `Day ${dayNumber}`;
    if (!hasExplicitDayName) {
      warnings.push({
        rowNumber,
        field: 'day_name',
        message: `Missing day_name; defaulted to "${dayName}".`,
      });
    }

    const rawReps = readCell(fields, 'reps').trim();
    const reps = rawReps.length > 0 ? rawReps : '—';
    if (rawReps.length === 0) {
      warnings.push({
        rowNumber,
        field: 'reps',
        message: 'Missing reps; defaulted to "—".',
      });
    }

    const rawRest = readCell(fields, 'rest_seconds').trim();
    const parsedRest = parseRestSeconds(rawRest);
    const restSeconds = parsedRest ?? 60;
    if (parsedRest === undefined) {
      warnings.push({
        rowNumber,
        field: 'rest_seconds',
        message: rawRest.length > 0
          ? `Unparseable rest_seconds "${rawRest}"; defaulted to 60.`
          : 'Missing rest_seconds; defaulted to 60.',
      });
    }

    const rawRpe = readCell(fields, 'target_rpe').trim();
    const cleanedRpe = rawRpe.replace(/^rpe\s*/i, '').trim();
    const targetRpe = cleanedRpe.length > 0 ? cleanedRpe : undefined;

    const rawWeight = readCell(fields, 'target_weight').trim();
    const rawUnit = readCell(fields, 'weight_unit').trim();
    let targetWeight: number | undefined;
    let targetWeightUnit: WeightUnit | undefined;

    if (
      rawWeight.length > 0 &&
      !/^(?:bw|bodyweight|body\s*weight)$/i.test(rawWeight)
    ) {
      const weightMatch = /^(\d+(?:\.\d+)?)\s*(lbs?|kgs?)?$/i.exec(rawWeight);
      if (weightMatch) {
        targetWeight = Number.parseFloat(weightMatch[1]);
        const embeddedUnit = weightMatch[2]
          ? normalizeWeightUnit(weightMatch[2])
          : undefined;
        const columnUnit = rawUnit.length > 0
          ? normalizeWeightUnit(rawUnit)
          : undefined;

        if (columnUnit) {
          targetWeightUnit = columnUnit;
        } else if (rawUnit.length === 0 && embeddedUnit) {
          targetWeightUnit = embeddedUnit;
        } else {
          targetWeightUnit = defaultWeightUnit;
          warnings.push({
            rowNumber,
            field: 'weight_unit',
            message: rawUnit.length > 0
              ? `Unrecognized weight_unit "${rawUnit}"; defaulted to "${defaultWeightUnit}".`
              : `Missing weight_unit for target_weight ${targetWeight}; defaulted to "${defaultWeightUnit}".`,
          });
        }
      } else {
        warnings.push({
          rowNumber,
          field: 'target_weight',
          message: `Unparseable target_weight "${rawWeight}"; ignored.`,
        });
      }
    }

    const rawNlmRef = readCell(fields, 'nlm_ref').trim();
    const { refs: nlmRefs, unrecognized } = rawNlmRef.length > 0
      ? parseNlmRefs(rawNlmRef)
      : { refs: [], unrecognized: [] };
    for (const token of unrecognized) {
      warnings.push({
        rowNumber,
        field: 'nlm_ref',
        message: `Ignored unrecognized NLM reference "${token}".`,
      });
    }

    const rawNotes = readCell(fields, 'notes').trim();
    const notes = rawNotes.length > 0 ? rawNotes : undefined;

    let accumulator = dayMap.get(dayNumber);
    if (!accumulator) {
      accumulator = {
        dayNumber,
        dayName,
        hasExplicitDayName,
        exercises: [],
      };
      dayMap.set(dayNumber, accumulator);
    } else if (hasExplicitDayName) {
      if (!accumulator.hasExplicitDayName) {
        accumulator.dayName = rawDayName;
        accumulator.hasExplicitDayName = true;
      } else if (accumulator.dayName !== rawDayName) {
        warnings.push({
          rowNumber,
          field: 'day_name',
          message: `Day ${dayNumber} already named "${accumulator.dayName}"; ignored "${rawDayName}".`,
        });
      }
    }

    const prescription: ExercisePrescription = {
      id: idFactory(),
      order: accumulator.exercises.length,
      exercise,
      sets,
      reps,
      restSeconds,
      ...(targetRpe !== undefined ? { targetRpe } : {}),
      ...(targetWeight !== undefined && targetWeightUnit !== undefined
        ? { targetWeight, targetWeightUnit }
        : {}),
      nlmRefs,
      ...(notes !== undefined ? { notes } : {}),
    };

    accumulator.exercises.push(prescription);
  }

  const days: WorkoutDay[] = Array.from(dayMap.values())
    .sort((a, b) => a.dayNumber - b.dayNumber)
    .map(({ dayNumber, dayName, exercises }) => ({
      dayNumber,
      dayName,
      exercises,
    }));

  const exerciseCount = days.reduce((sum, day) => sum + day.exercises.length, 0);

  return { days, warnings, exerciseCount };
}
