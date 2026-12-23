import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeft, Check, ImageIcon, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { CodeDialog } from './CodeDialog';
import { fieldClass } from './Expenses';
import { categoryNames, type InventoryCategory, type InventoryItem, type Mode } from './Inventory';
import { buttonClass, cardClass } from './MonthCard';
import { getMenuImageUrl } from '../images';
import { shrinkPhoto } from '../photo';
import { saveItem } from '../sheets';

export type ItemsProps = {
  mode: Mode;
  inventory: InventoryItem[];
  /** Reads the sheet again. */
  onReload: () => Promise<void>;
  onSaved: (item: InventoryItem) => void;
  onBack: () => void;
};

const categories = Object.keys(categoryNames) as InventoryCategory[];

/** The price of 其他 is typed for each order. */
const hasOwnPrice = (item: InventoryItem) => !item.item_id.endsWith('-other');

/** Every item on the menu, with the ones no longer sold at the bottom. They can only be changed or added to after pressing 編輯 and entering the code. */
export function Items({ mode, inventory, onReload, onSaved, onBack }: ItemsProps) {
  /** The security code while editing. */
  const [code, setCode] = useState<string | null>(null);
  const editing = code !== null;
  const [askingCode, setAskingCode] = useState(false);
  const [opened, setOpened] = useState<InventoryItem | 'new' | null>(null);

  const reload = () => {
    onReload().catch(error => {
      console.error('Failed to reload the inventory:', error);
      toast.error('無法讀取 Google Sheet 的品項，請再試一次');
    });
  };

  // The menu may have been loaded hours ago.
  useEffect(reload, [onReload]);

  const groups = [
    ...categories.map(category => ({
      title: categoryNames[category] as string,
      items: inventory.filter(item => item.active === 1 && item.category === category),
      tone: 'text-stone-900',
    })),
    { title: '停售', items: inventory.filter(item => item.active !== 1), tone: 'text-stone-400' },
  ].filter(group => group.items.length > 0);

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">品項管理</h2>
        <div className="flex gap-3">
          {editing ? (
            <>
              <button type="button" onClick={() => setOpened('new')} className={buttonClass}>
                <Plus className="h-4 w-4" />
                新增
              </button>
              <button
                type="button"
                onClick={() => setCode(null)}
                className="flex items-center gap-2 rounded-2xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-stone-800"
              >
                <Check className="h-4 w-4" />
                完成
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setAskingCode(true)} className={buttonClass}>
              <Pencil className="h-4 w-4" />
              編輯
            </button>
          )}
          <button type="button" onClick={onBack} className={buttonClass}>
            <ArrowLeft className="h-4 w-4" />
            返回
          </button>
        </div>
      </div>

      {editing && <p className="text-center text-sm font-medium text-stone-700">點一個品項來修改</p>}

      {groups.map(({ title, items, tone }) => (
        <section key={title} className={`${cardClass} ${tone}`}>
          <h3 className="text-lg font-semibold">{title}</h3>
          <ul className={`mt-2 grid sm:grid-cols-2 ${editing ? 'gap-2' : 'gap-x-10'}`}>
            {items.map(item => (
              <li key={item.item_id}>
                <button
                  type="button"
                  disabled={!editing}
                  onClick={() => setOpened(item)}
                  className={`flex w-full items-center justify-between gap-3 border py-3 text-left transition ${
                    editing
                      ? 'rounded-2xl border-stone-300 bg-stone-50 px-3 hover:bg-stone-100'
                      : 'border-transparent border-b-stone-100'
                  }`}
                >
                  <span className="min-w-0 break-words">{item.item_name}</span>
                  <span className="font-semibold tabular-nums">
                    {hasOwnPrice(item) ? `$${item.price.toLocaleString()}` : '自訂'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {askingCode && (
        <CodeDialog
          mode={mode}
          onUnlock={entered => {
            setAskingCode(false);
            setCode(entered);
          }}
          onCancel={() => setAskingCode(false)}
        />
      )}

      {opened && code !== null && (
        <ItemDialog
          mode={mode}
          code={code}
          item={opened === 'new' ? null : opened}
          inventory={inventory}
          onClose={() => setOpened(null)}
          onReload={reload}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}

type DialogProps = Pick<ItemsProps, 'mode' | 'inventory' | 'onSaved'> & {
  code: string;
  /** Null when adding an item. */
  item: InventoryItem | null;
  onClose: () => void;
  onReload: () => void;
};

function ItemDialog({ mode, code, item, inventory, onClose, onReload, onSaved }: DialogProps) {
  const [name, setName] = useState(item?.item_name ?? '');
  const [category, setCategory] = useState<InventoryCategory>(item?.category ?? 'd');
  const [price, setPrice] = useState(item ? String(item.price) : '');
  const [photo, setPhoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  // Stays the same when trying again after a lost reply, so an item is never added twice.
  const [newId] = useState(() => crypto.randomUUID().slice(0, 8));

  const shownPhoto = photo ?? (item && (item.image_url || getMenuImageUrl(item.item_id)));
  const pricedHere = !item || hasOwnPrice(item);

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Lets the same file be chosen again.
    event.target.value = '';
    if (!file) return;

    try {
      setPhoto(await shrinkPhoto(file));
      setError('');
    } catch (reason) {
      console.error('Failed to read a photo:', reason);
      setError('無法使用這張照片，請換一張');
    }
  };

  const submit = async (active: number) => {
    if (saving) return;

    const updated: InventoryItem = {
      item_id: item?.item_id ?? `${category}-${newId}`,
      item_name: name.trim(),
      category,
      price: Number(price),
      active,
      image_url: photo ?? item?.image_url ?? '',
    };

    if (!updated.item_name) return setError('請輸入名稱');
    if (updated.item_name.startsWith('=')) return setError('名稱不能用 = 開頭');
    if (inventory.some(other => other.item_name === updated.item_name && other.item_id !== updated.item_id)) {
      return setError('已經有這個品項');
    }
    if (pricedHere && !(updated.price > 0)) return setError('請輸入價格');

    setSaving(true);
    setError('');
    try {
      const { status } = await saveItem(mode, code, item, updated, photo);
      if (status === 'changed') {
        toast.error('這個品項在 Google Sheet 已經變更，請再看一次');
        onReload();
      } else {
        toast.success(!item ? '品項已新增' : item.active === active ? '品項已修改' : active ? '已恢復販售' : '品項已停售');
        onSaved(updated);
      }
      onClose();
    } catch (reason) {
      console.error('Failed to save an item:', reason);
      const outdated = reason instanceof Error && reason.message === 'Unknown action';
      setError(outdated ? 'Apps Script 還沒更新，無法儲存' : '未能寫入 Google Sheet，請再試一次');
      setFailed(true);
      setSaving(false);
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    submit(item?.active ?? 1);
  };

  const close = () => {
    if (saving) return;
    // The change may have been saved even though the reply was lost.
    if (failed) onReload();
    onClose();
  };

  return (
    <Dialog.Root open onOpenChange={open => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content
          aria-describedby={undefined}
          // Otherwise the keyboard covers the form as soon as it opens.
          onOpenAutoFocus={event => event.preventDefault()}
          className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-[28px] bg-white p-6 shadow-2xl"
        >
          <Dialog.Title className="text-2xl font-semibold tracking-tight text-stone-900">
            {item ? '修改品項' : '新增品項'}
          </Dialog.Title>

          <form id="item-form" onSubmit={save} className="mt-4 space-y-4 text-sm font-medium text-stone-500">
            <div className="flex items-center gap-4">
              <div className="flex h-36 w-36 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-stone-200 bg-stone-100 text-stone-400">
                {shownPhoto ? (
                  <img src={shownPhoto} alt={name} className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon className="h-10 w-10" />
                )}
              </div>
              <label className={`cursor-pointer focus-within:border-stone-400 ${buttonClass}`}>
                {shownPhoto ? '更換照片' : '加入照片'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={saving}
                  onChange={choosePhoto}
                  className="sr-only"
                />
              </label>
            </div>
            <label className="block">
              名稱
              <input
                value={name}
                maxLength={50}
                onChange={event => setName(event.target.value)}
                className={fieldClass}
              />
            </label>
            {!item && (
              <div role="group" aria-label="分類" className="text-base">
                分類
                <div className="mt-2 flex gap-2">
                  {categories.map(option => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={category === option}
                      // The category is part of the id, which has to stay the same when trying again.
                      disabled={saving || failed}
                      onClick={() => setCategory(option)}
                      className={`flex-1 rounded-2xl border px-4 py-3 text-base font-semibold transition ${
                        category === option
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {categoryNames[option]}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {pricedHere && (
              <label className="block">
                價格
                <input
                  inputMode="numeric"
                  value={price}
                  onChange={event => setPrice(event.target.value.normalize('NFKC').replace(/[^0-9]/g, ''))}
                  className={fieldClass}
                />
              </label>
            )}
          </form>

          {error && (
            <p role="alert" className="mt-4 font-medium text-rose-700">
              {error}
            </p>
          )}

          <div className="mt-6 flex gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={close}
              className="flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 font-semibold text-stone-700 transition hover:bg-stone-100 disabled:text-stone-300"
            >
              取消
            </button>
            <button
              type="submit"
              form="item-form"
              disabled={saving}
              className="flex-1 rounded-2xl bg-stone-900 px-4 py-3 font-semibold text-white transition hover:bg-stone-800 disabled:bg-stone-300"
            >
              {saving ? '儲存中…' : item ? '儲存' : '新增'}
            </button>
          </div>

          {item && (
            <button
              type="button"
              disabled={saving}
              onClick={() => submit(item.active === 1 ? 0 : 1)}
              className={`mt-3 w-full rounded-2xl px-4 py-3 font-semibold transition disabled:text-stone-300 ${
                item.active === 1 ? 'text-rose-700 hover:bg-rose-50' : 'text-stone-900 hover:bg-stone-100'
              }`}
            >
              {item.active === 1 ? '停售這個品項' : '恢復販售'}
            </button>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
