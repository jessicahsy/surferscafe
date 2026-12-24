import { useRef, useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { Mode } from './Inventory';
import { checkOwnerCode } from '../sheets';

const errors = {
  wrong: '安全碼不對',
  locked: '輸入錯誤太多次，請一小時後再試',
  not_set: 'Apps Script 還沒設定安全碼（OWNER_CODE）',
  outdated: 'Apps Script 還沒更新，無法確認安全碼',
  failed: '無法確認安全碼，請檢查網路後再試一次',
};

type Props = {
  mode: Mode;
  /** Gets the code, which the Apps Script asks for again when saving. */
  onUnlock: (code: string) => void;
  onCancel: () => void;
};

/** Asks for the security code, each time because helpers share the device. */
export function CodeDialog({ mode, onUnlock, onCancel }: Props) {
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<keyof typeof errors | null>(null);

  // The answer can arrive after 取消.
  const cancelled = useRef(false);

  const cancel = () => {
    cancelled.current = true;
    onCancel();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // Chinese keyboards can type full-width digits.
    const typed = code.normalize('NFKC').trim();
    if (checking || !typed) return;

    setChecking(true);
    setError(null);
    try {
      const { status } = await checkOwnerCode(mode, typed);
      if (cancelled.current) return;
      if (status === 'ok') return onUnlock(typed);
      setError(status);
      setCode('');
    } catch (reason) {
      console.error('Failed to check the code:', reason);
      setError(reason instanceof Error && reason.message === 'Unknown action' ? 'outdated' : 'failed');
    }
    setChecking(false);
  };

  return (
    <Dialog.Root open onOpenChange={open => !open && cancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        {/* Near the top, so the keyboard does not cover it. */}
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[12vh] z-50 max-h-[84vh] w-[92vw] overflow-y-auto max-w-md -translate-x-1/2 rounded-[28px] bg-white p-6 shadow-2xl"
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
            {error && (
              <p role="alert" className="mt-3 font-medium text-rose-700">
                {errors[error]}
              </p>
            )}
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={cancel}
                className="flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 font-semibold text-stone-700 transition hover:bg-stone-100"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={checking || !code.trim()}
                className="flex-1 rounded-2xl bg-stone-900 px-4 py-3 font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300"
              >
                {checking ? '確認中…' : '確定'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
