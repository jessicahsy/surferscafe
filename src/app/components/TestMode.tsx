import * as Dialog from '@radix-ui/react-dialog';
import { FlaskConical } from 'lucide-react';

type DialogProps = {
  onConfirm: () => void;
  onCancel: () => void;
};

export function TestModeDialog({ onConfirm, onCancel }: DialogProps) {
  return (
    <Dialog.Root open onOpenChange={open => !open && onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[92vw] overflow-y-auto max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[28px] bg-white p-6 shadow-2xl">
          <Dialog.Title className="text-2xl font-semibold tracking-tight text-stone-900">
            進入測試模式？
          </Dialog.Title>
          <Dialog.Description className="mt-3 leading-relaxed text-stone-700">
            測試模式的訂單、支出和結算只會寫入測試用的 Google Sheet。有客人時請不要使用。
          </Dialog.Description>
          <div className="mt-6 flex gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 rounded-2xl bg-stone-900 px-4 py-3 font-semibold text-white transition hover:bg-stone-800"
            >
              取消
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 font-semibold text-stone-700 transition hover:bg-stone-100"
            >
              進入測試模式
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Its height must match --test-banner-height in App.tsx. */
export function TestModeBanner({ onExit }: { onExit: () => void }) {
  return (
    <div className="sticky top-0 z-50 flex h-14 items-center justify-between gap-3 bg-fuchsia-700 px-4 text-white md:px-6">
      <p className="flex min-w-0 items-center gap-2 font-semibold">
        <FlaskConical className="h-5 w-5 shrink-0" />
        <span className="shrink-0">測試模式</span>
        <span className="truncate text-sm font-medium">不會記到正式帳，請勿接真的訂單</span>
      </p>
      <button
        type="button"
        onClick={onExit}
        className="shrink-0 rounded-2xl bg-white px-4 py-2 text-sm font-semibold text-fuchsia-800 transition hover:bg-fuchsia-50"
      >
        回到正式模式
      </button>
    </div>
  );
}

/** Drawn above dialogs, which cover the banner. */
export function TestModeFrame() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[200] border-[6px] border-fuchsia-700"
    />
  );
}
