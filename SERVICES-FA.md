## اتصال اختیاری سرویس‌ها
برای فعال‌سازی، روی سرور و پیش از بارگذاری وردپرس در wp-config.php نام‌های زیر را از تنظیمات محیطی میزبان بخوانید. فقط سرویس مورد نیاز را پیکربندی کنید. اطلاعات واقعی را در پنل وب، APK یا چت قرار ندهید.

```php
define('SUNGOLD_OPENAI_KEY', (string) getenv('SUNGOLD_OPENAI_KEY'));
define('SUNGOLD_KAVENEGAR_KEY', (string) getenv('SUNGOLD_KAVENEGAR_KEY'));
define('SUNGOLD_SMS_SENDER', (string) getenv('SUNGOLD_SMS_SENDER'));
```

سرویس متن از Responses API با مدل gpt-4.1-mini استفاده می‌کند و نام مدل با SUNGOLD_AI_MODEL قابل تنظیم است. کاوه‌نگار به خط ارسال مجاز نیاز دارد. هزینه‌ها طبق حساب خودتان هستند. هیچ پیامک تبلیغاتی خودکار ارسال نمی‌شود.

