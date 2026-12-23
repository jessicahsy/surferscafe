import { useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';

/** Keeps helpers from changing things by accident. It is not security: this code is public. */
const OWNER_CODE = '261';

type Props = {
  onUnlock: () => void;
  onCancel: () => void;
};

/** Asks for the security code, each time because helpers share the device. */
export function CodeDialog({ onUnlock, onCancel }: Props) {
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Chinese keyboards can type full-width digits.
    if (code.normalize('NFKC').trim() === OWNER_CODE) return onUnlock();
    setCode('');
    setWrong(true);
  };

  return (
    <Dialog.Root open onOpenChange={open => !open && onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        {/* Near the top, so the keyboard does not cover it. */}
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[12vh] z-50 w-[92vw] max-w-md -translate-x-1/2 rounded-[28px] bg-white p-6 shadow-2xl"
        >
          <Dialog.Title className="text-2xl font-semibold tracking-tight text-stone-900">
            請輸入安全碼
          </Dialog.Title>
          <form onSubmit={submit}>
            {/* Not a password field, so the shared device never offers to save the code. */}
            <input
              aria-label="安全碼"
              type="text"
              autoComplete="off"
              inputMode="numeric"
              value={code}
              onChange={event => setCode(event.target.value)}
              className="mt-4 w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-2xl tracking-widest text-stone-900 outline-none [-webkit-text-security:disc] focus:border-stone-400"
            />
            {wrong && (
              <p role="alert" className="mt-3 font-medium text-rose-700">
                安全碼不對
              </p>
            )}
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 font-semibold text-stone-700 transition hover:bg-stone-100"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!code.trim()}
                className="flex-1 rounded-2xl bg-stone-900 px-4 py-3 font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300"
              >
                確定
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
