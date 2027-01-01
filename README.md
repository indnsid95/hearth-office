# Hearth Office

Documents, spreadsheets, presentations and PDFs in one app, for phones, tablets and computers. Work is kept on your own device. Signing in with Google is optional.

| Part | Opens | Saves |
| --- | --- | --- |
| Write | .docx .txt .html | .docx .pdf .html .txt |
| Sheets | .xlsx .csv .tsv | .xlsx .csv .pdf |
| Slides | .pptx | .pptx .pdf |
| PDF | .pdf, scans | .pdf |

## 1. Put it on GitHub (about 5 minutes)

1. On github.com, choose **New repository**. Name it `office`, set it to **Public**, and create it.
2. Choose **uploading an existing file**. Unzip this package, open the folder, select everything inside and drag it in. Choose **Commit changes**.
3. Check that the file list now shows a folder called `.github`. Macs hide folders that start with a dot, so it is easy to miss. If it is not there, choose **Add file → Create new file**, type `.github/workflows/apps.yml` as the name, paste in everything from `apps-workflow.txt`, and commit.

**The website:** open **Settings → Pages**. Under **Branch**, pick `main` and `/ (root)`, then **Save**. After a minute or two it is at `https://YOURNAME.github.io/office/`.

**The apps:** GitHub starts making them by itself. Watch it under **Actions**; allow 10 to 20 minutes. They then appear at `https://github.com/YOURNAME/office/releases/latest`:

| File | For |
| --- | --- |
| `Hearth-Office-Windows.exe` | Windows 10 and 11 |
| `Hearth-Office-Mac.dmg` | Mac, Apple chip or Intel |
| `Hearth-Office-Linux.deb` | Ubuntu, Debian, Mint |
| `Hearth-Office-Linux.AppImage` | Other Linux (allow it to run as a program first) |
| `Hearth-Office.apk` | Android |

If nothing shows under **Actions**, open that page, turn workflows on, pick **Make the apps** and choose **Run workflow**. If the last step says it has no permission, go to **Settings → Actions → General → Workflow permissions**, pick **Read and write permissions**, and run it again.

## 2. Turn on Google sign-in (optional, about 5 minutes, once)

This adds signature syncing and saving to Google Drive. Google only allows sign-in from websites that their owner has registered, so it has to be done from your account. It is free.

1. Go to https://console.cloud.google.com and create a project (any name).
2. Search for **Google Drive API** and choose **Enable**.
3. Open **Google Auth Platform** and choose **Get started**. Enter an app name and your email, pick **External**, and finish.
4. Under **Audience**, choose **Publish app**. (Otherwise only test users that you list can sign in.)
5. Under **Clients**, choose **Create client → Web application** and fill in:
   - Authorized JavaScript origins: `https://YOURNAME.github.io`
   - Authorized redirect URIs: `https://YOURNAME.github.io/office/` (with the slash at the end)
6. Copy the **Client ID**. It ends in `.apps.googleusercontent.com`. You do not need the client secret; never put it in this repository.
7. On GitHub, open `config.js`, choose the pencil, paste the Client ID between the quotes, and commit.

Wait a few minutes and reload the site. Google's menu names change from time to time; the values above stay the same.

## 3. Install it

- **Windows:** open the .exe. Windows warns about apps from makers it does not know: choose **More info → Run anyway**.
- **Mac:** open the .dmg and drag Hearth Office onto Applications. The first time, the Mac blocks it: open **System Settings → Privacy & Security**, scroll down and choose **Open Anyway**.
- **Linux:** open the .deb in your software installer, or allow the AppImage to run as a program and open it.
- **Android:** open the .apk on the phone and allow your browser to install apps when it asks.
- **iPhone and iPad:** open the website in Safari, then **Share → Add to Home Screen**.
- **Any computer, without a download:** open the website in Chrome or Edge and choose the install icon in the address bar.

The warnings on Windows and Mac only go away when the maker buys a signing certificate from Microsoft's or Apple's programs. The app works the same without one.

## 4. Updates

When a new version is out, an **Update** button appears at the top of the app. **Settings → Updates** checks at any time.

To put out a new version: upload the changed files to the same repository and raise the number in `version.json`, for example from 2.1.0 to 2.2.0. The website updates, GitHub makes the new apps, and everyone gets the button. If you turned on Google sign-in, leave out `config.js` when you upload a whole new package, or your Client ID is replaced by an empty one.

- **Windows and the Linux AppImage** update and restart by themselves.
- **Mac and the .deb** download the new version and open it; you install it like the first time.
- **Android** downloads the new APK, and you choose **Update**. Android only accepts an APK signed with the same key, so this package contains a finished one in `downloads`. Raise `android` in `version.json` only together with a new APK there.
- The repository has to stay public, or the apps cannot see the updates.

## Where your work is kept

- Everything you open or make is kept in the app as you type, under **Recent**. Clearing the browser's data for the site removes it, so save important work to a file or to Google Drive.
- **AutoSave** (top left) writes changes back to where the file came from:
  - Google Drive, on every device, while you are signed in.
  - A file on the device, in the Windows, Mac, Linux and Android apps, and in Chrome and Edge on a computer. Safari, Firefox and iPhones do not let websites write to your files, so use Google Drive there.
- Google sign-in lasts an hour at a time. The website renews it when it opens. The installed apps may ask you to tap **Sync now**.
- In Google Drive the app only sees files that it saved there, in a folder called Hearth Office. Signatures are kept in a hidden app folder.

## Finding your way

Press **Alt+Q** or the search box at the top, type what you want to do, and press Enter. It knows every command in the part you are in.

Every part has a **Help** tab with short answers under **How do I…?**

What is on the tabs:

- **Everywhere:** templates, **File → Earlier versions**, drawing with pens, shapes, icons, text boxes, fancy text, equations, diagrams, charts, **Read aloud**, and a picture editor.
- **Write:** Home, Insert, Draw, Design (themes, style sets, page color and borders), Layout (columns, line numbers), References (footnotes, sources, lists of figures), Mailings (envelopes, labels, letters for many people), Review (comments, tracked changes, compare, lock), View (ruler, outline).
- **Sheets:** Home, Insert (sparklines, pivot, 14 kinds of chart), Draw, Page Layout (print area, repeated rows, headers), Formulas (arrows that show where a number comes from, scenarios, what-if), Data (allowed values, subtotals, grouping, forecast), Review (notes, protect sheet), View.
- **Slides:** Home, Insert (video and sound), Draw, Design, Transitions, Animations (entrance, attention, exit, timing), Slide Show (rehearse, some slides only), Record (your voice), Review, View (on every slide, sections, handouts). While presenting: pen (P), laser (L), notes and timer (S).
- **PDF:** Home, Insert, Pages, Comment, Forms (fill in, or make your own), Convert (Write, Sheets, Slides, text, pictures), Protect (password, black out for good), View.

## Closing and saving

Closing a document with changes asks whether to **Save**, **Don't save** or **Cancel**. Save puts a file on your device. **Recent** shows where each document is: on this device, in Google Drive, or only in the app. The trash button removes it from the list; a file you saved stays where it is.

## Signatures

Add one on the start screen: draw it, type it, or drop in a photo. When you choose **Sign**, drag it onto the page or tap it.

**Lock with a password** scrambles your signatures (AES-256). The app then asks for the password each time before it shows or uses one, and hides them again afterwards. The synced copies are scrambled too. The password is not stored and cannot be reset: if you forget it, delete the signatures and make new ones. Update the app on all your devices first, because versions before 2.5 cannot show locked signatures. A signature that is already in a document is part of that document and is not covered by the lock.

## Scanning

Choose **Scan** on the start screen, or inside an open PDF to add pages to it.

1. **Auto** draws a frame around the page and takes the picture when you hold still. Show the next page and it carries on. **Manual** waits for the button and then lets you set the corners.
2. Press **Next** to see every page. Each one can be resized, filtered, turned, moved or deleted.
3. **Save as PDF** makes one PDF, a PDF for each page, or several PDFs with the pages you choose for each.

Auto needs the page to stand out from the table. White paper on a white table, or a blank page, needs the button.

## Good to know

- Files from Word, Excel and PowerPoint open with their text, formatting, tables, pictures and formulas. Some things are not kept when you save: macros, pivot tables made in Excel, SmartArt, animations in .pptx files, and live charts (Sheets saves its charts as pictures). Tracked changes cover words, not formatting or moved paragraphs. Keep a copy of important originals.
- The .doc, .xls and .ppt formats from before 2007 cannot be opened.
- **Protect sheet** and **Lock editing** prevent accidents. They are not a password.
- In Write, a paragraph moves to the next page as a whole.
- In the Windows, Mac and Linux apps, Ctrl+N makes a new document and Ctrl+W closes one. Browsers keep those keys for themselves, so use Alt+N and Alt+W on the website. F1 lists every shortcut.
- The scanner reads English text. Check names and numbers after scanning.
- Signatures here are pictures, not certificate-based digital signatures.

## Changing the app

The app is plain HTML and JavaScript with no build step. `desktop` holds the window around it for Windows, Mac and Linux (Electron), and `android` the one for phones. `android/build.sh` rebuilds the APK. With your own signing key, remove the old app from the phone first.

Uses Electron (MIT), PDFium (BSD/Apache) through @embedpdf/pdfium (MIT), ExcelJS, PptxGenJS, JSZip and Formula.js (MIT), SSF, Tesseract.js and Tesseract (Apache 2.0; one line of `vendor/tesseract-worker.js` is changed, as noted in the file), and the fonts Space Grotesk, Caveat, Dancing Script, Great Vibes and Liberation Sans (SIL Open Font License). Licenses are in the `licenses` folder. This project is not connected to Microsoft or Google.
