# ✿ Eyna's Planner

A soft, retro-pink planner that runs on GitHub Pages. No server and no sign-up.

- **Planner**: day, week and month views, color-coded by category (Work, Fam events, Masters, Laag, Me time; you can rename, recolor or add your own in Settings). Plans can repeat weekly, monthly or yearly, and you can tick them off when done.
- **Money**: log what you spend, your income and your savings. Each month shows income, spent, saved and what's left, plus a breakdown of where the money went. Savings funds (Savings, For travel, Emergency, or your own) each have a goal and a progress bar.
- **Bills (Bayrunon)**: monthly bills with a due day. A reminder banner shows when one is close, and you can turn on pop-up notifications. Marking a bill paid also logs it as spending.
- **Email reminders**: type your email in *Settings* and you get an email on the morning a bill is coming up. Bills you mark paid are skipped.

- **Fix any mistake**: everything can be edited. That includes paid months on a bill and skipping a single day of a repeating plan. Every change can be taken back with **↶ Undo** (or Cmd/Ctrl+Z), and even *Erase everything* can be undone. *Settings → Fix a mistake* can also take the planner back to how it looked at the start of any of the last 7 days.

Everything you type is saved **in the browser on that device** (localStorage). Use *Settings → Download backup* now and then, and *Restore from backup* to move to another phone or laptop.

---

## 1. Put it on GitHub Pages

1. Create a new repository on GitHub, for example `planner`.
2. Upload **all** the files in this folder, keeping the `reminders/` folder, or push with git:
   ```bash
   git init && git add . && git commit -m "Planner" && git branch -M main
   git remote add origin https://github.com/<your-username>/planner.git
   git push -u origin main
   ```
3. Go to the repo's **Settings → Pages**. Under *Build and deployment*, pick **Deploy from a branch**, then **main** and **/ (root)**, and save.
4. After a minute it's live at `https://<your-username>.github.io/planner/`.

On a phone, open the link and choose **Add to Home Screen** so it opens like an app.

## 2. Email reminders (one-time setup, about 5 minutes)

A website on GitHub Pages can't send email by itself, so a small free **Google Apps Script** does it. It sends from the Gmail account you set it up with. After this, Eyna only has to type her email in **Settings**. Her bills and what's paid sync on their own.

1. Open <https://script.google.com>, signed in with the Gmail that should **send** the reminders, and click **New project**. Name it `Planner reminders`.
2. Delete the sample code, paste everything from [`reminders/Code.gs`](reminders/Code.gs), and click 💾 Save.
3. In the function menu at the top, choose **`install`** and click **Run**. Google asks for permission: click **Review permissions**, pick your account, then **Advanced → Go to Planner reminders (unsafe) → Allow**. The warning appears because it's your own unpublished script. This sets up the daily 8 AM job.
4. Click **Deploy → New deployment**. Under the gear icon choose **Web app**, then set:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**

   Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).
5. On GitHub, open [`config.js`](config.js), click ✏️ edit, paste the URL between the quotes, and commit:
   ```js
   reminderUrl: 'https://script.google.com/macros/s/AKfy…/exec'
   ```
6. Open the planner, go to **Settings → Email reminders**, and type the email that should get reminders. A **confirm** email arrives; tap **Yes, remind me**. Then go back and tap **Send a test email**.

Emails arrive about 8 AM on the "remind me X days before" day, the day before, the due day, and the day after if it's still unpaid.

### Testing it

- **See what the email looks like:** in the Apps Script editor, choose **`testSend`** in the function menu and click **Run**. A sample reminder with made-up bills goes to your own Gmail. This works even before the web app is public.
- **Check that the planner can reach the script:** in the planner, open **Settings → Email reminders → 🔌 Test connection**.
  - *Couldn't reach* (or a **CORS** error in the browser console) means the deployment isn't public yet. Go to **Deploy → Manage deployments → ✏️**, set *Who has access* to **Anyone**, set *Version* to **New version**, and click **Deploy**.
  - *Older version* means you need to paste the latest `Code.gs` and deploy a **New version**.
- **Send a real test to Eyna:** after she confirms her email, tap **Send a test email** in Settings.
- **Run the morning job right now:** run **`testRunNow`** in the editor. It only emails bills that are actually coming up and unpaid. **`listPlanners`** shows which emails are saved and whether they confirmed. Open **View → Logs** (or *Execution log*) to see the results.

**Good to know**
- Her bill names, amounts and due days are stored in your Google Apps Script, not in the public GitHub repo. Her plans and money entries never leave her phone.
- The script only emails an address after someone taps the confirm link sent to that address, so nobody can use it to spam people.
- If you change `Code.gs` later, go to **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. The URL stays the same.

## Files

| File | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | the planner |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | lets it work offline and be added to the home screen |
| `config.js` | where the reminder script URL goes |
| `reminders/Code.gs` | the Google Apps Script that sends reminder emails (paste into script.google.com) |
