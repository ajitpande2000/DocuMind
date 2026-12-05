import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Icon, Spinner } from "./ui.jsx";

// Accessible confirmation dialog (focus trap, Esc to cancel, screen-reader labels) built on Radix UI.
export default function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
  onConfirm,
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="dialog-overlay fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[2px]" />
        <AlertDialog.Content className="dialog-content fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-2xl focus:outline-none">
          <div className="flex gap-4">
            <div
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${
                destructive ? "bg-rose-100 text-rose-600" : "bg-indigo-100 text-indigo-600"
              }`}
            >
              {destructive ? <Icon.trash className="h-5 w-5" /> : <Icon.sparkle className="h-5 w-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <AlertDialog.Title className="text-base font-semibold text-slate-900">{title}</AlertDialog.Title>
              <AlertDialog.Description asChild>
                <div className="mt-1.5 text-sm leading-relaxed text-slate-600">{description}</div>
              </AlertDialog.Description>
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <button
                disabled={loading}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                {cancelLabel}
              </button>
            </AlertDialog.Cancel>
            <button
              onClick={onConfirm}
              disabled={loading}
              className={`flex min-w-[96px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition disabled:opacity-70 ${
                destructive ? "bg-rose-600 hover:bg-rose-700" : "bg-indigo-600 hover:bg-indigo-700"
              }`}
            >
              {loading && <Spinner className="h-4 w-4" />}
              {confirmLabel}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
