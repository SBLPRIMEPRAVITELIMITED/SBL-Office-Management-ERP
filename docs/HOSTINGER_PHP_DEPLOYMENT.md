# Hostinger PHP 8.3+ Deployment Guide

1. **Upload files** from the repository root into `public_html/` on Hostinger.
2. **Create MySQL database** in Hostinger hPanel and note DB name, user, and password.
3. **Create `.env`** in `public_html/.env`:
   ```env
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=uXXXX_sbl_erp
   DB_USERNAME=uXXXX_sbl_user
   DB_PASSWORD=your_strong_password
   CEO_USERNAME=ZippyEnterprises
   CEO_EMAIL=ceo@zippyenterprises.in
   CEO_PASSWORD=ChangeMe@2026
   ```
4. **Select PHP 8.3+** in hPanel → Advanced → PHP Configuration.
5. **Configure Cron Jobs** in hPanel:
   - Every minute: `php /home/USER/public_html/cron/sla_monitor.php`
   - Daily at 9 AM: `php /home/USER/public_html/cron/token_expiry.php`
6. **Verify API health:** open `https://yourdomain.com/api/health`.
7. **Open Founder Portal:** visit `https://yourdomain.com/login.php`.
