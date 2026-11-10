# Auth email templates (paste into Supabase Dashboard)

Go to **Authentication → Emails → Templates**, open each tab, set the subject, paste the whole HTML file into "Message body", and save.

| Dashboard tab        | Subject                                                 | File                |
| -------------------- | ------------------------------------------------------- | ------------------- |
| Confirm signup       | Welcome to UControl Billing – please confirm your email | confirm-signup.html |
| Reset password       | Reset your REVLENS password                             | reset-password.html |
| Magic link           | Your REVLENS sign-in link                               | magic-link.html     |
| Change email address | Confirm your new REVLENS email                          | change-email.html   |
| Invite user          | You're invited to REVLENS                               | invite-user.html    |

## Custom SMTP with Resend (so mail comes from no-reply@ucontrolbilling.com)

1. In Resend: **Domains → Add domain** `ucontrolbilling.com`, add the DNS records it shows, wait for **Verified**.
2. In Resend: **API Keys → Create** (Sending access).
3. In Supabase: **Authentication → Emails → SMTP Settings → Enable custom SMTP**:
   - Sender email: `no-reply@ucontrolbilling.com` · Sender name: `REVLENS by UControl Billing`
   - Host: `smtp.resend.com` · Port: `465` · Username: `resend` · Password: the Resend API key
4. Save, then raise **Authentication → Rate Limits → emails per hour** (default is very low with custom SMTP).
5. Sign up with a test address and confirm the branded email arrives from no-reply@ucontrolbilling.com.

App emails (welcome, BAA, reports, reminders, security) use `EMAIL_FROM_ADDRESS=no-reply@ucontrolbilling.com`, `EMAIL_FROM_NAME=REVLENS by UControl Billing` and `EMAIL_REPLY_TO=support@ucontrolbilling.com` on the app server.
