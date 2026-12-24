import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { Menu } from './components/Menu';
import { Checkout } from './components/Checkout';
import { ActiveOrders } from './components/ActiveOrders';
import { DailySummary } from './components/DailySummary';
import { Home } from './components/Home';
import { Guide } from './components/Guide';
import { OwnerPage } from './components/OwnerPage';
import { CloseDay } from './components/CloseDay';
import { ExpenseEntry } from './components/ExpenseEntry';
import { House, LayoutGrid, ClipboardList, BarChart3, DollarSign } from 'lucide-react';

import { TestModeBanner, TestModeFrame } from './components/TestMode';
import { categoryNames, fetchInventory, type InventoryItem, type Mode } from './components/Inventory';
import { getMenuImageUrl } from './images';
import {
  findUnclosedDays,
  formatLocalDateKey,
  isMerchOnly,
  isUnpaid,
  orderDateKey,
  payOrder,
  type PaidMethod,
} from './orderMath';
import { orderKey, readUnconfirmedClosing, saveClosing } from './closing';
import { TabPill, enterClass } from './transitions';
import { fetchExpenses, logExpense, logOrder, type CloseMode, type Expense, type MessageDraft } from './sheets';

const STORAGE_KEYS = {
  live: {
    orders: 'menu_system_orders_v1',
    nextOrderNumber: 'menu_system_next_order_number_v1',
  },
  test: {
    orders: 'menu_system_test_orders_v1',
    nextOrderNumber: 'menu_system_test_next_order_number_v1',
  },
};

export type MenuCategory = '飲品' | '食品' | '商品';

export type MenuItem = {
  id: string;
  name: string;
  price: number;
  category: MenuCategory;
  imageUrl?: string;
  requiresMemo?: boolean;
};

export type CartItem = MenuItem & {
  quantity: number;
  memo?: string;
  /** Set on 其他 lines, which each have their own id and price. */
  menuItemId?: string;
};

export type PaymentMethod =
  | '現金'
  | 'LINE Pay'
  | '街口支付'
  | '刷卡'
  | '待付款';

export type PaymentSplit = {
  method: PaymentMethod;
  amount: number;
};

export type Order = {
  id: string;
  sequence: number;
  items: CartItem[];
  cafeTotal: number;
  paymentSplits: PaymentSplit[];
  status: '製作中' | '完成' | '待付款';
  serviceType?: '內用' | '外帶';
  timestamp: Date;
  needsMemo: boolean;
};


type View = 'home' | 'guide' | 'owner' | 'menu' | 'checkout' | 'orders' | 'summary' | 'expense';

type StoredOrder = Omit<Order, 'timestamp'> & {
  timestamp: string;
};

function toStoredOrder(order: Order): StoredOrder {
  return {
    ...order,
    // Photos taken in the app are part of the address, and would fill up the storage.
    items: order.items.map(item => ({ ...item, imageUrl: undefined })),
    timestamp: order.timestamp.toISOString(),
  };
}

function fromStoredOrder(order: StoredOrder): Order {
  return {
    ...order,
    timestamp: new Date(order.timestamp),
  };
}

function readStoredOrders(mode: Mode): Order[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS[mode].orders);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredOrder[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map(fromStoredOrder);
  } catch {
    return [];
  }
}

function readStoredNextOrderNumber(mode: Mode): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS[mode].nextOrderNumber);
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : 1;
  } catch {
    return 1;
  }
}

export default function App() {
  // Never saved, so opening or reloading the app always starts in live mode.
  const [mode, setMode] = useState<Mode>('live');

  return (
    <>
      {/* Stays mounted in test mode, so live requests still running can finish properly. */}
      <Pos mode="live" hidden={mode === 'test'} onModeChange={setMode} />
      {mode === 'test' && <Pos mode="test" onModeChange={setMode} />}
      <Toaster position="top-center" richColors />
    </>
  );
}

type PosProps = {
  mode: Mode;
  hidden?: boolean;
  onModeChange: (mode: Mode) => void;
};

/** The whole register for one mode, with its own sheet, orders and cart. */
function Pos({ mode, hidden = false, onModeChange }: PosProps) {
  const [currentView, setCurrentView] = useState<View>('home');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [orders, setOrders] = useState<Order[]>(() => readStoredOrders(mode));
  const [nextOrderNumber, setNextOrderNumber] = useState<number>(() =>
    readStoredNextOrderNumber(mode)
  );
  const [today, setToday] = useState(() => formatLocalDateKey(new Date()));
  const [closingDate, setClosingDate] = useState<string | null>(null);
  // Kept here so a half-written message survives leaving the guide to serve a customer.
  const [messageDraft, setMessageDraft] = useState<MessageDraft>({ id: '', subject: '', message: '' });

  // The app often stays open overnight, so check for a new day while it runs.
  useEffect(() => {
    const checkDate = () => setToday(formatLocalDateKey(new Date()));
    const timer = window.setInterval(checkDate, 60_000);
    window.addEventListener('focus', checkDate);
    document.addEventListener('visibilitychange', checkDate);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', checkDate);
      document.removeEventListener('visibilitychange', checkDate);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS[mode].orders, JSON.stringify(orders.map(toStoredOrder)));
    } catch (error) {
      console.error('Failed to save orders locally:', error);
    }
  }, [mode, orders]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS[mode].nextOrderNumber, String(nextOrderNumber));
    } catch (error) {
      console.error('Failed to save next order number locally:', error);
    }
  }, [mode, nextOrderNumber]);

  const addToCart = (item: MenuItem) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === item.id);

      if (existing) {
        return prev.map(i =>
          i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }

      return [...prev, { ...item, quantity: 1 }];
    });
  };

  const addOtherToCart = (item: MenuItem, price: number, memo: string) => {
    setCart(prev => [
      ...prev,
      { ...item, id: `${item.id}~${Date.now()}`, menuItemId: item.id, price, memo, quantity: 1 },
    ]);
  };

  const updateCartQuantity = (itemId: string, quantity: number) => {
    setCart(prev => {
      if (quantity <= 0) {
        return prev.filter(i => i.id !== itemId);
      }

      return prev.map(i => (i.id === itemId ? { ...i, quantity } : i));
    });
  };

  const clearCart = () => setCart([]);

  // Counts loads and saves, so that a slow load never replaces a later change.
  const inventoryVersion = useRef(0);

  const loadInventory = useCallback(async () => {
    const version = ++inventoryVersion.current;
    const rows = await fetchInventory(mode);
    if (version === inventoryVersion.current) setInventory(rows);
  }, [mode]);

  useEffect(() => {
    loadInventory().catch(error => {
      console.error('Failed to load menu inventory:', error);
    });
  }, [loadInventory]);

  const updateInventory = (saved: InventoryItem) => {
    inventoryVersion.current += 1;
    setInventory(prev =>
      prev.some(item => item.item_id === saved.item_id)
        ? prev.map(item => (item.item_id === saved.item_id ? saved : item))
        : [...prev, saved]
    );
  };

  // Kept here so that the list shows at once when 支出 is opened again.
  const [expenses, setExpenses] = useState<Pick<Expense, 'date' | 'item' | 'amount'>[]>([]);
  // Counts loads and saves, so that a slow load never hides an expense saved after it began.
  const expensesVersion = useRef(0);

  const loadExpenses = useCallback(async () => {
    const version = ++expensesVersion.current;
    const rows = await fetchExpenses(mode);
    if (version === expensesVersion.current) setExpenses(rows);
  }, [mode]);

  const saveExpense = async (item: string, amount: number) => {
    const date = formatLocalDateKey(new Date());
    await logExpense(mode, date, item, amount);
    expensesVersion.current += 1;
    setExpenses(prev => [...prev, { date, item, amount }]);
    toast.success('支出已記錄');
  };

  const menuItems = useMemo<MenuItem[]>(
    () =>
      inventory
        .filter(row => row.active === 1)
        .map(row => ({
          id: row.item_id,
          name: row.item_name,
          price: row.price,
          category: categoryNames[row.category],
          imageUrl: row.image_url || getMenuImageUrl(row.item_id) || undefined,
          requiresMemo: false,
        })),
    [inventory]
  );

  const createOrder = async (
    paymentSplits: PaymentSplit[],
    serviceType?: '內用' | '外帶'
  ) => {
    if (cart.length === 0 || isMerchOnly(cart)) return;

    const cafeTotal = cart
      .filter(item => item.category !== '商品')
      .reduce((sum, item) => sum + item.price * item.quantity, 0);

    const needsMemo = cart.some(item => item.requiresMemo && !item.memo?.trim());

    const orderNumber = nextOrderNumber;

    const newOrder: Order = {
      id: `#${String(orderNumber).padStart(4, '0')}`,
      sequence: orderNumber,
      items: cart.map(item => ({ ...item })),
      cafeTotal,
      paymentSplits,
      status: paymentSplits.some(split => split.method === '待付款') ? '待付款' : '製作中',
      serviceType,
      timestamp: new Date(),
      needsMemo,
    };

    setOrders(prev => [...prev, newOrder]);
    setNextOrderNumber(prev => prev + 1);
    clearCart();
    setCurrentView('orders');

    if (newOrder.status !== '待付款') {
      await reportOrderLog(newOrder);
    }
  };

  const reportOrderLog = async (order: Order) => {
    try {
      await logOrder(mode, order);
    } catch (error) {
      console.error('Failed to log order:', error);
      toast.error(`訂單 ${order.id} 未能寫入 Google Sheet`);
    }
  };

  const updateOrderStatus = (
    orderId: string,
    status: '製作中' | '完成' | '待付款'
  ) => {
    setOrders(prev =>
      prev.map(order => (order.id === orderId ? { ...order, status } : order))
    );
  };

  const updateOrderMemo = (orderId: string, itemId: string, memo: string) => {
    setOrders(prev =>
      prev.map(order => {
        if (order.id !== orderId) return order;

        const updatedItems = order.items.map(item =>
          item.id === itemId ? { ...item, memo } : item
        );

        const stillNeedsMemo = updatedItems.some(
          item => item.requiresMemo && !item.memo?.trim()
        );

        return {
          ...order,
          items: updatedItems,
          needsMemo: stillNeedsMemo,
        };
      })
    );
  };

  /** Cancels an order. If it was paid, the sheet gets a matching negative row. */
  const removeOrder = async (order: Order): Promise<boolean> => {
    try {
      if (!isUnpaid(order)) await logOrder(mode, order, { refund: true });
      setOrders(prev => prev.filter(o => o.id !== order.id));
      toast.success(isUnpaid(order) ? `訂單 ${order.id} 已取消` : `訂單 ${order.id} 已取消並記錄退款`);
      return true;
    } catch (error) {
      console.error('Failed to log refund:', error);
      toast.error(`退款未能寫入 Google Sheet，訂單 ${order.id} 尚未取消`);
      return false;
    }
  };

  // Guards against a second tap while the first request is still running.
  const pendingPayments = useRef(new Set<string>());

  const updateOrderPaymentMethod = async (
    orderId: string,
    method: PaidMethod
  ) => {
    const order = orders.find(o => o.id === orderId);
    if (!order || !isUnpaid(order) || pendingPayments.current.has(orderId)) return;
    pendingPayments.current.add(orderId);

    // Still to be made, unlike an order paid while closing the day.
    const paid: Order = { ...payOrder(order, method), status: '製作中' };
    setOrders(prev => prev.map(o => (o.id === orderId ? paid : o)));
    await reportOrderLog(paid);
    pendingPayments.current.delete(orderId);
  };

  const closeOrders = async (date: string, newlyPaid: Order[], closeMode: CloseMode) => {
    const paidById = new Map(newlyPaid.map(order => [order.id, order]));
    let current = orders.map(order => paidById.get(order.id) ?? order);

    if (newlyPaid.length > 0) {
      setOrders(current);
      await Promise.all(newlyPaid.map(reportOrderLog));
    }

    const logAndClear = async (day: string, closing: Order[], dayMode: CloseMode) => {
      const result = await saveClosing(mode, day, closing, dayMode);
      if (result.status !== 'conflict') {
        current = current.filter(order => !closing.includes(order));
        setOrders(current);
      }
      return result;
    };

    // The sheet only remembers its last closing, so settle an unconfirmed one before another day's.
    const unconfirmed = readUnconfirmedClosing(mode);
    if (unconfirmed && unconfirmed.date !== date) {
      const sent = current.filter(order => unconfirmed.orderKeys.includes(orderKey(order)));
      await logAndClear(unconfirmed.date, sent, 'check');
    }

    const closing = current.filter(order => orderDateKey(order) === date && !isUnpaid(order));
    const result = await logAndClear(date, closing, closeMode);

    if (result.status !== 'conflict') {
      // Orders are looked up by number, so only restart once none are left.
      if (current.length === 0) setNextOrderNumber(1);
      setCurrentView('home');
    }

    return result;
  };

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const unclosedDays = useMemo(() => findUnclosedDays(orders, today), [orders, today]);

  // Bring up an unclosed day when a new day starts, unless an order is being taken.
  const seenDay = useRef(today);
  useEffect(() => {
    if (seenDay.current === today || cart.length > 0) return;
    seenDay.current = today;
    setCurrentView('home');
  }, [today, cart.length]);

  // A device left in test mode overnight must not take the next day's real orders.
  const openedDay = useRef(today);
  useEffect(() => {
    if (mode === 'test' && openedDay.current !== today) onModeChange('live');
  }, [mode, today, onModeChange]);

  const pendingOrderCount = useMemo(
    () => orders.filter(order => order.status !== '完成').length,
    [orders]
  );

  if (hidden) return null;

  const tabs = [
    {
      view: 'home',
      label: '首頁',
      Icon: House,
      badge: unclosedDays.length > 0 && { text: '!', color: 'bg-rose-600' },
    },
    {
      view: 'menu',
      label: '菜單',
      Icon: LayoutGrid,
      badge: cartCount > 0 && { text: '!', color: 'bg-amber-500' },
    },
    {
      view: 'orders',
      label: '訂單',
      Icon: ClipboardList,
      badge: pendingOrderCount > 0 && { text: pendingOrderCount, color: 'bg-amber-500' },
    },
    { view: 'expense', label: '支出', Icon: DollarSign, badge: false },
    { view: 'summary', label: '今日營業', Icon: BarChart3, badge: false },
  ] as const;

  return (
    <div
      className={`min-h-screen bg-[#f6f1e8] text-stone-900 ${
        mode === 'test' ? '[--test-banner-height:3.5rem]' : ''
      }`}
    >
      {mode === 'test' && (
        <>
          <TestModeFrame />
          <TestModeBanner onExit={() => onModeChange('live')} />
        </>
      )}

      {currentView !== 'checkout' && (
        <header className="sticky top-[var(--test-banner-height,0px)] z-50 border-b border-stone-200 bg-[#f6f1e8]/95 backdrop-blur">
          <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-4 py-3 md:gap-3 md:px-6">
            <nav className="relative isolate flex min-w-0 flex-1 items-center gap-1 md:flex-none md:gap-2 lg:gap-3">
              {tabs.map(({ view, label, Icon, badge }) => (
                <button
                  key={view}
                  data-tab={view}
                  aria-current={currentView === view ? 'page' : undefined}
                  onClick={() => setCurrentView(view)}
                  className={`flex-1 whitespace-nowrap rounded-2xl bg-white py-3 text-sm font-semibold transition md:flex-none md:px-3 lg:px-4 ${
                    currentView === view ? 'text-white' : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <span className="relative z-10 mx-auto flex w-fit items-center gap-2">
                    <Icon className="h-5 w-5 md:h-4 md:w-4" />
                    {/* On a narrow screen only the icon shows, but screen readers still read the name. */}
                    <span className="sr-only md:not-sr-only">{label}</span>

                    {badge && (
                      <span
                        className={`absolute -right-3.5 -top-2.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold text-white md:static md:ml-1 ${badge.color}`}
                      >
                        {badge.text}
                      </span>
                    )}
                  </span>
                </button>
              ))}
              <TabPill active={currentView} className="rounded-2xl shadow" />
            </nav>

            {/* 菜單 has its own 結帳 at the bottom of a narrow screen. */}
            <div className={`ml-auto ${currentView === 'menu' ? 'max-[680px]:hidden' : ''}`}>
              {cartCount > 0 &&
                currentView !== 'home' &&
                currentView !== 'orders' &&
                currentView !== 'summary' && (
                  <button
                    onClick={() => setCurrentView('checkout')}
                    disabled={isMerchOnly(cart)}
                    className="flex flex-col items-center whitespace-nowrap rounded-2xl bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white shadow transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300 md:block md:px-5 md:py-3 md:text-sm"
                  >
                    <span>
                      <span className="hidden md:inline">前往</span>結帳
                    </span>
                    <span className="hidden md:inline"> · </span>
                    <span>${cartTotal}</span>
                  </button>
                )}
            </div>
          </div>
        </header>
      )}

      <main key={currentView} className={`mx-auto max-w-[1600px] ${enterClass}`}>
        {currentView === 'home' && (
          <Home
            mode={mode}
            today={today}
            orders={orders}
            unclosedDays={unclosedDays}
            onCloseDay={setClosingDate}
            onStart={() => setCurrentView('menu')}
            onOpenGuide={() => setCurrentView('guide')}
            onOpenOwner={() => setCurrentView('owner')}
          />
        )}

        {currentView === 'guide' && (
          <Guide mode={mode} draft={messageDraft} onDraftChange={setMessageDraft} />
        )}

        {currentView === 'owner' && (
          <OwnerPage
            mode={mode}
            items={{ inventory, onReload: loadInventory, onSaved: updateInventory }}
            onEnterTest={() => {
              setCurrentView('home');
              onModeChange('test');
            }}
          />
        )}

        {currentView === 'menu' && (
          <Menu
            menuItems={menuItems}
            addToCart={addToCart}
            addOtherToCart={addOtherToCart}
            cart={cart}
            updateQuantity={updateCartQuantity}
            onCheckout={() => setCurrentView('checkout')}
            cartTotal={cartTotal}
            cartCount={cartCount}
          />
        )}

        {currentView === 'checkout' && (
          <Checkout
            cart={cart}
            updateQuantity={updateCartQuantity}
            onConfirm={createOrder}
            onCancel={() => setCurrentView('menu')}
          />
        )}

        {currentView === 'orders' && (
          <ActiveOrders
            orders={orders}
            updateOrderStatus={updateOrderStatus}
            updateOrderPaymentMethod={updateOrderPaymentMethod}
            updateOrderMemo={updateOrderMemo}
            removeOrder={removeOrder}
          />
        )}

        {currentView === 'expense' && (
          <ExpenseEntry
            todayExpenses={expenses.filter(expense => expense.date === today)}
            onLoad={loadExpenses}
            onSubmit={saveExpense}
            onCancel={() => setCurrentView('menu')}
          />
        )}

        {currentView === 'summary' && (
          <DailySummary
            orders={orders}
            onSettleToday={() => setClosingDate(today)}
          />
        )}

      </main>

      {closingDate && (
        <CloseDay
          date={closingDate}
          orders={orders.filter(order => orderDateKey(order) === closingDate)}
          onClose={(paid, closeMode) => closeOrders(closingDate, paid, closeMode)}
          onDismiss={() => setClosingDate(null)}
        />
      )}
    </div>
  );
}