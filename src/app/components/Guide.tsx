import type { ComponentProps } from 'react';
import {
  BarChart3,
  ChevronsRight,
  ClipboardList,
  Coffee,
  CreditCard,
  DollarSign,
  HelpCircle,
  House,
  LayoutGrid,
  Plus,
  ShoppingBag,
  Split,
  Trash2,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { MessageForm } from './MessageForm';

type Section = {
  title: string;
  icon: LucideIcon;
  steps: string[];
};

// [ ] marks a button from the list below. » joins the taps in order.
const sections: Section[] = [
  {
    title: '點餐、結帳',
    icon: Coffee,
    steps: [
      '[菜單] » 點客人要的品項 » [結帳]',
      '選付款方式 » [確認訂單]',
      '客人還沒付錢：[待付款] » [確認訂單]',
      '[內用] [外帶] 可以選，也可以不選。',
    ],
  },
  {
    title: '看訂單',
    icon: ClipboardList,
    steps: [
      '進行中的訂單都在 [訂單]',
      '做好了：[完成訂單]',
      '待付款的客人來付錢：選付款方式 » [收款完成] » 做好後 » [完成訂單]',
      '點錯了：[刪除] 刪除鍵 » [確認取消訂單]',
      '做好的訂單在右下角。要放回進行中：[已完成] » [製作中]',
    ],
  },
  {
    title: '記支出',
    icon: DollarSign,
    steps: [
      '[支出] » 輸入項目和金額 » [儲存支出]',
      '收據放進錢箱。',
    ],
  },
  {
    title: '每天都要結算',
    icon: BarChart3,
    steps: [
      '每天營業結束後：[今日營業] » [今日結算] » 看過金額 » [確認結算]',
      '有訂單還沒付款：先選客人用哪種方式付了。真的還沒付，就選 [保留未付款]',
      '結算後又有新訂單：再結算一次 » [合併]',
      '前一天忘了結算：[首頁] » [結算這一天]。系統會記在原本的日期，不用去 Google Sheet 改。',
    ],
  },
  {
    title: '商品不單獨點',
    icon: ShoppingBag,
    steps: [
      '客人只買商品時，不用在這裡點餐，直接把錢拿到衝浪店櫃台。',
      '商品和飲品或食品一起買時，可以一起結帳。商品的錢一樣要拿到衝浪店櫃台，不算咖啡廳的營業額。',
    ],
  },
  {
    title: '收現金、找零',
    icon: Wallet,
    steps: [
      '[現金] » [金額] » 輸入客人給你的錢 » [確認]',
      '畫面會顯示要「找零」多少。找完錢 » [確認訂單]',
      '客人給的錢剛剛好：直接按 [確認訂單]',
    ],
  },
  {
    title: '分開付款',
    icon: Split,
    steps: [
      '客人想用兩種方式付款：[新增付款方式] » 選第二種',
      '[金額] » 輸入其中一種的金額 » [確認]。另一種會自動算好。',
      '分開付款不會顯示找零，所以現金請輸入要收的金額，不是客人給的鈔票面額。',
    ],
  },
  {
    title: '還有問題？',
    icon: HelpCircle,
    steps: ['直接問傑哥，或在下面留言。'],
  },
];

type ButtonLook = { look: string; icon?: LucideIcon; iconOnly?: boolean };

const dark = 'border-stone-900 bg-stone-900 text-white';
const light = 'border-stone-200 bg-white text-stone-700';

// Copies the colors and icon each button has on its own page. Change both together.
const buttons: Record<string, ButtonLook> = {
  首頁: { look: light, icon: House },
  菜單: { look: light, icon: LayoutGrid },
  訂單: { look: light, icon: ClipboardList },
  支出: { look: light, icon: DollarSign },
  今日營業: { look: light, icon: BarChart3 },

  結帳: { look: dark, icon: CreditCard },
  確認訂單: { look: dark, icon: CreditCard },
  內用: { look: light },
  外帶: { look: light },
  現金: { look: dark, icon: Wallet },
  待付款: { look: light, icon: Plus },
  新增付款方式: { look: 'border-dashed border-stone-300 bg-stone-50 text-stone-700', icon: Plus },
  金額: { look: 'border-stone-200 bg-white text-stone-500' },
  確認: { look: dark },

  完成訂單: { look: dark },
  收款完成: { look: dark },
  已完成: { look: dark },
  製作中: { look: 'border-emerald-100 bg-emerald-100 text-emerald-700' },
  刪除: { look: 'border-stone-200 bg-white text-stone-600', icon: Trash2, iconOnly: true },
  確認取消訂單: { look: 'border-rose-600 bg-rose-600 text-white' },

  儲存支出: { look: dark },
  今日結算: { look: dark },
  確認結算: { look: dark },
  保留未付款: { look: 'border-stone-200 bg-white text-stone-800' },
  合併: { look: dark },
  結算這一天: { look: dark },
};

/** A picture of a button. Tapping it does nothing. */
function ButtonPicture({ name }: { name: string }) {
  const { look, icon: Icon, iconOnly } = buttons[name];
  return (
    <span
      className={`mx-0.5 cursor-default select-none whitespace-nowrap rounded-xl border px-3 py-1.5 text-sm font-semibold shadow-sm ${look}`}
    >
      {Icon && <Icon aria-hidden className={`inline h-4 w-4 align-[-3px] ${iconOnly ? '' : 'mr-1.5'}`} />}
      {!iconOnly && name}
    </span>
  );
}

function Step({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\]|»)/).map((part, index) => {
    if (part === '»') {
      return <ChevronsRight key={index} aria-label="然後" className="inline h-4 w-4 text-amber-700" />;
    }
    return part.startsWith('[') ? <ButtonPicture key={index} name={part.slice(1, -1)} /> : part;
  });
}

export function Guide(props: ComponentProps<typeof MessageForm>) {
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">小幫手上手指南</h2>
        <p className="mt-2 text-stone-700">歡迎加入！忘記怎麼操作時，隨時回來看。</p>
      </div>

      {sections.map(({ title, icon: Icon, steps }) => (
        <section key={title} className="rounded-[28px] border border-stone-200 bg-white p-6 shadow-sm">
          <h3 className="flex items-center gap-3 text-lg font-semibold text-stone-900">
            <Icon className="h-5 w-5 shrink-0 text-amber-700" />
            {title}
          </h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-10 text-stone-700 marker:text-stone-400">
            {steps.map(step => (
              <li key={step}>
                <Step text={step} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      <MessageForm {...props} />
    </div>
  );
}
