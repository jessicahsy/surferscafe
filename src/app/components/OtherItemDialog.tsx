import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';

type Props = {
  onAdd: (price: number, memo: string) => void;
  onCancel: () => void;
};

export function OtherItemDialog({ onAdd, onCancel }: Props) {
  const [price, setPrice] = useState('');
  const [memo, setMemo] = useState('');
  const value = Number(price);

  return (
    <Dialog.Root open onOpenChange={open => !open && onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[92vw] overflow-y-auto max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-[28px] bg-white p-5 shadow-2xl"
        >
          <Dialog.Title className="text-lg font-semibold text-stone-900">其他項目</Dialog.Title>
          <form
            className="mt-4 space-y-4"
            onSubmit={e => {
              e.preventDefault();
              if (value > 0) onAdd(value, memo.trim());
            }}
          >
            <label className="block text-sm font-medium text-stone-700">
              金額
              <input
                autoFocus
                inputMode="numeric"
                value={price}
                onChange={e => setPrice(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="mt-2 w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-2xl font-semibold outline-none focus:border-stone-400"
              />
            </label>
            <label className="block text-sm font-medium text-stone-700">
              名稱／備註（選填）
              <input
                value={memo}
                onChange={e => setMemo(e.target.value)}
                className="mt-2 w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 outline-none focus:border-stone-400"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 font-semibold text-stone-700 hover:bg-stone-100"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={value <= 0}
                className="flex-1 rounded-2xl bg-stone-900 px-4 py-3 font-semibold text-white hover:bg-stone-800 disabled:bg-stone-300"
              >
                加入
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
