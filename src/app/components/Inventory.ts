export type Mode = 'live' | 'test';

const SHEETS_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbxM9M0se5ModS5bvdf0C2H8JbWr3ed4tJDUzsTFV-hiAGw_9uOZ560AJkwR1MiI2jkaxg/exec';

// The web app of TEST Cafe, a copy of the live sheet.
const TEST_SHEETS_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbzKnK-TUJ-TfFvyWPV8XCTJyyDH6jtgKWXOya1Uahb-TW_zRP8yNHHNTBL5DhEh39B1YA/exec';

export const webAppUrl = (mode: Mode) =>
  mode === 'test' ? TEST_SHEETS_WEBAPP_URL : SHEETS_WEBAPP_URL;

export type InventoryCategory = 'd' | 'f' | 'm';

export const categoryNames = { d: '飲品', f: '食品', m: '商品' } as const;

export type InventoryItem = {
  item_id: string;
  item_name: string;
  category: InventoryCategory;
  price: number;
  active: number;
  image_url: string;
};

const toCategory = (value: string): InventoryCategory => (value === 'd' || value === 'f' ? value : 'm');

async function getJson<T>(mode: Mode, action: string): Promise<T> {
  const res = await fetch(`${webAppUrl(mode)}?action=${encodeURIComponent(action)}`, {
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch ${action}: ${res.status}`);
  }

  return (await res.json()) as T;
}

export async function fetchInventory(mode: Mode): Promise<InventoryItem[]> {
  const data = await getJson<unknown>(mode, 'inventory');
  if (!Array.isArray(data)) throw new Error('Unexpected inventory response');

  return data.map((row: any) => ({
    item_id: String(row.item_id || '').trim(),
    item_name: String(row.item_name || '').trim(),
    category: toCategory(String(row.category || 'd').trim()),
    price: Number(row.price || 0),
    active: Number(row.active || 0),
    image_url: String(row.image_url || '').trim(),
  }));
}
