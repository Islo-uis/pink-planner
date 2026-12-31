"""Daily bill reminder emails for the planner.

Reads data/bills.json (downloaded from the planner's Bills tab) and sends one
email listing every bill that is due today, tomorrow, or exactly
`remindDays` days from now.

Environment variables (set as GitHub repository secrets):
  SMTP_USER  the Gmail address that sends the email
  SMTP_PASS  a Gmail *app password* for that address (not the normal password)
  MAIL_TO    who receives it (comma-separated for more than one)
Optional:   SMTP_HOST (default smtp.gmail.com), SMTP_PORT (default 465)

Run with --test to send a sample email even when nothing is due.
"""

import calendar
import html
import json
import os
import smtplib
import sys
from datetime import date, datetime
from email.message import EmailMessage
from zoneinfo import ZoneInfo

BILLS_FILE = os.environ.get("BILLS_FILE", "data/bills.json")


def due_in_month(day: int, year: int, month: int) -> date:
    return date(year, month, min(day, calendar.monthrange(year, month)[1]))


def due_text(days: int) -> str:
    if days == 0:
        return "due TODAY"
    if days == 1:
        return "due tomorrow"
    return f"due in {days} days"


def bills_to_remind(bills, today: date):
    hits = []
    for b in bills:
        day = int(b["dueDay"])
        remind = int(b.get("remindDays", 3))
        for offset in (0, 1):  # this month and next month
            y, m = today.year, today.month + offset
            if m > 12:
                y, m = y + 1, 1
            due = due_in_month(day, y, m)
            days = (due - today).days
            if days in {0, 1, remind} and days >= 0:
                hits.append((days, due, b))
    hits.sort(key=lambda h: h[0])
    return hits


def build_email(hits, currency: str, test: bool):
    if test and not hits:
        subject = "🌸 Test: bill reminders are working!"
        lines = ["This is a test email from your planner. Bill reminders are set up ♡"]
        rows = ""
    else:
        first = hits[0]
        subject = (f"🌸 Bill reminder: {first[2]['name']} is {due_text(first[0])}"
                   if len(hits) == 1 else f"🌸 {len(hits)} bills coming up")
        lines, rows = [], []
        for days, due, b in hits:
            amt = f" — {currency}{b['amount']:,.2f}" if b.get("amount") else ""
            when = due.strftime("%b %d")
            lines.append(f"• {b['name']}{amt} — {due_text(days)} ({when})")
            rows.append(
                f"<tr><td style='padding:8px 12px;border-bottom:1px dashed #f0d6da'><b>{html.escape(b['name'])}</b></td>"
                f"<td style='padding:8px 12px;border-bottom:1px dashed #f0d6da'>{html.escape(amt.lstrip(' —'))}</td>"
                f"<td style='padding:8px 12px;border-bottom:1px dashed #f0d6da;color:#a3455c'>{due_text(days)} · {when}</td></tr>"
            )
        rows = "".join(rows)

    text = "Hi! ♡ Bayrunon reminder:\n\n" + "\n".join(lines) + "\n\nDon't forget to mark them paid in your planner ✿"
    body = f"""\
<div style="background:#fbf3ee;padding:24px;font-family:Arial,sans-serif;color:#5a3a43">
  <div style="max-width:480px;margin:auto;background:#fffaf6;border:2px solid #f0d6da;border-radius:18px;box-shadow:4px 4px 0 #ecc8cf;padding:20px">
    <h2 style="margin:0 0 6px;color:#8d4a5d">🔔 Bayrunon reminder ✿</h2>
    <p style="margin:0 0 14px;color:#a8898f">hi! here's what's coming up ♡</p>
    {'<table style="border-collapse:collapse;width:100%;font-size:14px">' + rows + '</table>' if rows else '<p>' + html.escape(lines[0]) + '</p>'}
    <p style="margin:16px 0 0;color:#a8898f;font-size:13px">Don't forget to mark them paid in your planner ✿</p>
  </div>
</div>"""
    return subject, text, body


def main():
    test = "--test" in sys.argv
    with open(BILLS_FILE, encoding="utf-8") as f:
        data = json.load(f)

    tz = ZoneInfo(data.get("timezone") or "Asia/Manila")
    today = datetime.now(tz).date()
    hits = bills_to_remind(data.get("bills", []), today)
    print(f"{today}: {len(hits)} bill(s) to remind about")
    for days, due, b in hits:
        print(f"  - {b['name']}: {due_text(days)} ({due})")

    if not hits and not test:
        return

    user, password = os.environ.get("SMTP_USER"), os.environ.get("SMTP_PASS")
    to = os.environ.get("MAIL_TO") or user
    if not user or not password:
        sys.exit("SMTP_USER and SMTP_PASS secrets are not set — see README.md")

    subject, text, body = build_email(hits, data.get("currency", "₱"), test)
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"Planner ✿ <{user}>"
    msg["To"] = to
    msg.set_content(text)
    msg.add_alternative(body, subtype="html")

    host = os.environ.get("SMTP_HOST") or "smtp.gmail.com"
    port = int(os.environ.get("SMTP_PORT") or 465)
    with smtplib.SMTP_SSL(host, port) as s:
        s.login(user, password)
        s.send_message(msg)
    print(f"Sent: {subject}")


if __name__ == "__main__":
    main()
