# Hearth Office

Documents, spreadsheets, presentations and PDFs in one app, for phones, tablets and computers. Work is kept on your own device. Signing in with Google is optional.

| Part | Opens | Saves |
| --- | --- | --- |
| Write | .docx .txt .html | .docx .pdf .html .txt |
| Sheets | .xlsx .csv .tsv | .xlsx .csv .pdf |
| Slides | .pptx | .pptx .pdf |
| PDF | .pdf, scans | .pdf |

## 1. Put it online (about 3 minutes)

1. On github.com, choose **New repository**. Name it `office`, set it to **Public**, and create it.
2. Choose **uploading an existing file**. Unzip this package and drag in everything inside the folder, including the `fonts`, `vendor` and `android` folders. Choose **Commit changes**.
3. Open **Settings → Pages**. Under **Branch**, pick `main` and `/ (root)`, then **Save**.
4. After a minute or two your app is at `https://YOURNAME.github.io/office/`.

Everything works from here except Google sign-in.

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

- **iPhone and iPad:** open the site in Safari, then **Share → Add to Home Screen**.
- **Android:** install `Hearth-Office.apk`, or open the site in Chrome and choose **Install app**. The first time you sign in, the APK asks for your website address.
- **Windows, Mac, Chromebook:** open the site in Chrome or Edge and choose the install icon in the address bar.

After the first visit the app is stored on the device, so it opens fast and works offline.

## Where your work is kept

- Everything you open or make is kept in the app as you type, under **Recent**. Clearing the browser's data for the site removes it, so save important work to a file or to Google Drive.
- **AutoSave** (top left) writes changes back to where the file came from:
  - Google Drive, on every device, while you are signed in.
  - A file on the device, in Chrome and Edge on a computer and in the Android app. Safari, Firefox and iPhones do not let websites write to your files, so use Google Drive there.
- Google sign-in lasts an hour at a time. The website renews it when it opens. The Android app and the iPhone Home Screen app may ask you to tap **Sync now**.
- In Google Drive the app only sees files that it saved there, in a folder called Hearth Office. Signatures are kept in a hidden app folder.

## Good to know

- Files from Word, Excel and PowerPoint open with their text, formatting, tables, pictures and formulas. Some things are not kept when you save: macros, tracked changes, comments in documents, SmartArt, animations in .pptx files, and live charts (Sheets saves its charts as pictures). Keep a copy of important originals.
- The .doc, .xls and .ppt formats from before 2007 cannot be opened.
- In Write, a paragraph moves to the next page as a whole.
- Browsers keep Ctrl+N, Ctrl+T and Ctrl+W for themselves. Use Alt+N for a new document and Alt+W to close one. F1 lists every shortcut.
- The scanner reads English text. Check names and numbers after scanning.
- Signatures here are pictures, not certificate-based digital signatures.

## Changing the app

It is plain HTML and JavaScript with no build step. After a change, raise the number in `sw.js`, or devices keep the old version. `android/build.sh` rebuilds the APK. Android only updates an installed app when the new APK is signed with the same key, so use your own key and remove the old app first.

Uses PDFium (BSD/Apache) through @embedpdf/pdfium (MIT), ExcelJS, PptxGenJS, JSZip and Formula.js (MIT), SSF, Tesseract.js and Tesseract (Apache 2.0; one line of `vendor/tesseract-worker.js` is changed, as noted in the file), and the fonts Space Grotesk, Caveat, Dancing Script, Great Vibes and Liberation Sans (SIL Open Font License). Licenses are in the `licenses` folder. This project is not connected to Microsoft or Google.
