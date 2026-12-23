export type ExpenseCategory = {
  name: '飲料原料' | '食物原料' | '包材耗材' | '設備' | '其他';
  color: string;
};

// The first four stay apart for colour-blind readers when they touch in this order.
export const expenseCategories: ExpenseCategory[] = [
  { name: '飲料原料', color: '#257de0' },
  { name: '食物原料', color: '#f47230' },
  { name: '包材耗材', color: '#00b894' },
  { name: '設備', color: '#f2a600' },
  { name: '其他', color: '#a8a29e' },
];

/**
 * The first match wins, so the order matters: 冰箱 is not 冰, 貝果紙袋 is not 貝果, and
 * 貝果和藍莓醬 is not a drink. 袋 on its own is left out, because 咖啡豆2袋 is an amount.
 */
const rules: [RegExp, ExpenseCategory['name']][] = [
  [/洗碗|洗手|清潔|抹布|垃圾|白板筆|原子筆/, '其他'],
  [/冰箱|冷凍櫃|錢箱|濾芯|濾水器|咖啡機|磨豆機|製冰機|烤箱|封口機/, '設備'],
  [/杯(?!子蛋糕)|紙袋|塑膠袋|提袋|吸管|紙巾|餐巾|保鮮膜|攪拌棒|餐盒|叉子|湯匙/, '包材耗材'],
  [/貝果|麵包|吐司|沙拉|果醬|莓醬|花生|巧克力|榛果|大蒜|蒜|奶油|起司|乳酪|雞蛋/, '食物原料'],
  [/奶|咖啡|豆|茶|蜂蜜|檸檬|冰|可樂|薄荷|糖|氣瓶|氣泡/, '飲料原料'],
];

/** Read from the item's name, because the sheet has no category. */
export function categoryOf(item: string): ExpenseCategory {
  const name = rules.find(([pattern]) => pattern.test(item))?.[1] ?? '其他';
  return expenseCategories.find(category => category.name === name)!;
}
