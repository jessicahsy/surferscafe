# SurfersCafe

A modern café ordering frontend built with React, TypeScript, and Vite.

## Overview

SurfersCafe is a point-of-sale style ordering interface for a café menu. It supports:
- Menu browsing and cart management
- Checkout with optional service type (`內用` / `外帶`)
- Multiple payment methods including `現金`, `LINE Pay`, `街口支付`, `刷卡`, and deferred pay (`待付款`)
- Pending orders displayed as `待付款` until payment is completed
- Active order management and memo editing
- Expense form (`支出`), with the expenses logged that day listed below it. A day without any shows no list
- Daily summary and settlement view. Every paid order counts; merchandise (`商品`) is in neither revenue nor payments
- Opening page with the latest daily log and a warning for days that were never closed
- Guide for new helpers (`小幫手上手指南`), opened from the opening page. Update `Guide.tsx` when a button it names changes
- Message form (`留言箱`) at the end of the guide. The Apps Script emails each message to the address in its `MESSAGE_EMAIL` script property, at most 20 a day. Keep the address out of this public repository
- Owner page (`營業紀錄`), opened from the opening page. Anyone can look, but `編輯` and `測試模式` ask for a security code each time. The Apps Script checks the code against its `OWNER_CODE` script property, again when an expense or item is saved, and locks for an hour after 5 wrong codes. Keep the code out of this public repository. The history itself can still be read by anyone with the script address. The page shows income (`收入`), expenses (`支出`) and profit (`利潤`), named after the tabs of the sheet, for one year against the year before. Tapping a month shows its revenue by day as a calendar. The `總覽` button opens a table of every month and year. Logged expenses have their own page (`支出記錄`) showing a month's total, a bar of its spending by category, a line of its running total against the month before, and its entries, the first 10 at first. Tapping a category lists only its entries, and the lines follow it. `看全年` opens the year, with each month's bar split by category, and tapping a month goes back to that month. Tapping a category there leaves it out of the bars and the year's total. Months with only a total stay one colour and always count. The category is read from the item's name by the rules in `expenseCategories.ts`, so an item that matches none is `設備/其他`. Months before the `expense` tab starts only show their total from `monthly_raw`. Expenses can be corrected or deleted after pressing `編輯`. Months come from the `monthly_raw` tab. Each expense change first copies the old values to the `expense_changes` tab, which the script creates. A day that was never closed has no log, so it is not in the totals
- Sales page (`銷售分析`), opened from the owner page. For one month: the running total of revenue against the month before, and the 5 best-selling drinks and foods. For its whole year: the average revenue of each weekday, and orders and items by hour (`繁忙時段`). Tapping an item shows its sales by month. Revenue comes from the daily closings, and the rest from the `orders` tab, without merchandise. Orders logged from 18:00 on were typed in after closing, so they are left out of `繁忙時段` only
- Item page (`品項管理`), opened from the owner page. After pressing `編輯`, tapping an item changes its photo, name or price, or stops selling it (`停售`), and `新增` adds an item. An item keeps its `item_id` when it is renamed, so past orders still match. Photos are shrunk on the device and saved in the `item_photos` tab, where they take the place of `image_url`. Each change first copies the old name, price and `active` to the `inventory_changes` tab. The script creates both tabs. Other devices show a change after the app is reloaded
- Local persistence using `localStorage`
- Test mode (`測試模式`), opened from the bottom of the owner page. Everything then reads from and writes to TEST Cafe, a copy of the live sheet, and orders and order numbers on the device are kept apart from the live ones. The app returns to live mode when it is reopened or reloaded, or when a new day starts

## Tech stack

- React + TypeScript
- Vite
- Tailwind CSS
- Radix UI components
- date-fns
- lucide-react icons

## Project structure

- `src/main.tsx` — application bootstrap
- `src/app/App.tsx` — main app state, order workflow, and navigation
- `src/app/components/Checkout.tsx` — checkout flow and payment split UI
- `src/app/components/ActiveOrders.tsx` — active/completed order list and settlement actions
- `src/app/components/DailySummary.tsx` — revenue summary and daily settlement
- `src/app/orderMath.ts` — revenue and payment calculations
- `src/app/components/Items.tsx` — items on the menu, and the form that changes them
- `src/app/expenseCategories.ts` — expense categories and the words that decide them
- `src/app/sheets.ts` — requests to the Google Sheet
- `apps-script/Code.gs` — source copy of the Apps Script; paste it into the sheet's script editor and deploy a new version after changing it
- `src/app/components/Menu.tsx` — menu listing and cart controls
- `src/app/styles/` — CSS and theme files

## Getting started

```bash
npm install
npm run dev
```

Then open the local Vite URL shown in the console.

## Build

```bash
npm run build
```

## Notes

- Order data is saved in `localStorage` under the `menu_system_orders_v1` key, and test mode orders under `menu_system_test_orders_v1`.
- Checkout logs may be sent to a Google Sheets web app via `SHEETS_WEBAPP_URL`, or `TEST_SHEETS_WEBAPP_URL` in test mode. Both are in `src/app/components/Inventory.ts`.
- TEST Cafe has its own copy of the Apps Script, so a change to `Code.gs` must be pasted and deployed there too. Script properties such as `MESSAGE_EMAIL` and `OWNER_CODE` are also set separately.
- Deferred payment orders (`待付款`) are held as pending and are not logged until payment is settled.

## License

This repository is provided as-is for development and demo purposes.
