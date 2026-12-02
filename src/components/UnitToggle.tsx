import type { WeightUnit } from '../domain/types';

interface UnitToggleProps {
  value: WeightUnit;
  onChange: (unit: WeightUnit) => void;
}

const UNITS: readonly WeightUnit[] = ['lb', 'kg'];

export function UnitToggle({ value, onChange }: UnitToggleProps) {
  return (
    <div
      role="group"
      aria-label="Weight unit"
      className="inline-flex rounded-lg border border-slate-700 bg-slate-800 p-0.5"
    >
      {UNITS.map((unit) => {
        const active = value === unit;
        return (
          <button
            key={unit}
            type="button"
            aria-pressed={active}
            onClick={() => {
              if (!active) {
                onChange(unit);
              }
            }}
            className={`min-w-9 rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
              active
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {unit}
          </button>
        );
      })}
    </div>
  );
}
