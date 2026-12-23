import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { Order } from '../App';
import {
  PAID_METHODS,
  isUnpaid,
  payOrder,
  summarizeOrders,
  unpaidAmount,
  type DaySummary,
  type PaidMethod,
} from '../orderMath';
import type { CloseMode, CloseResult, DailyLog } from '../sheets';

type Props = {
  date: string;
  orders: Order[];
  /** Records late payments, then logs the day. Rejects if the log could not be saved. */
  onClose: (paid: Order[], mode: CloseMode) => Promise<CloseResult>;
  onDismiss: () => void;
};

const KEEP = '保留未付款';

const money = (value: number) => `$${value.toLocaleString()}`;

function toRows(log: DailyLog): [string, string][] {
  return [
    ['訂單數', String(log.orders_count)],
    ['營業額', money(log.revenue)],
    ['現金', money(log.cash_amount)],
    ['LINE Pay', money(log.line_amount)],
    ['街口支付', money(log.jko_amount)],
    ['刷卡', money(log.card_amount)],
  ];
}

function toLog(date: string, summary: DaySummary): DailyLog {
  return {
    date,
    orders_count: summary.orderCount,
    revenue: summary.total,
    cash_amount: summary.payments['現金'],
    line_amount: summary.payments['LINE Pay'],
    jko_amount: summary.payments['街口支付'],
    card_amount: summary.payments['刷卡'],
    settled_at: '',
  };
}

function LogTable({ logs }: { logs: { title: string; log: DailyLog }[] }) {
  return (
    <table className="w-full text-sm text-stone-700">
      <thead>
        <tr className="text-stone-500">
          <th />
          {logs.map(({ title }) => (
            <th key={title} className="py-1 text-right font-medium">{title}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {toRows(logs[0].log).map(([label], index) => (
          <tr key={label} className="border-t border-stone-100">
            <td className="py-2">{label}</td>
            {logs.map(({ title, log }) => (
              <td key={title} className="py-2 text-right font-semibold text-stone-900">
                {toRows(log)[index][1]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CloseDay({ date, orders, onClose, onDismiss }: Props) {
  // Frozen at opening: closing removes these orders from the device.
  const [dayOrders, setDayOrders] = useState(orders);
  const [choices, setChoices] = useState<Record<string, PaidMethod | typeof KEEP>>({});
  const [existing, setExisting] = useState<DailyLog | null>(null);
  const [saved, setSaved] = useState<DailyLog | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const unpaid = dayOrders.filter(isUnpaid);
  const unfinished = dayOrders.filter(order => order.status === '製作中');
  const resolved = dayOrders.map(order => {
    const choice = choices[order.id];
    return isUnpaid(order) && choice && choice !== KEEP ? payOrder(order, choice) : order;
  });
  const summary = summarizeOrders(resolved);
  const undecided = unpaid.some(order => !choices[order.id]);

  const submit = async (mode: CloseMode) => {
    if (busy) return;
    setBusy(true);
    setError('');

    const newlyPaid = resolved.filter((order, index) => order !== dayOrders[index]);
    setDayOrders(resolved);

    try {
      const result = await onClose(newlyPaid, mode);
      if (result.status === 'conflict') setExisting(result.existing);
      else setSaved(result.saved);
    } catch (err) {
      console.error('Failed to close the day:', err);
      const outdated = String(err).includes('Unknown action');
      setError(
        outdated
          ? 'Google Apps Script 尚未更新，無法結算。訂單仍保留在此裝置。'
          : '結算未儲存，請檢查網路後再試一次。訂單仍保留在此裝置。'
      );
    } finally {
      setBusy(false);
    }
  };

  const buttonClass =
    'flex-1 rounded-2xl px-4 py-3 font-semibold transition disabled:cursor-not-allowed disabled:opacity-40';
  const primary = `${buttonClass} bg-stone-900 text-white hover:bg-stone-800`;
  const secondary = `${buttonClass} border border-stone-200 bg-white text-stone-700 hover:bg-stone-100`;

  return (
    <Dialog.Root open onOpenChange={open => !open && !busy && onDismiss()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-black/45" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-[100] max-h-[90vh] w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[28px] bg-white p-6 shadow-2xl"
        >
          <Dialog.Title
            className={`text-2xl font-semibold tracking-tight ${
              existing && !saved ? 'text-rose-700' : 'text-stone-900'
            }`}
          >
            {saved ? '記帳成功' : existing ? '當日已有結算紀錄' : '結算'}
          </Dialog.Title>
          <p className="mt-1 text-sm text-stone-500">{date}</p>

          <div className="mt-4 space-y-4">
            {saved && <LogTable logs={[{ title: '已儲存', log: saved }]} />}

            {!saved && existing && (
              <>
                <p
                  role="alert"
                  className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
                >
                  {existing.settled_at && `上次結算時間 ${existing.settled_at}。`}
                  要將這次的訂單加入原紀錄，還是取代原紀錄？
                </p>
                <LogTable
                  logs={[
                    { title: '原紀錄', log: existing },
                    { title: '這次', log: toLog(date, summary) },
                  ]}
                />
              </>
            )}

            {!saved && !existing && (
              <>
                {unpaid.length > 0 && (
                  <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4">
                    <p className="font-semibold text-rose-700">{unpaid.length} 張訂單尚未付款</p>
                    <div className="mt-3 space-y-2">
                      {unpaid.map(order => (
                        <label
                          key={order.id}
                          className="flex items-center justify-between gap-3 text-sm text-stone-800"
                        >
                          <span>{order.id} · {money(unpaidAmount(order))}</span>
                          <select
                            aria-label={`${order.id} 付款方式`}
                            value={choices[order.id] ?? ''}
                            onChange={e =>
                              setChoices(prev => ({
                                ...prev,
                                [order.id]: e.target.value as PaidMethod | typeof KEEP,
                              }))
                            }
                            className="rounded-xl border border-stone-200 bg-white px-3 py-2"
                          >
                            <option value="" disabled>請選擇</option>
                            {PAID_METHODS.map(method => (
                              <option key={method} value={method}>已付：{method}</option>
                            ))}
                            <option value={KEEP}>{KEEP}（不計入）</option>
                          </select>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {unfinished.length > 0 && (
                  <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-700">
                    <p className="font-semibold">{unfinished.length} 張訂單仍在製作中，將視為已完成</p>
                    <p className="mt-1 text-stone-500">{unfinished.map(order => order.id).join('、')}</p>
                  </div>
                )}

                <LogTable logs={[{ title: '這次結算', log: toLog(date, summary) }]} />
              </>
            )}

            {error && (
              <p role="alert" className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p>
            )}
          </div>

          <div className="mt-5 flex gap-2">
            {saved ? (
              <button type="button" onClick={onDismiss} className={primary}>確定</button>
            ) : (
              <>
                <button type="button" onClick={onDismiss} disabled={busy} className={secondary}>取消</button>
                {existing ? (
                  <>
                    <button type="button" onClick={() => submit('overwrite')} disabled={busy} className={secondary}>
                      取代
                    </button>
                    <button type="button" onClick={() => submit('combine')} disabled={busy} className={primary}>
                      合併
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => submit('check')}
                    disabled={busy || undecided || summary.orderCount === 0}
                    className={primary}
                  >
                    {busy ? '儲存中…' : '確認結算'}
                  </button>
                )}
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
