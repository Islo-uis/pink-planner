# ✿ Eyna's Planner

A soft, retro-pink planner that runs on GitHub Pages. No server and no sign-up.

- **Planner**: day, week and month views, color-coded by category (Work, Fam events, Masters, Laag, Me time; you can rename, recolor or add your own in Settings). Plans can repeat weekly, monthly or yearly, and you can tick them off when done.
- **Money**: log what you spend, your income and your savings. Each month shows income, spent, saved and what's left, plus a breakdown of where the money went. Savings funds (Savings, For travel, Emergency, or your own) each have a goal and a progress bar.
- **Bills (Bayrunon)**: monthly bills with a due day. A reminder banner shows when one is close, and you can turn on pop-up notifications. Marking a bill paid also logs it as spending.
- **Email reminders**: a daily GitHub Action emails you when a bill is coming up.

Everything you type is saved **in the browser on that device** (localStorage). Use *Settings → Download backup* now and then, and *Restore from backup* to move to another phone or laptop.

---

## 1. Put it on GitHub Pages

1. Create a new repository on GitHub, for example `planner`.
2. Upload **all** the files in this folder, keeping the folders (`.github/workflows/`, `scripts/`, `data/`).
   The `.github` folder is hidden on a Mac. Press `Cmd + Shift + .` in Finder to show it, or push with git:
   ```bash
   git init && git add . && git commit -m "Planner" && git branch -M main
   git remote add origin https://github.com/<your-username>/planner.git
   git push -u origin main
   ```
3. Go to the repo's **Settings → Pages**. Under *Build and deployment*, pick **Deploy from a branch**, then **main** and **/ (root)**, and save.
4. After a minute it's live at `https://<your-username>.github.io/planner/`.

On a phone, open the link and choose **Add to Home Screen** so it opens like an app.

## 2. Turn on email reminders (one-time setup)

The emails are sent by a free GitHub Action every day at **8:00 AM Philippine time**.

1. **Make a Gmail app password** for the Gmail account that will *send* the reminders:
   - Turn on 2-Step Verification at <https://myaccount.google.com/security>.
   - Go to <https://myaccount.google.com/apppasswords>, create one named "Planner", and copy the 16-letter password.
2. In the GitHub repo, go to **Settings → Secrets and variables → Actions → New repository secret** and add:
   | Name | Value |
   |---|---|
   | `SMTP_USER` | the Gmail address that sends the email |
   | `SMTP_PASS` | the 16-letter app password |
   | `MAIL_TO` | the email that should *receive* reminders (separate several with commas) |
3. **Test it:** go to **Actions → Bill reminders → Run workflow**, tick *Send a test email*, and run it. A test email should arrive within a minute.

### Keeping the bills list up to date

The planner's data lives on your phone, so GitHub needs its own copy of the bill list:

1. In the planner, open **Bills** and tap **Download bills.json**.
2. In the GitHub repo, open the `data` folder, choose **Add file → Upload files**, drop in `bills.json` (it replaces the old one), and commit.

Do this again whenever you add, remove or change a bill. Paying a bill doesn't need an upload.

You get an email on the "remind me X days before" day, the day before, and the day it's due.

> **Privacy:** on a free GitHub account, Pages needs a **public** repo, so anyone could see `data/bills.json`. The download leaves amounts out unless you tick *include amounts*. Only bill names and due days are shared. Your plans, spending and savings never leave your device.

> **Heads-up:** GitHub pauses scheduled Actions in a public repo after 60 days with no commits. If the emails stop, open **Actions → Bill reminders** and click **Enable workflow**. Uploading a new `bills.json` also counts as activity.

## Files

| File | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | the planner |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | lets it work offline and be added to the home screen |
| `data/bills.json` | bill list for the email reminders |
| `scripts/send_reminders.py` | the script that sends the email |
| `.github/workflows/bill-reminders.yml` | runs the script every morning |
