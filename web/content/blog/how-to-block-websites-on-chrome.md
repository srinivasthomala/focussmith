---
title: How to block websites on Chrome (3 free ways that work)
description: Chrome has no built-in website blocker. Here are three free ways to block sites like YouTube or Instagram, with the steps for each and when to use which.
date: 2026-12-15
image: /blog/how-to-block-websites-on-chrome.png
imageAlt: The FocusSmith Site Blocked page that appears when you open a blocked site during a focus session.
---

You open a new tab to look something up, and twenty minutes later you are deep in YouTube. Blocking the site is the obvious fix, so you go looking for the setting in Chrome. There isn't one.

Chrome has no built-in website blocker for normal accounts. You can still block any site for free, in three different ways. They suit different needs, so here is each one, with the exact steps.

## The short version

| Method | Best for | Can block only during work hours? | Easy to undo? |
|---|---|---|---|
| A blocker extension | Focus while you work | Yes | Yes, by design |
| The hosts file | Blocking a site for good on one computer | No | Takes a few minutes |
| A Chrome policy | Locking a site on a shared or family PC | No | Needs admin access |

If your goal is to stop getting distracted while you work, use an extension. The other two block a site all the time, which is usually more than you want.

## 1. Use a website blocker extension

An extension blocks sites from inside Chrome. Most let you block a site only during focus time, so YouTube is off limits at 10 am but fine in the evening.

How to set one up:

1. Open the Chrome Web Store and search for "website blocker".
2. Pick one and click **Add to Chrome**.
3. Add the sites you want blocked, for example `youtube.com` and `instagram.com`.
4. Start a focus session, or turn blocking on, depending on how the extension works.

Things to look for when you choose one:

- **Blocks only when you want it to.** A timer or schedule is what makes blocking bearable for more than a day.
- **Blocks the whole site.** Typing `youtube.com` should also cover `m.youtube.com` and `www.youtube.com`.
- **Asks for as few permissions as possible.** A blocker needs to see which site a tab is opening. It should not need to read the pages you visit.

I built FocusSmith for exactly this. You pick a session length, the sites on your list are blocked until the timer ends, and your dashboard shows how long you actually focused each day. It is free, and it connects to your account in one click.

The weakness of any extension is that you can turn it off in a few seconds. That is a feature for most people: the goal is to add friction to a habit, not to build a prison.

## 2. Edit the hosts file

Your computer checks a small file called `hosts` before it looks up a website. If you point a site to nowhere in that file, it stops loading in every browser on that computer.

**On Windows:**

1. Click Start, type **Notepad**, right-click it and choose **Run as administrator**.
2. In Notepad, choose **File** > **Open**, go to `C:\Windows\System32\drivers\etc`, change the file type from "Text documents" to "All files", and open `hosts`.
3. At the bottom, add one line per address you want to block:

   ```
   0.0.0.0 youtube.com
   0.0.0.0 www.youtube.com
   0.0.0.0 m.youtube.com
   ```

4. Save the file.
5. Open Command Prompt and run `ipconfig /flushdns`, then close and reopen Chrome.

**On a Mac:**

1. Open Terminal and run `sudo nano /etc/hosts`, then enter your Mac password.
2. Add the same lines at the bottom.
3. Press Control + O, then Enter to save, and Control + X to exit.
4. Run `sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder`, then restart Chrome.

Keep in mind:

- Every address needs its own line. Blocking `youtube.com` does not block `www.youtube.com`.
- The block is always on, in every browser, for everyone on that computer.
- To undo it, delete the lines and flush again.

This is a good choice for a site you want gone for good, and a poor one for a site you only want to avoid during work.

## 3. Block sites with a Chrome policy (Windows)

Chrome reads settings called policies, which companies use to manage their computers. One of them, `URLBlocklist`, blocks sites in Chrome, and you can set it on your own Windows PC.

1. Press Windows + R, type `regedit` and press Enter.
2. Go to `HKEY_LOCAL_MACHINE\SOFTWARE\Policies`. If there is no `Google` key inside it, right-click **Policies**, choose **New** > **Key** and name it `Google`. Inside `Google`, create a key named `Chrome`, and inside that, a key named `URLBlocklist`.
3. Select `URLBlocklist`, right-click the empty area on the right and choose **New** > **String Value**. Name it `1` and set its value to `youtube.com`.
4. Add `2`, `3` and so on for more sites.
5. In Chrome, go to `chrome://policy` and click **Reload policies**.

This blocks the site and all of its subdomains in Chrome only. Chrome will also say it is "managed by your organization", which is expected. To undo it, delete the `URLBlocklist` key and reload policies.

On a Mac, Chrome policies need a configuration profile, which is a lot more work. Use the hosts file there instead.

For a child's account, Google's free Family Link app lets a parent block sites on Chromebooks and Android phones without any of this.

## Which one should you use?

- **You want to focus while you work:** an extension with a timer. You get the block when you need it and your evenings back.
- **You want a site gone from one computer for good:** the hosts file.
- **You share a Windows PC and want a lock others can't easily remove:** a Chrome policy.

Blocking works best paired with a clear start and end. Decide on a session length, say 45 minutes, block everything that pulls you away, and take a real break when the timer ends. After a week, look at how many focused hours you actually got. That number tends to change faster than you expect once the easy escapes are gone.
