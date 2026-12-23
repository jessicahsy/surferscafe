import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { BarChart } from './BarChart';
import { categoryNames, type InventoryItem, type Mode } from './Inventory';
import { ArrowButton, buttonClass, cardClass, pad } from './MonthCard';
import { SegmentedTabs } from './SegmentedTabs';
import { fetchOrders, type LoggedOrder } from '../sheets';

type Props = {
  mode: Mode;
  /** Gives the items their names. */
  inventory: InventoryItem[];
  onBack: () => void;
};

/** What sells and when, from the orders list. */
export function SalesAnalysis({ mode, inventory, onBack }: Props) {
  const [orders, setOrders] = useState<LoggedOrder[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = () => {
    setFailed(false);
    fetchOrders(mode)
      .then(setOrders)
      .catch(error => {
        console.error('Failed to load the orders:', error);
        setFailed(true);
      });
  };

  useEffect(load, [mode]);

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">銷售分析</h2>
        <button type="button" onClick={onBack} className={buttonClass}>
          <ArrowLeft className="h-4 w-4" />
          返回
        </button>
      </div>

      {failed && (
        <>
          <p role="alert" className="font-medium text-rose-700">
            無法讀取 Google Sheet 的訂單，請再試一次
          </p>
          <button type="button" onClick={load} className={buttonClass}>
            再試一次
          </button>
        </>
      )}
      {!failed && !orders && <p className="text-stone-500">讀取中…</p>}
      {orders?.length === 0 && <p className="text-stone-500">尚無訂單紀錄</p>}
      {orders && orders.length > 0 && <Analysis orders={orders} inventory={inventory} />}
    </div>
  );
}

const count = (value: number) => value.toLocaleString();
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** A refund is logged as the same order again, so it takes one away. */
const orderCount = (orders: LoggedOrder[]) => sum(orders.map(order => order.sign));

function soldByItem(orders: LoggedOrder[]) {
  const sold = new Map<string, number>();
  orders.forEach(({ sign, items }) =>
    items.forEach(({ id, quantity }) => sold.set(id, (sold.get(id) ?? 0) + sign * quantity))
  );
  return sold;
}

/** Orders logged from this hour on were typed in after closing, so their time is not when they were sold. */
const CLOSING_HOUR = 18;

const tabs = [
  { name: categoryNames.d, prefix: 'd-', unit: '杯' },
  { name: categoryNames.f, prefix: 'f-', unit: '份' },
];

// Weeks start on Monday, to keep a weekend together, as in the calendar.
const weekdays = ['一', '二', '三', '四', '五', '六', '日'];
const weekdayOf = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  return (new Date(year, month - 1, day).getDay() + 6) % 7;
};

type AnalysisProps = { orders: LoggedOrder[]; inventory: InventoryItem[] };

/** One year, or the month tapped in its chart. */
function Analysis({ orders, inventory }: AnalysisProps) {
  const years = [...new Set(orders.map(order => order.date.slice(0, 4)))].sort();
  const [year, setYear] = useState(years[years.length - 1]);
  const [month, setMonth] = useState<string | null>(null);
  const [tab, setTab] = useState(tabs[0]);
  const [openedItem, setOpenedItem] = useState<string | null>(null);

  const yearIndex = years.indexOf(year);
  const showYear = (next: string) => {
    setYear(next);
    setMonth(null);
  };

  const inYear = orders.filter(order => order.date.startsWith(year));
  const shown = month ? inYear.filter(order => order.date.startsWith(month)) : inYear;
  const openDays = [...new Set(shown.map(order => order.date))];
  const period = month ? `${Number(month.slice(5))}月` : `${year}年`;

  /** A bar for each month of the year, empty where there were no orders. */
  const monthBars = (valueOf: (orders: LoggedOrder[]) => number) =>
    Array.from({ length: 12 }, (_, index) => {
      const key = `${year}-${pad(index + 1)}`;
      const inMonth = inYear.filter(order => order.date.startsWith(key));
      return {
        key,
        title: `${index + 1}月`,
        axisLabel: String(index + 1),
        value: inMonth.length > 0 ? valueOf(inMonth) : null,
      };
    });

  const names = new Map(inventory.map(item => [item.item_id, item.item_name]));
  const ranking = [...soldByItem(shown)]
    .filter(([id, sold]) => id.startsWith(tab.prefix) && sold > 0)
    .sort((a, b) => b[1] - a[1]);
  const highest = ranking[0]?.[1] ?? 1;

  const timed = shown.filter(order => order.hour !== null && order.hour < CLOSING_HOUR);
  const leftOut = shown.length - timed.length;
  const hours = timed.map(order => order.hour!);
  const firstHour = Math.min(...hours);
  const lastHour = Math.max(...hours);

  return (
    <>
      <section className={cardClass}>
        <div className="flex items-center justify-between">
          <ArrowButton label="上一年" disabled={yearIndex === 0} onClick={() => showYear(years[yearIndex - 1])}>
            <ChevronLeft className="h-5 w-5" />
          </ArrowButton>
          <div className="text-center">
            <h3 className="text-sm font-medium text-stone-500">
              {month ? `${year}年${period}` : period}訂單
            </h3>
            <p className="mt-1 text-4xl font-semibold tracking-tight text-stone-900">
              {count(orderCount(shown))}
              <span className="ml-1 text-base font-medium text-stone-500">筆</span>
            </p>
            <p className="mt-1 text-sm text-stone-500">{openDays.length} 個有訂單的日子</p>
          </div>
          <ArrowButton
            label="下一年"
            disabled={yearIndex === years.length - 1}
            onClick={() => showYear(years[yearIndex + 1])}
          >
            <ChevronRight className="h-5 w-5" />
          </ArrowButton>
        </div>
        <BarChart
          bars={monthBars(orderCount)}
          format={value => `${count(value)}筆`}
          axisFormat={count}
          selected={month}
          onSelect={key => {
            if (inYear.some(order => order.date.startsWith(key))) setMonth(key === month ? null : key);
          }}
        />
        {month ? (
          <button type="button" onClick={() => setMonth(null)} className={`mt-4 w-full ${buttonClass}`}>
            看{year}年全部
          </button>
        ) : (
          <p className="mt-4 text-center text-sm text-stone-500">點一個月份，下面只看那個月</p>
        )}
      </section>

      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold text-stone-900">{period}銷售排行</h3>
          <SegmentedTabs
            options={tabs.map(({ name }) => name)}
            active={tab.name}
            onChange={name => setTab(tabs.find(option => option.name === name)!)}
          />
        </div>
        {ranking.length === 0 && <p className="mt-6 text-center text-stone-500">沒有銷售紀錄</p>}
        <ol className="mt-4">
          {ranking.map(([id, sold], index) => (
            <li key={id}>
              <button
                type="button"
                aria-expanded={openedItem === id}
                onClick={() => setOpenedItem(openedItem === id ? null : id)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-stone-50"
              >
                <span className="w-5 shrink-0 text-right text-sm tabular-nums text-stone-500">{index + 1}</span>
                <span className="w-24 shrink-0 break-words text-stone-900 sm:w-36">{names.get(id) ?? id}</span>
                <span className="h-4 min-w-0 flex-1">
                  <span
                    className="block h-full min-w-0.5 rounded-r bg-sky-700"
                    style={{ width: `${(sold / highest) * 100}%` }}
                  />
                </span>
                <span className="w-14 shrink-0 whitespace-nowrap text-right font-semibold tabular-nums text-stone-900">
                  {count(sold)}
                  <span className="ml-0.5 text-sm font-medium text-stone-500">{tab.unit}</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-stone-400 transition-transform ${
                    openedItem === id ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openedItem === id && (
                <div className="mb-3 rounded-2xl border border-stone-200 p-3">
                  <h4 className="text-sm font-medium text-stone-500">{year}年每月銷量</h4>
                  <BarChart
                    bars={monthBars(inMonth => soldByItem(inMonth).get(id) ?? 0)}
                    format={value => `${count(value)}${tab.unit}`}
                    axisFormat={count}
                    selected={month}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className={cardClass}>
        <h3 className="text-lg font-semibold text-stone-900">{period}星期幾最忙</h3>
        <p className="mt-1 text-sm text-stone-500">平均一天的訂單數，沒有訂單的日子不算</p>
        <BarChart
          bars={weekdays.map((weekday, index) => {
            const days = openDays.filter(date => weekdayOf(date) === index).length;
            const total = orderCount(shown.filter(order => weekdayOf(order.date) === index));
            return {
              key: weekday,
              title: `星期${weekday}`,
              axisLabel: weekday,
              value: days > 0 ? Math.round((total / days) * 10) / 10 : null,
            };
          })}
          format={value => `平均${count(value)}筆`}
          axisFormat={count}
        />
      </section>

      <section className={cardClass}>
        <h3 className="text-lg font-semibold text-stone-900">{period}幾點最忙</h3>
        <p className="mt-1 text-sm text-stone-500">
          依記錄訂單的時間{leftOut > 0 && `，${count(leftOut)} 筆沒有時間或打烊後才記錄的訂單不算`}
        </p>
        {timed.length === 0 ? (
          <p className="mt-6 text-center text-stone-500">沒有時間紀錄</p>
        ) : (
          <BarChart
            bars={Array.from({ length: lastHour - firstHour + 1 }, (_, index) => {
              const hour = firstHour + index;
              return {
                key: String(hour),
                title: `${hour}:00–${hour + 1}:00`,
                axisLabel: String(hour),
                value: orderCount(timed.filter(order => order.hour === hour)),
              };
            })}
            format={value => `${count(value)}筆`}
            axisFormat={count}
          />
        )}
      </section>
    </>
  );
}
