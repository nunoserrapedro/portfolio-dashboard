import { SheetCellUpdate } from '../services/portfolioSheets';

interface Props {
  open: boolean;
  spreadsheetTitle: string;
  actionDescription: string;
  updates: SheetCellUpdate[];
  saving: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function fmtVal(val: number | string, unit: SheetCellUpdate['unit']): string {
  if (typeof val === 'string') return val;
  if (unit === 'EUR') {
    return `€${val.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
  if (unit === 'BTC') {
    return `${val.toLocaleString('en-US', { maximumFractionDigits: 6 })} BTC`;
  }
  if (unit === 'shares') {
    return `${val.toLocaleString('en-US', { maximumFractionDigits: 4 })} sh`;
  }
  return String(val);
}

export function ConfirmWriteModal({
  open,
  spreadsheetTitle,
  actionDescription,
  updates,
  saving,
  onCancel,
  onConfirm,
}: Props) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-write-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2
            id="confirm-write-title"
            className="text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            Confirm spreadsheet update
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {actionDescription} in{' '}
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {spreadsheetTitle}
            </span>{' '}
            ({updates.length} {updates.length === 1 ? 'item' : 'items'}).
          </p>
        </div>

        <div className="max-h-72 overflow-y-auto px-5 py-3 divide-y divide-slate-100 dark:divide-slate-800">
          {updates.map((u) => (
            <div key={u.range} className="py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                  {u.label}
                </div>
                <div className="font-mono text-slate-500 dark:text-slate-400 truncate">
                  {u.range}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums max-w-[55%]">
                <span className="text-slate-400 line-through truncate">
                  {fmtVal(u.oldValue, u.unit)}
                </span>
                <span className="text-slate-400 shrink-0">→</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                  {fmtVal(u.newValue, u.unit)}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={saving}
            className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50"
          >
            {saving ? 'Updating sheet...' : `Confirm (${updates.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
