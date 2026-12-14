# 📤 Auto Doc Uploader (Chrome / Edge extension)

Upload a whole folder of documents to [eProcure.gov.bd](https://www.eprocure.gov.bd) (Bangladesh e-GP) in one go. Each file's name (without the extension) is filled in as its description.

Version 2 is a browser extension. It runs inside the user's own Chrome or Microsoft Edge, so **Node.js, Puppeteer, Chromium or an installer are not needed any more**.

> Developed by [Flex Softr](https://www.flexsoftr.com)

---

## ইনস্টল (বাংলা)

1. `auto-doc-uploader-extension.zip` ফাইলটা আনজিপ করুন (অথবা এই রিপোর `extension` ফোল্ডারটা নিন)। ফোল্ডারটা এমন জায়গায় রাখুন যেখান থেকে মুছে যাবে না।
2. Chrome এ `chrome://extensions` খুলুন (Edge এ `edge://extensions`)।
3. উপরে ডান দিকে (Edge এ বাম দিকে) **Developer mode** চালু করুন।
4. **Load unpacked** চাপুন এবং আনজিপ করা `extension` ফোল্ডারটা বেছে নিন।
5. টুলবারের পাজল আইকন থেকে **Auto Doc Uploader** পিন করে রাখুন।

Chrome Web Store এ পাবলিশ করা হলে শুধু "Add to Chrome" চাপলেই হবে, Developer mode লাগবে না।

## ব্যবহার (বাংলা)

1. e-GP তে লগইন করে যে পেজে ফাইল আপলোড করবেন সেখানে যান।
2. টুলবারে **Auto Doc Uploader** আইকনে ক্লিক করুন। পাশে একটা প্যানেল খুলবে।
3. **Choose folder** দিয়ে ফাইলের ফোল্ডারটা বেছে নিন (ব্রাউজার একবার জিজ্ঞেস করবে, Upload চাপুন)।
4. **Start upload** চাপুন। প্রতিটা ফাইল একটা একটা করে আপলোড হবে, লগে দেখা যাবে।
5. কোনো ফাইল ফেল করলে **Retry failed** চাপুন।

---

## Install (English)

1. Unzip `auto-doc-uploader-extension.zip` (or take the `extension` folder of this repo) and keep it somewhere permanent.
2. Open `chrome://extensions` (or `edge://extensions` in Edge).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and pick the `extension` folder.
5. Pin **Auto Doc Uploader** from the puzzle-piece menu.

## How it works

1. Log in to e-GP and open the page where documents are uploaded.
2. Click the toolbar icon to open the side panel.
3. Choose the folder (only files directly in it are used; sub-folders and hidden files are skipped) or pick files.
4. Press **Start upload**. For each file the extension:
   - puts the file into the upload field (`#fileUpload`),
   - fills the description (`#txtDescription`) with the file name without its extension,
   - clicks the upload button (`#button`),
   - waits until e-GP shows the file name on the page, then pauses 2 seconds and moves on.
5. Failed files can be retried. **Stop** ends the run after the current step.

If e-GP ever renames these fields, change the selectors under **Advanced settings** in the panel; no code change or reinstall is needed.

## Project structure

```
extension/
├── manifest.json     # Manifest V3, only has access to eprocure.gov.bd
├── background.js     # Opens the side panel from the toolbar icon
├── sidepanel.html    # The UI
├── sidepanel.css
├── sidepanel.js      # File picking, upload loop, page automation
└── icons/
```

Requirements: Chrome 116+ or Microsoft Edge 116+ on Windows, macOS or Linux.

To make a zip for the Chrome Web Store: zip the contents of the `extension` folder.

## Old desktop version (v1)

The original Electron + Puppeteer app (`main.js`, `automation.js`, `index.html`, `preload.js`) is still in the repo for reference. It needed Node.js 20 and a global Puppeteer install with its own Chromium on every computer, which is why it broke on new laptops. Use the extension instead.

---

👨‍💻 Abdullah Bin Ziad · 🌐 [Flex Softr](https://www.flexsoftr.com) · 📧 support@flexsoftr.com · 📱 +8801780667954
