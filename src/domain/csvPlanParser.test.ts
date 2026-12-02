import { describe, expect, it } from 'vitest';
import {
  defaultPlanName,
  generateId,
  parseNlmRefs,
  parsePlanCsv,
} from './csvPlanParser';

function makeSequentialIdFactory() {
  let count = 0;
  return () => {
    count += 1;
    return `id-${count}`;
  };
}

describe('defaultPlanName', () => {
  it('formats local year, month, and day', () => {
    const date = new Date(2026, 2, 5, 14, 30, 0);
    expect(defaultPlanName(date)).toBe('Training Plan — 2026-03-05');
  });
});

describe('generateId', () => {
  it('returns non-empty unique identifiers', () => {
    const first = generateId();
    const second = generateId();
    expect(first.length).toBeGreaterThan(0);
    expect(second.length).toBeGreaterThan(0);
    expect(first).not.toBe(second);
  });
});

describe('parseNlmRefs', () => {
  it('parses semicolon and comma delimited PMID and PMC tokens into URLs', () => {
    const result = parseNlmRefs('PMID:38123456; PMC9876543, pmid 12345; pmc 67890');
    expect(result.unrecognized).toEqual([]);
    expect(result.refs).toEqual([
      {
        raw: 'PMID:38123456',
        kind: 'PMID',
        id: '38123456',
        url: 'https://pubmed.ncbi.nlm.nih.gov/38123456/',
      },
      {
        raw: 'PMC9876543',
        kind: 'PMC',
        id: '9876543',
        url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9876543/',
      },
      {
        raw: 'PMID:12345',
        kind: 'PMID',
        id: '12345',
        url: 'https://pubmed.ncbi.nlm.nih.gov/12345/',
      },
      {
        raw: 'PMC67890',
        kind: 'PMC',
        id: '67890',
        url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC67890/',
      },
    ]);
  });

  it('collects unrecognized tokens separately', () => {
    const result = parseNlmRefs('PMID:11111; DOI:10.1000/xyz; bogus');
    expect(result.refs).toHaveLength(1);
    expect(result.unrecognized).toEqual(['DOI:10.1000/xyz', 'bogus']);
  });
});

describe('parsePlanCsv', () => {
  it('parses a valid 11-column RFC-4180 CSV with quoted commas, escaped quotes, embedded newlines, and CRLF', () => {
    const csv = [
      'day_number,day_name,exercise,sets,reps,rest_seconds,target_rpe,target_weight,weight_unit,nlm_ref,notes',
      '2,Lower Body,"Romanian Deadlift, ""Barbell""",4,6-8,120,8,185,lb,"PMID:38123456; PMC9876543","Keep lats tight,\nbrace hard"',
      '1,Upper Push,Incline Dumbbell Press,3,8-10,90,7-8,50,lb,PMID:12345678,"Control eccentric, pause at chest"',
      '1,Upper Push,Cable Lateral Raise,3,12-15,60,8.5,15,lb,,Lean slightly away',
    ].join('\r\n');

    const result = parsePlanCsv(csv, 'lb', makeSequentialIdFactory());

    expect(result.warnings).toEqual([]);
    expect(result.exerciseCount).toBe(3);
    expect(result.days).toHaveLength(2);
    expect(result.days[0].dayNumber).toBe(1);
    expect(result.days[0].dayName).toBe('Upper Push');
    expect(result.days[0].exercises.map((ex) => ex.order)).toEqual([0, 1]);
    expect(result.days[0].exercises[0]).toEqual({
      id: 'id-2',
      order: 0,
      exercise: 'Incline Dumbbell Press',
      sets: 3,
      reps: '8-10',
      restSeconds: 90,
      targetRpe: '7-8',
      targetWeight: 50,
      targetWeightUnit: 'lb',
      nlmRefs: [
        {
          raw: 'PMID:12345678',
          kind: 'PMID',
          id: '12345678',
          url: 'https://pubmed.ncbi.nlm.nih.gov/12345678/',
        },
      ],
      notes: 'Control eccentric, pause at chest',
    });

    expect(result.days[1].dayNumber).toBe(2);
    expect(result.days[1].exercises[0].exercise).toBe('Romanian Deadlift, "Barbell"');
    expect(result.days[1].exercises[0].notes).toBe('Keep lats tight,\nbrace hard');
    expect(result.days[1].exercises[0].nlmRefs).toHaveLength(2);
  });

  it('strips surrounding markdown code fences and leading blank lines', () => {
    const fenced = [
      '',
      '   ',
      '```csv',
      '',
      'DAY_NUMBER, DAY_NAME , EXERCISE , SETS , REPS , REST_SECONDS',
      '1,Full Body,Goblet Squat,3,10,90',
      '```',
      '',
    ].join('\n');

    const result = parsePlanCsv(fenced, 'kg', makeSequentialIdFactory());
    expect(result.warnings).toEqual([]);
    expect(result.exerciseCount).toBe(1);
    expect(result.days[0]).toEqual({
      dayNumber: 1,
      dayName: 'Full Body',
      exercises: [
        {
          id: 'id-1',
          order: 0,
          exercise: 'Goblet Squat',
          sets: 3,
          reps: '10',
          restSeconds: 90,
          nlmRefs: [],
        },
      ],
    });
  });

  it('normalizes LLM quirks for day_number, rest_seconds, target_rpe, target_weight, and weight_unit', () => {
    const csv = [
      'day_number,day_name,exercise,sets,reps,rest_seconds,target_rpe,target_weight,weight_unit',
      'Day 1,Push,Bench Press,3,5,90s,RPE 8,135 lb,',
      '1,Push,Overhead Press,3,8,2m,rpe 7-8,60kg,',
      '1,Push,Dips,3,AMRAP,1:30,,BW,',
      '1,Push,Push-Up,3,15,2 min,,bodyweight,lbs',
      '1,Push,Cable Fly,3,12,45 sec,,25,lbs',
      '1,Push,Triceps Pushdown,3,12,0,,20,kgs',
    ].join('\n');

    const result = parsePlanCsv(csv, 'lb', makeSequentialIdFactory());

    expect(result.exerciseCount).toBe(6);
    expect(result.warnings).toEqual([
      {
        rowNumber: 2,
        field: 'day_number',
        message: 'Normalized "Day 1" to "1".',
      },
    ]);

    const exercises = result.days[0].exercises;
    expect(exercises[0]).toMatchObject({
      restSeconds: 90,
      targetRpe: '8',
      targetWeight: 135,
      targetWeightUnit: 'lb',
    });
    expect(exercises[1]).toMatchObject({
      restSeconds: 120,
      targetRpe: '7-8',
      targetWeight: 60,
      targetWeightUnit: 'kg',
    });
    expect(exercises[2].restSeconds).toBe(90);
    expect(exercises[2].targetWeight).toBeUndefined();
    expect(exercises[2].targetWeightUnit).toBeUndefined();
    expect(exercises[3].restSeconds).toBe(120);
    expect(exercises[3].targetWeight).toBeUndefined();
    expect(exercises[3].targetWeightUnit).toBeUndefined();
    expect(exercises[4]).toMatchObject({
      restSeconds: 45,
      targetWeight: 25,
      targetWeightUnit: 'lb',
    });
    expect(exercises[5]).toMatchObject({
      restSeconds: 0,
      targetWeight: 20,
      targetWeightUnit: 'kg',
    });
  });

  it('falls back to defaultWeightUnit with a warning when target_weight has no valid weight_unit', () => {
    const csv = [
      'day_number,day_name,exercise,sets,reps,rest_seconds,target_weight,weight_unit',
      '1,Pull,Barbell Row,4,8,90,155,',
      '1,Pull,Face Pull,3,15,60,30,stones',
    ].join('\n');

    const result = parsePlanCsv(csv, 'kg', makeSequentialIdFactory());
    expect(result.exerciseCount).toBe(2);
    expect(result.days[0].exercises[0]).toMatchObject({
      targetWeight: 155,
      targetWeightUnit: 'kg',
    });
    expect(result.days[0].exercises[1]).toMatchObject({
      targetWeight: 30,
      targetWeightUnit: 'kg',
    });
    expect(result.warnings).toHaveLength(2);
    expect(result.warnings[0]).toMatchObject({ rowNumber: 2, field: 'weight_unit' });
    expect(result.warnings[1]).toMatchObject({ rowNumber: 3, field: 'weight_unit' });
  });

  it('emits non-blocking warnings for unrecognized nlm_ref tokens, conflicting day_name, blank optional defaults, and skipped invalid rows', () => {
    const csv = [
      'day_number,day_name,exercise,sets,reps,rest_seconds,nlm_ref',
      '1,Upper Push,Bench Press,3,8,90,"PMID:99999; NOTAREF"',
      '1,Push Variant,Incline Press,3,,,',
      '0,Invalid Day,Squat,3,5,120,',
      '2,Legs,,3,10,90,',
      '2,Legs,Leg Press,abc,10,90,',
      '2,,Split Squat,3,10,badrest,',
    ].join('\n');

    const result = parsePlanCsv(csv, 'lb', makeSequentialIdFactory());
    expect(result.exerciseCount).toBe(3);
    expect(result.days).toHaveLength(2);

    expect(result.days[0].dayName).toBe('Upper Push');
    expect(result.days[0].exercises[0].nlmRefs).toHaveLength(1);
    expect(result.days[0].exercises[1]).toMatchObject({
      reps: '—',
      restSeconds: 60,
    });

    expect(result.days[1].dayName).toBe('Day 2');
    expect(result.days[1].exercises[0].restSeconds).toBe(60);

    expect(result.warnings.some((w) => w.rowNumber === 2 && w.field === 'nlm_ref')).toBe(true);
    expect(result.warnings.some((w) => w.rowNumber === 3 && w.field === 'day_name')).toBe(true);
    expect(result.warnings.some((w) => w.rowNumber === 3 && w.field === 'reps')).toBe(true);
    expect(result.warnings.some((w) => w.rowNumber === 3 && w.field === 'rest_seconds')).toBe(true);
    expect(result.warnings.some((w) => w.rowNumber === 4 && w.field === 'day_number')).toBe(true);
    expect(result.warnings.some((w) => w.rowNumber === 5 && w.field === 'exercise')).toBe(true);
    expect(result.warnings.some((w) => w.rowNumber === 6 && w.field === 'sets')).toBe(true);
    expect(result.warnings.some((w) => w.rowNumber === 7 && w.field === 'day_name')).toBe(true);
    expect(result.warnings.some((w) => w.rowNumber === 7 && w.field === 'rest_seconds')).toBe(true);
  });

  it('returns zero exercises with warnings when CSV is empty, missing required headers, or has only invalid rows', () => {
    const empty = parsePlanCsv('   \n  ', 'lb');
    expect(empty.days).toEqual([]);
    expect(empty.exerciseCount).toBe(0);
    expect(empty.warnings.length).toBeGreaterThan(0);

    const missingHeader = parsePlanCsv('day_number,exercise\n1,Bench', 'lb');
    expect(missingHeader.days).toEqual([]);
    expect(missingHeader.exerciseCount).toBe(0);
    expect(missingHeader.warnings[0].message).toContain('day_name');

    const allInvalid = parsePlanCsv(
      [
        'day_number,day_name,exercise,sets,reps,rest_seconds',
        'x,Upper,Bench,3,8,90',
        '1,Upper,,3,8,90',
        '1,Upper,Bench,0,8,90',
      ].join('\n'),
      'lb',
    );
    expect(allInvalid.days).toEqual([]);
    expect(allInvalid.exerciseCount).toBe(0);
    expect(allInvalid.warnings).toHaveLength(3);
  });
});
