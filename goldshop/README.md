# طلافروشی فرانسه

نرم‌افزار ویندوزی فروش و حسابداری طلا و جواهر فرانسه (نی‌ریز، فلکه اصلی شهر، پاساژ طلای گلدسنتر): فروش طلای نو، دست دوم، آبشده، سکه، معاوضه، فروش قسطی، پرونده‌ی مشتری، گزارش روزانه، ماهانه و سالانه، و چاپ فاکتور A5 با زمینه‌ی ضدجعل.

## نصب

فایل `Faranse-Setup-<نسخه>.exe` را اجرا کنید. نسخه‌ی قبلی خودش جایگزین می‌شود و داده‌ها می‌مانند. ویندوز ۱۰ یا ۱۱، ۶۴ بیتی.
چون فایل امضای دیجیتال ندارد، ویندوز ممکن است هشدار «Windows protected your PC» بدهد: More info، سپس Run anyway.

داده‌ها در `%APPDATA%\ZarAlizadeh\data.json` ذخیره می‌شوند و هیچ اطلاعاتی از آن پاک نمی‌شود. هر روز یک نسخه‌ی پشتیبان در پوشه‌ی `backups` کنار آن ساخته می‌شود: نسخه‌ی هر روزِ ۱۲۰ روز اخیر، و از قبل از آن نسخه‌ی آخر هر ماه، برای همیشه می‌ماند. هر نسخه همه‌ی اطلاعات از روز اول را دارد. با حذف برنامه، داده‌ها پاک نمی‌شوند.

## فرمول‌ها

| معامله | مبلغ |
|---|---|
| فروش نو | (وزن + اجرت٪ + ۷٪ + ۲٪) × قیمت گرم |
| سکه | تعداد × قیمت هر عدد (دستی)؛ خرید از مشتری و فروش به مشتری، هر دو در زبانه‌ی «سکه» |
| خرید دست دوم | وزن × (قیمت طلای نو منهای ۲٪) |
| فروش دست دوم | وزن × قیمت فروش دست دوم (از API، وگرنه دستی) |
| معاوضه | طلای نو مثل فروش نو؛ طلای کهنه = وزن × (قیمت طلای نو منهای ۱٪)؛ فاکتور فقط مابه‌التفاوت را نشان می‌دهد، بدون درصد و اجرت |
| آبشده | وزن × عیار ÷ ۷۵۰، به‌علاوه‌ی ۱٪ در فروش یا منهای ۱٪ در خرید، × قیمت آبشده |
| قسطی | بدهی به وزن قطعه ثبت می‌شود؛ پیش‌پرداخت به قیمت روز قرارداد و هر قسط بعدی به قیمت روز پرداخت از وزن بدهی کم می‌شود. درصد سود و مالیات فقط یک بار، روز قرارداد، ثبت می‌شود. طلا تا تسویه نزد مغازه می‌ماند و با «ثبت تحویل» رسید تحویل چاپ می‌شود و از موجودی کم می‌شود. |

همه‌ی درصدها پیش‌فرض‌اند (در تنظیمات). برای هر مشتری می‌شود درصد ویژه گذاشت، در فرم یا در پرونده‌ی مشتری؛ با انتخاب آن مشتری خودکار گذاشته می‌شود.

هر مشتری یک قرارداد قسطی قابل ویرایش دارد: قطعه اضافه یا کم می‌شود، پرداخت‌ها می‌مانند، و وضعیت قرارداد هر لحظه چاپ می‌شود. هر ویرایش کد اعتبار تازه می‌گیرد؛ نسخه‌های چاپ‌شده‌ی قبلی هم در استعلام «نسخه‌ی قدیمی» شناخته می‌شوند.

خرید دست دوم، آبشده و سکه، و مابه‌التفاوت معاوضه وقتی مغازه به مشتری بدهکار است، را می‌شود بخشی امروز و بقیه بعداً پرداخت کرد؛ پرداخت‌های بعدی در رسید اصلی همان برگه می‌آیند.

هر دریافت و پرداخت روش دارد: نقد، کارتخوان، کارت به کارت، چک، یا ترکیبی از آن‌ها. صندوق هر روز در گزارش روزانه بسته می‌شود: نقدی که باید باشد با شمارش شما مقایسه و کسری یا اضافه ثبت می‌شود.

قرارداد قسطی سررسید دارد (هر ۱، ۲ یا ۳ ماه، یا تاریخ دستی). قسط‌های عقب‌افتاده در زبانه‌ی قسطی جدا نشان داده می‌شوند و با پیامک یادآوری می‌شوند.

قیمتی که دستی روی تابلو نوشته شود فقط برای همان روز است. اگر قیمت زنده قدیمی یا قطع باشد، برنامه پیش از ثبت برگه هشدار می‌دهد.

حساب همکاران و بنکداران دو مانده دارد: طلا (گرم) و پول (تومان). دریافت و دادن جنس (با اجرت درصدی و ریالی)، طلا، پول، و تسویه‌ی ریالی طلا ثبت می‌شود.

سود هر معامله = مبلغ دریافتی منهای ارزش وزن طلا به قیمت آبشده‌ی همان لحظه (در خرید: ارزش طلای واردشده منهای مبلغ پرداختی).
سود اجرت = اجرت فروش منهای اجرت بنکدار (خانه‌ی اختیاری کنار هر قطعه). اجرت بنکدار از سود کل هم کم می‌شود.
سود سکه = قیمت فروش منهای میانگین قیمت خرید همان نوع سکه.
طلای اضافه‌شده = وزن آبشده‌ای که با «تبدیل به آبشده» در گزارش ثبت و تأیید می‌کنید.
هیچ‌کدام از این درصدها و سودها روی فاکتور چاپ نمی‌شود.

هر برگه به‌طور پیش‌فرض در دو نسخه چاپ می‌شود (نسخه‌ی خریدار و نسخه‌ی فروشگاه، هر کدام یک صفحه‌ی A5). نوشته‌ها در حالت عادی ۱۲ است؛ اگر برگه بلند شود، اول فاصله‌ها کم و بعد نوشته‌ها کوچک‌تر می‌شوند تا همه داخل کادر بمانند. اندازه را خود برنامه، هم در پیش‌نمایش و هم در صفحه‌ی چاپ، اندازه می‌گیرد. صورت‌حساب مشتری و همکار ساده و چندصفحه‌ای چاپ می‌شود.

در تنظیمات:
- **رمز مدیر**: ابطال برگه، تغییر قیمت و درصد، گزارش و تنظیمات رمز می‌خواهد. رمز را جایی امن یادداشت کنید.
- **پشتیبان خودکار دوم**: پوشه‌ای مثل Google Drive یا فلش؛ هر روز یک نسخه در آن کپی می‌شود و مثل پشتیبان‌های اصلی نگه داشته می‌شود.
- **ترازو**: ترازوی دیجیتال با درگاه سریال یا USB؛ وزن با دکمه‌ی ⚖ یا کلید F8 در فرم نوشته می‌شود.
- **پیامک**: کاوه‌نگار، SMS.ir یا هر پنل با آدرس ارسال؛ خلاصه‌ی برگه و یادآوری قسط.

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
`ZAR_NO_MAXIMIZE`, `ZAR_SMS_LOG` (write text messages to this file instead of sending them).

The manager PIN is kept in the data file only as a scrypt hash with its salt; the window never receives it.
The scale is read with Web Serial: the main process picks the saved port, and lines are parsed by `Core.parseScale`.
`npm run demo` builds a browser demo (`web/`, and one self-contained file in `web-single/`) with sample data from `demo/demo-api.js`.

Live prices are set in the app under Settings: one URL per price (new 18k, second-hand sell, melted 750; the second-hand buy price is derived from new 18k), optional header lines
such as an API key, the JSON path of the number, rial or toman, per gram or per mesghal (mazaneh), and a multiplier.
