# طلافروشی علی‌زاده

نرم‌افزار ویندوزی فروش و حسابداری طلافروشی محمد علی‌زاده: فروش طلای نو، دست دوم، آبشده، فروش قسطی، پرونده‌ی مشتری، گزارش روزانه، ماهانه و سالانه، و چاپ فاکتور A5 با زمینه‌ی ضدجعل.

## نصب

فایل `ZarAlizadeh-Setup-<نسخه>.exe` را اجرا کنید. ویندوز ۱۰ یا ۱۱، ۶۴ بیتی.
چون فایل امضای دیجیتال ندارد، ویندوز ممکن است هشدار «Windows protected your PC» بدهد: More info، سپس Run anyway.

داده‌ها در `%APPDATA%\ZarAlizadeh\data.json` ذخیره می‌شوند و هر روز یک نسخه‌ی پشتیبان در پوشه‌ی `backups` کنار آن ساخته می‌شود. با حذف برنامه، داده‌ها پاک نمی‌شوند.

## فرمول‌ها

| معامله | مبلغ |
|---|---|
| فروش نو | (وزن + اجرت٪ + ۷٪ + ۲٪) × قیمت گرم |
| خرید دست دوم | وزن × (قیمت طلای نو منهای ۲٪؛ درصد در تنظیمات یا با کلیک روی تابلو) |
| فروش دست دوم | وزن × قیمت فروش دست دوم (از API، وگرنه دستی) |
| آبشده | وزن × عیار ÷ ۷۵۰، به‌علاوه‌ی ۱٪ در فروش یا منهای ۱٪ در خرید، × قیمت آبشده |
| قسطی | بدهی به وزن قطعه ثبت می‌شود؛ هر پرداخت به قیمت روز از وزن بدهی کم می‌شود. طلا تا تسویه نزد مغازه می‌ماند و با «ثبت تحویل» رسید تحویل چاپ می‌شود و از موجودی کم می‌شود. |

سود هر معامله = مبلغ دریافتی منهای ارزش وزن طلا به قیمت آبشده‌ی همان لحظه (در خرید: ارزش طلای واردشده منهای مبلغ پرداختی).
سود اجرت = اجرت فروش منهای اجرت بنکدار (خانه‌ی اختیاری کنار هر قطعه).
طلای اضافه‌شده = وزن آبشده‌ای که با «تبدیل به آبشده» در گزارش ثبت و تأیید می‌کنید.
هیچ‌کدام از این درصدها و سودها روی فاکتور چاپ نمی‌شود.

---|---|
| فروش نو | (وزن + اجرت٪ + ۷٪ + ۲٪) × قیمت گرم |
| دست دوم | وزن × قیمت دست دوم |
| آبشده | وزن × عیار ÷ ۷۵۰، به‌علاوه‌ی ۱٪ در فروش یا منهای ۱٪ در خرید، × قیمت آبشده |
| قسطی | بدهی به وزن قطعه ثبت می‌شود؛ هر پرداخت به قیمت روز از وزن بدهی کم می‌شود |

طلای اضافه‌شده: فروش نو و قسطی، وزن × (اجرت٪ + ۷٪)؛ آبشده، ۱٪ وزن ۷۵۰.
هیچ‌کدام از این درصدها روی فاکتور چاپ نمی‌شود.

---

## For developers

Electron app, no runtime dependencies. Data is one JSON file written atomically by the main process.

| Path | What it is |
|---|---|
| `main.js` | Window, data file and backups, price polling, printing, IPC |
| `preload.js` | The `window.api` bridge |
| `src/core.js` | Formulas, Jalali dates, validation, report totals (pure, tested) |
| `src/prices.js` | Reads a price out of any JSON API response (`data.list[symbol=X].price`) |
| `src/guilloche.js` | Security background: guilloche border, rosette, pantograph lines, microtext |
| `src/invoice.js`, `invoice.css`, `print.html` | The A5 sheet, on screen and in print |
| `src/index.html`, `app.css`, `app.js` | The app window |

```
npm install
npm test           # unit tests
npm start          # run the app
npm run dist       # Windows installer in dist/
```

`npm run dist` works on Linux without Wine: `scripts/after-pack.js` sets the exe icon and version with resedit,
and `scripts/wine-shim` lets electron-builder extract the NSIS uninstaller with its own `UninstallerReader`.

Environment variables for testing: `ZAR_DATA_DIR` (data folder), `ZAR_PRINT_DIR` (print to PDF files instead of a printer),
`ZAR_NO_MAXIMIZE`.

Live prices are set in the app under Settings: one URL per price (new 18k, second-hand sell, melted 750; the second-hand buy price is derived from new 18k), optional header lines
such as an API key, the JSON path of the number, rial or toman, per gram or per mesghal (mazaneh), and a multiplier.
