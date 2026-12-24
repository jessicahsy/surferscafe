import { useMemo, useState } from 'react';
import { Clock, Trash2, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { format } from 'date-fns';
import * as Dialog from '@radix-ui/react-dialog';
import type { Order } from '../App';
import { enterClass } from '../transitions';
import { PAID_METHODS, amountDue, isUnpaid, unpaidAmount, type PaidMethod } from '../orderMath';

type Props = {
  orders: Order[];
  updateOrderStatus: (orderId: string, status: '製作中' | '完成' | '待付款') => void;
  updateOrderPaymentMethod: (orderId: string, method: PaidMethod) => Promise<void>;
  updateOrderMemo: (orderId: string, itemId: string, memo: string) => void;
  removeOrder: (order: Order) => Promise<boolean>;
};

type EditingMemoState = {
  orderId: string;
  itemId: string;
  itemName: string;
} | null;

export function ActiveOrders({
  orders,
  updateOrderStatus,
  updateOrderPaymentMethod,
  updateOrderMemo,
  removeOrder,
}: Props) {
  const [editingMemo, setEditingMemo] = useState<EditingMemoState>(null);
  const [memoText, setMemoText] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const [selectedPaymentMethods, setSelectedPaymentMethods] = useState<
    Record<string, PaidMethod>
  >({});

  const paymentOptions = PAID_METHODS;

  const activeOrders = useMemo(
    () =>
      orders
        .filter((o) => o.status === '製作中' || o.status === '待付款')
        .sort((a, b) => a.sequence - b.sequence),
    [orders]
  );

  const completedOrders = useMemo(
    () => orders.filter((o) => o.status === '完成').sort((a, b) => a.sequence - b.sequence),
    [orders]
  );

  const openMemo = (orderId: string, itemId: string, itemName: string, existingMemo = '') => {
    setEditingMemo({ orderId, itemId, itemName });
    setMemoText(existingMemo);
  };

  const handleSaveMemo = () => {
    if (!editingMemo) return;
    updateOrderMemo(editingMemo.orderId, editingMemo.itemId, memoText.trim());
    setEditingMemo(null);
    setMemoText('');
  };

  const confirmDeleteOrder = async () => {
    if (!orderToDelete || deleting) return;
    setDeleting(true);
    if (await removeOrder(orderToDelete)) setOrderToDelete(null);
    setDeleting(false);
  };

  const OrderCard = ({ order }: { order: Order }) => {
    return (
      <div
        className={`flex h-full min-h-0 flex-col overflow-hidden rounded-[28px] border bg-white p-3 shadow-sm ${
          order.status === '完成' ? 'border-emerald-200' : 'border-stone-200'
        }`}
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-stone-900">{order.id}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-500">
              <Clock className="h-3.5 w-3.5" />
              {format(order.timestamp, 'HH:mm')}
            </p>
          </div>

          <div
            className={`rounded-full px-3 py-1 text-sm font-medium ${
              order.status === '完成'
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {order.status}
          </div>
        </div>

        {order.serviceType && (
          <div className="mb-3 rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-600">
            服務：{order.serviceType}
          </div>
        )}

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {order.items.map((item) => (
            <div key={item.id} className="rounded-2xl bg-stone-50 px-3 py-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-stone-900">{item.name}</span>
                    <span className="text-sm text-stone-500">x{item.quantity}</span>

                    {item.requiresMemo && !item.memo?.trim() && (
                      <button
                        onClick={() => openMemo(order.id, item.id, item.name, item.memo || '')}
                        className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800"
                      >
                        需備註
                      </button>
                    )}
                  </div>

                  {item.memo?.trim() && (
                    <p className="mt-1 text-xs text-stone-500">備註：{item.memo}</p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {order.status === '完成' && (
          <div className="mt-4 rounded-3xl border border-stone-200 bg-stone-50 p-3 text-sm text-stone-700">
            <div className="space-y-2">
              {order.paymentSplits.map((split, index) => (
                <div key={`${split.method}-${index}`} className="flex items-center justify-between gap-3 rounded-2xl bg-white px-3 py-2">
                  <div>
                    <p className="font-medium text-stone-900">{split.method}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-stone-900">${split.amount}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-col gap-2">
          {order.status === '待付款' ? (
            <div className="space-y-2">
              <label className="block text-sm font-medium text-stone-500">應收 ${unpaidAmount(order)} · 選擇付款方式</label>
              <div className="flex gap-2">
                <select
                  value={selectedPaymentMethods[order.id] ?? paymentOptions[0]}
                  onChange={e =>
                    setSelectedPaymentMethods(prev => ({
                      ...prev,
                      [order.id]: e.target.value as PaidMethod,
                    }))
                  }
                  className="flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-stone-900 outline-none focus:border-stone-400"
                >
                  {paymentOptions.map(method => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
                <button
                  onClick={async () => {
                    const method = selectedPaymentMethods[order.id] ?? paymentOptions[0];
                    await updateOrderPaymentMethod(order.id, method);
                  }}
                  className="rounded-2xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-stone-800"
                >
                  收款完成
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() =>
                updateOrderStatus(order.id, order.status === '製作中' ? '完成' : '製作中')
              }
              className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                order.status === '完成'
                  ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                  : 'bg-stone-900 text-white hover:bg-stone-800'
              }`}
            >
              {order.status === '製作中' ? '完成訂單' : '製作中'}
            </button>
          )}

          <button
            onClick={() => setOrderToDelete(order)}
            className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-stone-600 transition hover:bg-stone-100"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="h-full min-h-0 overflow-hidden px-4 py-5 md:px-6 lg:px-8">
      <div className="mx-auto flex h-full min-h-0 max-w-7xl flex-col gap-6 overflow-hidden">
        <section className="flex min-h-0 flex-[1.15] flex-col">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">進行中</h2>
            </div>
            <div className="rounded-2xl bg-stone-100 px-3 py-2 text-sm font-medium text-stone-700">
              {activeOrders.length} 張進行中
            </div>
          </div>

          {activeOrders.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-[28px] border border-dashed border-stone-200 bg-white px-4 py-12 text-center text-stone-500 shadow-sm">
              目前沒有進行中的訂單
            </div>
          ) : (
            <div className="h-[60vh] min-h-80 overflow-x-auto overflow-y-hidden">
              <div className="grid h-full grid-flow-col auto-cols-[minmax(16rem,18rem)] gap-3 pb-2 items-stretch">
                {activeOrders.map((order) => (
                  <div key={order.id} className="h-full">
                    <OrderCard order={order} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {completedOrders.length > 0 && (
        <>
          {/* Outside the page, which moves while it opens and would take the button along. */}
          {createPortal(
            <button
              onClick={() => setShowCompleted(true)}
              className={`fixed bottom-5 right-5 z-30 rounded-2xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white shadow-xl transition hover:bg-stone-800 ${enterClass}`}
            >
              已完成 ({completedOrders.length})
            </button>,
            document.body
          )}

          <Dialog.Root open={showCompleted} onOpenChange={setShowCompleted}>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />

              <Dialog.Content className="fixed inset-3 z-50 flex flex-col overflow-y-auto sm:inset-6 rounded-[32px] bg-stone-100 p-5 shadow-2xl">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <Dialog.Title className="text-2xl font-semibold tracking-tight text-stone-900">
                      已完成訂單
                    </Dialog.Title>
                    <p className="text-sm text-stone-500">{completedOrders.length} 張完成</p>
                  </div>

                  <Dialog.Close className="rounded-full p-2 text-stone-500 transition hover:bg-white hover:text-stone-900">
                    <X className="h-6 w-6" />
                  </Dialog.Close>
                </div>

                <div className="min-h-80 flex-1 overflow-x-auto overflow-y-hidden">
                  <div className="grid h-full grid-flow-col auto-cols-[minmax(12rem,16rem)] gap-3 pb-2 items-stretch">
                    {completedOrders.map((order) => (
                      <div key={order.id} className="h-full">
                        <OrderCard order={order} />
                      </div>
                    ))}
                  </div>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </>
      )}

      <Dialog.Root open={editingMemo !== null} onOpenChange={(open) => !open && setEditingMemo(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[92vw] overflow-y-auto max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[28px] border border-stone-200 bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <Dialog.Title className="text-lg font-semibold text-stone-900">填寫備註</Dialog.Title>
                <p className="text-sm text-stone-500">{editingMemo?.itemName}</p>
              </div>

              <Dialog.Close className="rounded-full p-2 text-stone-500 transition hover:bg-stone-100 hover:text-stone-900">
                <X className="h-5 w-5" />
              </Dialog.Close>
            </div>

            <textarea
              value={memoText}
              onChange={(e) => setMemoText(e.target.value)}
              placeholder="請輸入備註..."
              className="min-h-32 w-full rounded-2xl border border-stone-200 bg-stone-50 p-4 text-stone-900 outline-none focus:border-stone-400"
            />

            <div className="mt-4 flex gap-2">
              <button
                onClick={() => {
                  setEditingMemo(null);
                  setMemoText('');
                }}
                className="flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 font-semibold text-stone-700 transition hover:bg-stone-100"
              >
                取消
              </button>
              <button
                onClick={handleSaveMemo}
                className="flex-1 rounded-2xl bg-stone-900 px-4 py-3 font-semibold text-white transition hover:bg-stone-800"
              >
                儲存
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={Boolean(orderToDelete)} onOpenChange={(open) => !open && setOrderToDelete(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[92vw] overflow-y-auto max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[28px] border border-stone-200 bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <Dialog.Title className="text-lg font-semibold text-stone-900">取消訂單</Dialog.Title>
                <p className="text-sm text-stone-500">確定要取消 {orderToDelete?.id} 嗎？此動作無法復原。</p>
                {orderToDelete && !isUnpaid(orderToDelete) && (
                  <p className="mt-2 text-sm font-semibold text-rose-700">
                    請退款 ${amountDue(orderToDelete)}（
                    {orderToDelete.paymentSplits.map(s => `${s.method} $${s.amount}`).join('、')}）
                  </p>
                )}
              </div>

              <Dialog.Close className="rounded-full p-2 text-stone-500 transition hover:bg-stone-100 hover:text-stone-900">
                <X className="h-5 w-5" />
              </Dialog.Close>
            </div>

            <div className="mt-4 flex gap-2">
              <Dialog.Close asChild>
                <button className="flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 font-semibold text-stone-700 transition hover:bg-stone-100">
                  返回
                </button>
              </Dialog.Close>
              <button
                onClick={confirmDeleteOrder}
                disabled={deleting}
                className="flex-1 rounded-2xl bg-rose-600 px-4 py-3 font-semibold text-white transition hover:bg-rose-700"
              >
                {deleting ? '處理中…' : '確認取消訂單'}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}