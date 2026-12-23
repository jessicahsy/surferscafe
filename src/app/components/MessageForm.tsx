import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { Mail } from 'lucide-react';
import type { Mode } from './Inventory';
import { sendMessage, type MessageDraft } from '../sheets';

type Props = {
  mode: Mode;
  draft: MessageDraft;
  onDraftChange: Dispatch<SetStateAction<MessageDraft>>;
};

// The limits must match the ones in apps-script/Code.gs.
const MAX_SUBJECT_LENGTH = 100;
const MAX_MESSAGE_LENGTH = 2000;

const results = {
  sent: '留言已送出，謝謝！',
  limit: '今天的留言已達上限，沒有送出。請直接問傑哥，或明天再送。',
  failed: '沒有確認送出，內容還在。請檢查網路，再按一次「送出」。',
};

const fieldClass =
  'w-full rounded-3xl border border-stone-200 bg-stone-50 px-4 py-3 text-stone-900 outline-none focus:border-stone-400';

export function MessageForm({ mode, draft, onDraftChange }: Props) {
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<keyof typeof results | null>(null);

  const isValid = draft.subject.trim() !== '' && draft.message.trim() !== '';

  // An edited message is a new one, so it needs a new id to be emailed.
  const edit = (change: Partial<MessageDraft>) => {
    onDraftChange({ ...draft, ...change, id: crypto.randomUUID() });
    setResult(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isValid || sending) return;
    setSending(true);
    setResult(null);

    try {
      const { status } = await sendMessage(mode, draft);
      if (status === 'sent') {
        onDraftChange(current =>
          current.id === draft.id ? { id: '', subject: '', message: '' } : current
        );
      }
      setResult(status);
    } catch (error) {
      console.error('Failed to send the message:', error);
      setResult('failed');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="rounded-[28px] border border-stone-200 bg-white p-6 shadow-sm">
      <h3 className="flex items-center gap-3 text-lg font-semibold text-stone-900">
        <Mail className="h-5 w-5 shrink-0 text-amber-700" />
        留言箱
      </h3>
      <form onSubmit={handleSubmit} className="mt-4 grid gap-4">
        <label className="block text-sm font-medium text-stone-700">
          <span className="mb-2 block">主旨</span>
          <input
            value={draft.subject}
            onChange={e => edit({ subject: e.target.value })}
            maxLength={MAX_SUBJECT_LENGTH}
            disabled={sending}
            className={fieldClass}
          />
        </label>
        <label className="block text-sm font-medium text-stone-700">
          <span className="mb-2 block">內容</span>
          <textarea
            value={draft.message}
            onChange={e => edit({ message: e.target.value })}
            maxLength={MAX_MESSAGE_LENGTH}
            disabled={sending}
            rows={5}
            placeholder="需要回覆的話，請寫下你的名字。"
            className={fieldClass}
          />
        </label>
        <button
          type="submit"
          disabled={!isValid || sending}
          className="rounded-3xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-400"
        >
          {sending ? '送出中…' : '送出'}
        </button>
        {result && (
          <p
            role={result === 'sent' ? 'status' : 'alert'}
            className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
              result === 'sent'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-rose-300 bg-rose-50 text-rose-700'
            }`}
          >
            {results[result]}
          </p>
        )}
      </form>
    </section>
  );
}
