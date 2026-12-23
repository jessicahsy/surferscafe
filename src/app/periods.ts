import { formatLocalDateKey } from './orderMath';
import { addLogs, groupLogs, type DailyLog } from './sheets';

export type Granularity = 'day' | 'week' | 'month' | 'year';

/** One bar and one row: a day, week, month or year. */
export type Period = {
  key: string;
  title: string;
  /** Empty where a label would crowd its neighbours. */
  axisLabel: string;
  /** Null when nothing was logged. */
  total: DailyLog | null;
  dayCount: number;
};

/** The periods shown together, such as every day of one month. */
export type Range = {
  key: string;
  title: string;
  total: DailyLog;
  /** Oldest first, including those with no log. */
  periods: Period[];
};

function parseDate(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function addDays(key: string, days: number) {
  const date = parseDate(key);
  date.setDate(date.getDate() + days);
  return formatLocalDateKey(date);
}

const pad = (value: number) => String(value).padStart(2, '0');
const range = (count: number) => Array.from({ length: count }, (_, index) => index);
const yearOf = (key: string) => key.slice(0, 4);
const monthOf = (key: string) => Number(key.slice(5, 7));
const shortDate = (key: string) => `${monthOf(key)}/${Number(key.slice(8))}`;
const weekTitle = (monday: string) => `${shortDate(monday)} – ${shortDate(addDays(monday, 6))}`;

type Rules = {
  periodOf: (date: string) => string;
  rangeOf: (period: string) => string;
  /** Every period in a range, oldest first. Null uses only the periods with logs. */
  periodsIn: ((range: string) => string[]) | null;
  title: (period: string) => string;
  axisLabel: (period: string, index: number) => string;
  rangeTitle: (range: string, periods: string[]) => string;
};

const rules: Record<Granularity, Rules> = {
  day: {
    periodOf: date => date,
    rangeOf: day => day.slice(0, 7),
    periodsIn: month =>
      range(new Date(Number(yearOf(month)), monthOf(month), 0).getDate()).map(
        index => `${month}-${pad(index + 1)}`
      ),
    title: day => `${shortDate(day)}（${'日一二三四五六'[parseDate(day).getDay()]}）`,
    axisLabel: (day, index) => (index % 7 === 0 ? shortDate(day) : ''),
    rangeTitle: month => `${yearOf(month)}年${monthOf(month)}月`,
  },
  // Weeks start on Monday, to keep a weekend together, and are named by that Monday.
  week: {
    periodOf: date => addDays(date, -((parseDate(date).getDay() + 6) % 7)),
    rangeOf: monday => `${yearOf(monday)}-${pad(Math.floor((monthOf(monday) - 1) / 3) * 3 + 1)}`,
    periodsIn: quarter => {
      const firstDay = `${quarter}-01`;
      const firstMonday = addDays(firstDay, (8 - parseDate(firstDay).getDay()) % 7);
      return range(14)
        .map(index => addDays(firstMonday, index * 7))
        .filter(monday => rules.week.rangeOf(monday) === quarter);
    },
    title: weekTitle,
    axisLabel: (monday, index) => (index % 3 === 0 ? shortDate(monday) : ''),
    // The first and last week can reach into another quarter, so name the exact dates.
    rangeTitle: (quarter, mondays) =>
      `${yearOf(quarter)}年 ${shortDate(mondays[0])} – ${shortDate(addDays(mondays[mondays.length - 1], 6))}`,
  },
  month: {
    periodOf: date => date.slice(0, 7),
    rangeOf: yearOf,
    periodsIn: year => range(12).map(index => `${year}-${pad(index + 1)}`),
    title: month => `${yearOf(month)}年${monthOf(month)}月`,
    axisLabel: (month, index) => (index % 2 === 0 ? `${monthOf(month)}月` : ''),
    rangeTitle: year => `${year}年`,
  },
  year: {
    periodOf: yearOf,
    rangeOf: () => 'all',
    periodsIn: null,
    title: year => `${year}年`,
    axisLabel: year => year,
    rangeTitle: () => '全部',
  },
};

/** Newest range first. Ranges without any log are left out. */
export function toRanges(logs: DailyLog[], granularity: Granularity): Range[] {
  const { periodOf, rangeOf, periodsIn, title, axisLabel, rangeTitle } = rules[granularity];

  return groupLogs(logs, log => rangeOf(periodOf(log.date))).map(([key, rangeLogs]) => {
    const byPeriod = new Map(groupLogs(rangeLogs, log => periodOf(log.date)));
    const keys = periodsIn ? periodsIn(key) : [...byPeriod.keys()].reverse();

    return {
      key,
      title: rangeTitle(key, keys),
      total: addLogs(key, rangeLogs),
      periods: keys.map((period, index) => {
        const days = byPeriod.get(period);
        return {
          key: period,
          title: title(period),
          axisLabel: axisLabel(period, index),
          total: days ? addLogs(period, days) : null,
          dayCount: days?.length ?? 0,
        };
      }),
    };
  });
}
