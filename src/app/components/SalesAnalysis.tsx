import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { BarChart, money } from './BarChart';
import { categoryNames, type InventoryItem, type Mode } from './Inventory';
import { LineChart } from './LineChart';
import { ArrowButton, buttonClass, cardClass, monthBefore, monthTitle, monthsOf, pad } from './MonthCard';
import { MonthTrend } from './MonthTrend';
import { SegmentedTabs } from './SegmentedTabs';
import { fetchOrders, type LoggedOrder, type SalesHistory } from '../sheets';

type Props = {
  mode: Mode;
  /** By day, from the daily closings, because orders are sometimes missing or combined. */
  revenue: SalesHistory['days'];
  /** Gives the items their names. */
  inventory: InventoryItem[];
  onBack: () => void;
};

/** One month's revenue and best sellers, then the busiest weekdays and hours of its year. */
export function SalesAnalysis({ mode, revenue, inventory, onBack }: Props) {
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
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 md:px-6">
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
      {orders && <Analysis orders={orders} revenue={revenue} inventory={inventory} />}
    </div>
  );
}

const count = (value: number) => value.toLocaleString();
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** A refund is logged as the same order again, so it takes one away. */
const orderCount = (orders: LoggedOrder[]) => sum(orders.map(order => order.sign));
const itemCount = (orders: LoggedOrder[]) => sum([...soldByItem(orders).values()]);

function soldByItem(orders: LoggedOrder[]) {
  const sold = new Map<string, number>();
  orders.forEach(({ sign, items }) =>
    items.forEach(({ id, quantity }) => sold.set(id, (sold.get(id) ?? 0) + sign * quantity))
  );
  return sold;
}

const BEST_SELLERS = 5;

/** Orders logged from this hour on were typed in after closing, so their time is not when they were sold. */
const CLOSING_HOUR = 18;
const isTimed = ({ hour }: LoggedOrder) => hour !== null && hour < CLOSING_HOUR;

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

type AnalysisProps = Pick<Props, 'revenue' | 'inventory'> & { orders: LoggedOrder[] };

function Analysis({ orders, revenue, inventory }: AnalysisProps) {
  const months = monthsOf([...revenue.keys(), ...orders.map(order => order.date)]);
  const [month, setMonth] = useState(months[months.length - 1]);
  const [tab, setTab] = useState(tabs[0]);
  const [openedItem, setOpenedItem] = useState<string | null>(null);

  if (!month) return <p className="text-stone-500">尚無銷售紀錄</p>;

  const monthIndex = months.indexOf(month);
  const year = month.slice(0, 4);
  /** In a month as yyyy-MM, or a year as yyyy. */
  const ordersIn = (period: string) => orders.filter(order => order.date.startsWith(period));

  const revenueIn = (period: string) =>
    [...revenue].filter(([date]) => date.startsWith(period)).map(([date, amount]) => ({ date, amount }));
  const monthRevenue = revenueIn(month);
  const lastMonthRevenue = revenueIn(monthBefore(month));
  // One month has too few days to compare weekdays or hours.
  const yearRevenue = revenueIn(year);
  const yearOrders = ordersIn(year).filter(isTimed);

  const names = new Map(inventory.map(item => [item.item_id, item.item_name]));
  const bestSellers = [...soldByItem(ordersIn(month))]
    .filter(([id, sold]) => id.startsWith(tab.prefix) && sold > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, BEST_SELLERS);
  const highest = bestSellers[0]?.[1] ?? 1;

  const loggedHours = yearOrders.map(order => order.hour!);
  const firstHour = Math.min(...loggedHours);
  const hours = Array.from(
    { length: Math.max(...loggedHours) - firstHour + 1 },
    (_, index) => firstHour + index
  );
  const byHour = hours.map(hour => yearOrders.filter(order => order.hour === hour));
  const ordersByHour = byHour.map(orderCount);

  return (
    <>
      <div className={`flex items-center justify-between ${cardClass}`}>
        <ArrowButton label="上個月" disabled={monthIndex === 0} onClick={() => setMonth(months[monthIndex - 1])}>
          <ChevronLeft className="h-5 w-5" />
        </ArrowButton>
        <h3 className="text-2xl font-semibold tracking-tight text-stone-900">{monthTitle(month)}</h3>
        <ArrowButton
          label="下個月"
          disabled={monthIndex === months.length - 1}
          onClick={() => setMonth(months[monthIndex + 1])}
        >
          <ChevronRight className="h-5 w-5" />
        </ArrowButton>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className={`min-w-0 ${cardClass}`}>
          <MonthTrend
            title="累計收入"
            month={month}
            entries={monthRevenue}
            previous={lastMonthRevenue.length > 0 ? lastMonthRevenue : null}
          />
        </section>

        <section className={`min-w-0 ${cardClass}`}>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-stone-900">熱銷</h3>
            <SegmentedTabs
              options={tabs.map(({ name }) => name)}
              active={tab.name}
              onChange={name => setTab(tabs.find(option => option.name === name)!)}
            />
          </div>
          {bestSellers.length === 0 && <p className="mt-6 text-center text-stone-500">無紀錄</p>}
          <ol className="mt-3">
            {bestSellers.map(([id, sold]) => (
              <li key={id}>
                <button
                  type="button"
                  aria-expanded={openedItem === id}
                  onClick={() => setOpenedItem(openedItem === id ? null : id)}
                  className="flex w-full items-center gap-2 rounded-xl px-1 py-2.5 text-left transition hover:bg-stone-50"
                >
                  <span className="w-24 shrink-0 break-words text-stone-900">{names.get(id) ?? id}</span>
                  <span className="h-4 min-w-0 flex-1">
                    <span
                      className="block h-full min-w-0.5 rounded-r bg-caramel"
                      style={{ width: `${(sold / highest) * 100}%` }}
                    />
                  </span>
                  <span className="w-12 shrink-0 whitespace-nowrap text-right font-semibold tabular-nums text-stone-900">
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
                  <BarChart
                    bars={Array.from({ length: 12 }, (_, index) => {
                      const key = `${year}-${pad(index + 1)}`;
                      return {
                        key,
                        title: `${index + 1}月`,
                        axisLabel: String(index + 1),
                        value: months.includes(key) ? soldByItem(ordersIn(key)).get(id) ?? 0 : null,
                      };
                    })}
                    format={value => `${count(value)}${tab.unit}`}
                    axisFormat={count}
                    selected={month}
                  />
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <h3 className="pt-4 text-2xl font-semibold tracking-tight text-stone-900">{year}年</h3>

      <div className="grid gap-5 md:grid-cols-2">
        <section className={`min-w-0 ${cardClass}`}>
          <h3 className="text-lg font-semibold text-stone-900">平均每日收入</h3>
          <BarChart
            bars={weekdays.map((weekday, index) => {
              const amounts = yearRevenue
                .filter(({ date }) => weekdayOf(date) === index)
                .map(({ amount }) => amount);
              return {
                key: weekday,
                title: `星期${weekday}`,
                axisLabel: weekday,
                value: amounts.length > 0 ? Math.round(sum(amounts) / amounts.length) : null,
              };
            })}
          />
        </section>

        <section className={`min-w-0 ${cardClass}`}>
          {yearOrders.length > 0 ? (
            <LineChart
              key={year}
              title="繁忙時段"
              lines={[
                { name: '訂單', color: '#1c1917', values: ordersByHour },
                { name: '品項', color: 'var(--color-caramel)', values: byHour.map(itemCount) },
              ]}
              labels={hours.map(String)}
              initial={ordersByHour.indexOf(Math.max(...ordersByHour))}
              nameOf={index => `${hours[index]}點`}
              format={count}
            />
          ) : (
            <>
              <h3 className="text-lg font-semibold text-stone-900">繁忙時段</h3>
              <p className="mt-6 text-center text-stone-500">無紀錄</p>
            </>
          )}
        </section>
      </div>
    </>
  );
}
