const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const folderPath = process.argv[2]; // Get folder path from GUI (via command line args)

if (!folderPath || !fs.existsSync(folderPath)) {
  console.error("❌ ERROR: Folder path is invalid or not provided.");
  process.exit(1);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getBaseNameWithoutExtension(fileName) {
  return path.parse(fileName).name;
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: puppeteer.executablePath(), // Use Puppeteer's Chromium
    headless: false,
  });

  const page = await browser.newPage();
  await page.goto("https://www.eprocure.gov.bd/Index.jsp", {
    waitUntil: "networkidle2",
  });

  console.log(
    "⏳ Please login and navigate to desired page within 45 seconds..."
  );
  await sleep(45000); // Wait for manual login

  const files = fs
    .readdirSync(folderPath)
    .filter((f) => fs.statSync(path.join(folderPath, f)).isFile());

  for (const file of files) {
    const filePath = path.join(folderPath, file);
    const baseName = getBaseNameWithoutExtension(file);

    console.log(`📤 Uploading file: ${file}`);

    try {
      const [fileChooser] = await Promise.all([
        page.waitForFileChooser(),
        page.click("#fileUpload"), // Replace with actual file upload button
      ]);
      await fileChooser.accept([filePath]);

      await page.waitForSelector("#txtDescription");
      await page.evaluate((text) => {
        const input = document.querySelector("#txtDescription");
        if (input) input.value = text;
      }, baseName);

      await page.click("#button"); // Replace with actual submit button

      await page.waitForFunction(
        (filename) => document.body.innerText.includes(filename),
        { timeout: 60000 },
        file
      );

      console.log("✅ Successfully uploaded:", file);
      await sleep(2000); // 2-second break
    } catch (err) {
      console.error("❌ Upload failed for file:", file, err.message);
    }
  }

  console.log("✅ All files processed. Browser stays open.");
  await new Promise(() => {}); // Keep open for review
})();
