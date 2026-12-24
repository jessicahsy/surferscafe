import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import * as Tabs from '@radix-ui/react-tabs';
import { isMerchOnly } from '../orderMath';
import { Coffee, Sandwich, ShoppingBag, Minus, Plus, ImageIcon, CreditCard, ChevronDown } from 'lucide-react';
import type { CartItem, MenuItem, MenuCategory } from '../App';
import { OtherItemDialog } from './OtherItemDialog';
import { TabPill, enterClass } from '../transitions';

type Props = {
  menuItems: MenuItem[];
  addToCart: (item: MenuItem) => void;
  addOtherToCart: (item: MenuItem, price: number, memo: string) => void;
  cart: CartItem[];
  updateQuantity: (itemId: string, quantity: number) => void;
  onCheckout: () => void;
  cartTotal: number;
  cartCount: number;
};

export function Menu({
  menuItems,
  addToCart,
  addOtherToCart,
  cart,
  updateQuantity,
  onCheckout,
  cartTotal,
  cartCount,
}: Props) {
  const [activeTab, setActiveTab] = useState<MenuCategory>('飲品');

  const [otherItem, setOtherItem] = useState<MenuItem | null>(null);

  /** The line showing its − and + in the narrow panel. */
  const [openLine, setOpenLine] = useState<string | null>(null);

  const isOther = (item: MenuItem) => item.id.endsWith('-other');
  const selectItem = (item: MenuItem) => (isOther(item) ? setOtherItem(item) : addToCart(item));

  const filteredItems = useMemo(
    () => menuItems.filter(item => item.category === activeTab),
    [activeTab, menuItems]
  );

  const getItemQuantity = (itemId: string) => 
    cart.filter(i => (i.menuItemId ?? i.id) === itemId).reduce((sum, i) => sum + i.quantity, 0);

  /** Takes back the last tap on an item. Each 其他 has its own line, so the newest one goes. */
  const removeOne = (item: MenuItem) => {
    const line = cart.filter(i => (i.menuItemId ?? i.id) === item.id).pop();
    if (line) updateQuantity(line.id, line.quantity - 1);
  };

  const renderCard = (item: MenuItem) => {
    const quantity = getItemQuantity(item.id);

    return (
      <div
        key={item.id}
        role="button"
        tabIndex={0}
        onClick={() => selectItem(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            selectItem(item);
          }
        }}
        className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-3xl max-[680px]:min-h-14 max-[680px]:flex-row max-[680px]:items-center max-[680px]:rounded-2xl border bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
          quantity > 0
            ? 'border-[#d79a4a] bg-[#fff4e6] ring-2 ring-[#d79a4a]/20 shadow-md'
            : 'border-stone-200'
        }`}
      >
        {/* A narrow screen lists names and prices, to fit more items. */}
        <div className="relative aspect-square w-full overflow-hidden bg-stone-100 max-[680px]:hidden">
          {item.imageUrl ? (
            <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-stone-400">
              <ImageIcon className="h-10 w-10" />
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-3 lg:p-4">
          <div className="flex flex-wrap items-center justify-between min-[680px]:mb-2 min-[680px]:items-start gap-x-2 gap-y-1 lg:flex-nowrap">
            <div>
              <h3 className="text-[15px] font-semibold leading-tight text-stone-900">{item.name}</h3>
            </div>
            <span className="shrink-0 text-base font-semibold text-stone-900">
              {isOther(item) ? '自訂' : `$${item.price}`}
            </span>
          </div>

          <div className="mt-auto">{null}</div>
        </div>

        {quantity > 0 && (
          <div className="flex shrink-0 items-center gap-1 pr-2 min-[680px]:hidden">
            <span className="min-w-8 text-center font-semibold text-stone-900">×{quantity}</span>
            <button
              type="button"
              aria-label={`減少 ${item.name}`}
              onClick={e => {
                e.stopPropagation();
                removeOne(item);
              }}
              onKeyDown={e => e.stopPropagation()}
              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-100"
            >
              <Minus className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const categoryIcon = (category: MenuCategory) => {
    switch (category) {
      case '飲品':
        return <Coffee className="h-4 w-4 max-[560px]:h-5 max-[560px]:w-5" />;
      case '食品':
        return <Sandwich className="h-4 w-4 max-[560px]:h-5 max-[560px]:w-5" />;
      case '商品':
        return <ShoppingBag className="h-4 w-4 max-[560px]:h-5 max-[560px]:w-5" />;
    }
  };

  const categoryLabel = (category: MenuCategory) => {
    switch (category) {
      case '飲品':
        return '飲品';
      case '食品':
        return '食品';
      case '商品':
        return '商品';
    }
  };

  const categories: MenuCategory[] = ['飲品', '食品', '商品'];

  return (
    <div className="px-4 py-5 max-[680px]:pb-32 md:px-6 lg:px-8">
      <Tabs.Root value={activeTab} onValueChange={(v) => setActiveTab(v as MenuCategory)}>
        <Tabs.List className="relative isolate mb-4 flex rounded-2xl bg-white p-1 shadow-sm ring-1 ring-stone-200">
          {categories.map(tab => (
            <Tabs.Trigger
              key={tab}
              value={tab}
              data-tab={tab}
              className={`flex-1 rounded-2xl px-4 py-3 text-sm font-semibold transition ${
                activeTab === tab ? 'text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              <span className="relative z-10 flex items-center justify-center gap-2">
                {categoryIcon(tab)}
                <span className="max-[560px]:sr-only">{categoryLabel(tab)}</span>
              </span>
            </Tabs.Trigger>
          ))}
          <TabPill active={activeTab} className="rounded-2xl shadow" />
        </Tabs.List>

        <div className="grid gap-3 min-[680px]:grid-cols-[minmax(0,1fr)_clamp(11rem,30%,18rem)] min-[680px]:items-start lg:items-stretch lg:gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="rounded-[28px] border border-stone-200 bg-[#fffaf3] p-3 shadow-sm lg:p-5">
            <Tabs.Content key={activeTab} value={activeTab} className={`space-y-4 outline-none ${enterClass}`}>
              <div className="grid gap-2 min-[680px]:grid-cols-3 min-[680px]:gap-3">
                {filteredItems.map(renderCard)}
              </div>
            </Tabs.Content>
          </section>

          <aside className="sticky top-[calc(5.5rem+var(--test-banner-height,0px))] flex max-h-[calc(100dvh-10.5rem-var(--test-banner-height,0px))] flex-col overflow-auto rounded-[28px] border border-stone-200 bg-white p-3 shadow-sm max-[680px]:hidden lg:top-[calc(6rem+var(--test-banner-height,0px))] lg:h-[calc(100dvh-10.5rem-var(--test-banner-height,0px))] lg:p-5">
            {/* A phone on its side is too short for the title. */}
            <div className="mb-2 flex shrink-0 items-center justify-between lg:mb-4 [@media(max-height:480px)]:hidden">
              <h2 className="text-lg font-semibold">目前訂單</h2>
            </div>

            {/* The lines scroll on their own, so the total and 結帳 stay in view. */}
            <div className="min-h-10 space-y-2 overflow-y-auto lg:space-y-3">
              {cart.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-stone-200 bg-stone-50 px-3 py-6 text-center lg:px-4 lg:py-10 text-sm text-stone-500">
                  目前沒有加入任何項目
                </div>
              ) : (
                cart.map(item => (
                  <div key={item.id}>
                    {/* Below a full-width iPad the panel is too narrow for − and + on every line. */}
                    <div className="rounded-2xl border border-stone-200 bg-[#fcfaf6] text-[clamp(0.8125rem,1.9vw,1rem)] lg:hidden">
                      <button
                        type="button"
                        aria-expanded={openLine === item.id}
                        onClick={() => setOpenLine(open => (open === item.id ? null : item.id))}
                        className="w-full rounded-2xl p-3 text-left text-[length:inherit] transition hover:bg-stone-100"
                      >
                        <span className="flex items-start justify-between gap-1 font-semibold leading-snug text-stone-900">
                          <span className="min-w-0 break-words">{item.name}</span>
                          <ChevronDown
                            className={`mt-0.5 h-4 w-4 shrink-0 text-stone-400 transition-transform ${
                              openLine === item.id ? 'rotate-180' : ''
                            }`}
                          />
                        </span>
                        {item.memo && <span className="block break-words text-stone-700">{item.memo}</span>}
                        <span className="mt-1 flex justify-between gap-2">
                          <span className="text-stone-600">×{item.quantity}</span>
                          <span className="font-semibold text-stone-900">${item.price * item.quantity}</span>
                        </span>
                      </button>

                      {openLine === item.id && (
                        <div className="flex gap-2 px-3 pb-3">
                          <button
                            type="button"
                            aria-label="減少"
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            className="flex h-11 flex-1 items-center justify-center rounded-2xl border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-100"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="增加"
                            hidden={Boolean(item.menuItemId)}
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            className="flex h-11 flex-1 items-center justify-center rounded-2xl border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-100"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="rounded-3xl border border-stone-200 bg-[#fcfaf6] p-4 max-lg:hidden">
                      <div className="flex flex-wrap items-start justify-between gap-3 lg:flex-nowrap">
                        <div>
                          <h3 className="font-semibold text-stone-900">{item.name}</h3>
                          {item.memo && <p className="text-sm text-stone-700">{item.memo}</p>}
                          <p className="text-sm text-stone-500">${item.price}</p>
                        </div>

                        <div className="ml-auto flex items-center gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.id, item.quantity - 1)}
                              className="flex h-9 w-9 items-center justify-center rounded-2xl border border-stone-200 bg-stone-50 text-stone-700 transition hover:bg-stone-100"
                            >
                              <Minus className="h-4 w-4" />
                            </button>

                            <div className="h-9 min-w-[44px] items-center justify-center rounded-2xl border border-stone-200 bg-white px-3 text-center text-lg font-semibold text-stone-900 flex">
                              {item.quantity}
                            </div>

                            <button
                              type="button"
                              hidden={Boolean(item.menuItemId)}
                              onClick={() => updateQuantity(item.id, item.quantity + 1)}
                              className="flex h-9 w-9 items-center justify-center rounded-2xl border border-stone-200 bg-stone-50 text-stone-700 transition hover:bg-stone-100"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="text-right">
                            <p className="text-lg font-semibold text-stone-900">${item.price * item.quantity}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="mt-2 shrink-0 rounded-3xl border border-stone-200 bg-stone-50 p-3 lg:mt-4 lg:p-4">
              <div className="flex items-center justify-between text-sm text-stone-600">
                <span>訂單金額</span>
                <span>{cartCount} 項</span>
              </div>
              <div className="mt-2 flex flex-wrap items-end justify-between">
                <span className="text-sm text-stone-500">合計</span>
                <span className="ml-auto text-2xl font-semibold text-stone-900 lg:text-3xl">${cartTotal}</span>
              </div>
            </div>

            {isMerchOnly(cart) && (
              <p role="alert" className="mt-2 shrink-0 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                不能只點商品，請至少加入一項飲品或食品
              </p>
            )}

            <button
              type="button"
              onClick={onCheckout}
              disabled={cart.length === 0 || isMerchOnly(cart)}
              className="mt-2 flex w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-stone-900 px-4 py-3 lg:mt-4 lg:py-4 text-base font-semibold text-white shadow-lg transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              <CreditCard className="h-5 w-5" />
              結帳
            </button>
          </aside>
        </div>
      </Tabs.Root>

      {/* Takes the place of 目前訂單 on a narrow screen. Outside the page, which moves while it opens. */}
      {createPortal(
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white px-4 py-3 text-stone-900 min-[680px]:hidden">
          {isMerchOnly(cart) && (
            <p role="alert" className="mb-2 text-sm font-medium text-rose-700">
              不能只點商品，請至少加入一項飲品或食品
            </p>
          )}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm text-stone-500">合計 · {cartCount} 項</p>
              <p className="text-2xl font-semibold leading-tight">${cartTotal}</p>
            </div>
            <button
              type="button"
              onClick={onCheckout}
              disabled={cart.length === 0 || isMerchOnly(cart)}
              className="flex max-w-60 flex-1 items-center justify-center gap-2 rounded-2xl bg-stone-900 px-4 py-3.5 text-base font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              <CreditCard className="h-5 w-5" />
              結帳
            </button>
          </div>
        </div>,
        document.body
      )}

      {otherItem && (
        <OtherItemDialog
          onAdd={(price, memo) => {
            addOtherToCart(otherItem, price, memo);
            setOtherItem(null);
          }}
          onCancel={() => setOtherItem(null)}
        />
      )}
    </div>
  );
}