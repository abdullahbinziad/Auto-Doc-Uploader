"use strict";

const EGP_URLS = ["https://www.eprocure.gov.bd/*", "https://eprocure.gov.bd/*"];
const EGP_HOME = "https://www.eprocure.gov.bd/Index.jsp";

// Same fields the old Puppeteer script used.
const DEFAULTS = {
  selFile: "#fileUpload",
  selDesc: "#txtDescription",
  selSubmit: "#button",
  pause: 2,
  timeout: 60,
};

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let settings = { ...DEFAULTS };
let files = []; // { file: File, status: "pending" | "uploading" | "done" | "failed" }
let running = false;
let stopRequested = false;

// ---------- log ----------
function log(msg) {
  const time = new Date().toLocaleTimeString();
  $("log").textContent += `[${time}] ${msg}\n`;
  $("log").scrollTop = $("log").scrollHeight;
}

// ---------- settings ----------
async function loadSettings() {
  const stored = await chrome.storage.local.get("settings");
  settings = { ...DEFAULTS, ...(stored.settings || {}) };
  for (const key of Object.keys(DEFAULTS)) $(key).value = settings[key];
}

async function saveSettings() {
  for (const key of Object.keys(DEFAULTS)) {
    const v = $(key).value.trim();
    settings[key] = typeof DEFAULTS[key] === "number" ? Number(v) || DEFAULTS[key] : v || DEFAULTS[key];
  }
  await chrome.storage.local.set({ settings });
  log("Settings saved.");
}

async function resetSettings() {
  await chrome.storage.local.remove("settings");
  await loadSettings();
  log("Settings reset to default.");
}

// ---------- e-GP tab picker ----------
async function refreshTabs() {
  const select = $("tab");
  const previous = select.value;
  const tabs = await chrome.tabs.query({ url: EGP_URLS });
  const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  select.innerHTML = "";
  if (!tabs.length) {
    const opt = new Option("No e-GP tab open", "");
    select.add(opt);
  }
  for (const t of tabs) {
    const label = (t.title || t.url || "e-GP").slice(0, 60);
    select.add(new Option(label, String(t.id)));
  }
  if (tabs.some((t) => String(t.id) === previous)) select.value = previous;
  else if (active && tabs.some((t) => t.id === active.id)) select.value = String(active.id);
  updateButtons();
}

// ---------- file selection ----------
function naturalSort(a, b) {
  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
}

function setFiles(fileList, fromFolder) {
  if (running) return;
  let picked = Array.from(fileList);
  if (fromFolder) {
    // Only files directly in the chosen folder, like the old app did.
    picked = picked.filter((f) => (f.webkitRelativePath || f.name).split("/").length <= 2);
  }
  picked = picked.filter((f) => !f.name.startsWith(".") && f.name !== "desktop.ini" && f.name !== "Thumbs.db");
  picked.sort(naturalSort);
  files = picked.map((file) => ({ file, status: "pending" }));
  renderFiles();
  if (files.length) {
    const folder = fromFolder && picked[0].webkitRelativePath ? picked[0].webkitRelativePath.split("/")[0] : null;
    log(`${files.length} file(s) chosen${folder ? ` from folder "${folder}"` : ""}.`);
  }
}

function renderFiles() {
  const list = $("fileList");
  list.innerHTML = "";
  for (const item of files) {
    const li = document.createElement("li");
    li.textContent = item.file.name;
    li.dataset.status = item.status;
    item.el = li;
    list.appendChild(li);
  }
  renderSummary();
}

function renderSummary() {
  if (!files.length) {
    $("summary").textContent = "No files chosen.";
  } else {
    const done = files.filter((f) => f.status === "done").length;
    const failed = files.filter((f) => f.status === "failed").length;
    const mb = files.reduce((s, f) => s + f.file.size, 0) / 1048576;
    let text = `${files.length} file(s), ${mb.toFixed(1)} MB`;
    if (done || failed) text += ` · ${done} uploaded · ${failed} failed`;
    $("summary").textContent = text;
  }
  updateButtons();
}

function setStatus(item, status) {
  item.status = status;
  if (item.el) {
    item.el.dataset.status = status;
    if (status === "uploading") item.el.scrollIntoView({ block: "nearest" });
  }
  renderSummary();
}

function updateButtons() {
  const hasTab = Boolean($("tab").value);
  $("start").disabled = running || !hasTab || !files.some((f) => f.status === "pending");
  $("stop").hidden = !running;
  $("retry").hidden = running || !files.some((f) => f.status === "failed");
  $("folderInput").disabled = running;
  $("filesInput").disabled = running;
}

// ---------- functions that run inside the e-GP page ----------
// These are serialized by chrome.scripting, so they must not use anything from this file.

function pageCountText(text) {
  const body = document.body ? document.body.innerText : "";
  if (!text) return 0;
  return body.split(text).length - 1;
}

function pageHasSelector(selector) {
  try {
    return Boolean(document.querySelector(selector));
  } catch (e) {
    return false;
  }
}

async function pageUpload(job) {
  const wait = async (fn, ms) => {
    const end = Date.now() + ms;
    for (;;) {
      const v = fn();
      if (v) return v;
      if (Date.now() > end) return null;
      await new Promise((r) => setTimeout(r, 200));
    }
  };
  const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));

  let target;
  try {
    target = document.querySelector(job.selFile);
  } catch (e) {
    return { found: false, error: "Invalid file field selector" };
  }
  if (!target) return { found: false };

  let input = target.matches('input[type="file"]')
    ? target
    : target.querySelector('input[type="file"]') ||
      (target.form && target.form.querySelector('input[type="file"]')) ||
      document.querySelector('input[type="file"]');
  if (!input) return { found: true, error: "No file input found on the page" };

  // Rebuild the file from the bytes the side panel sent.
  const bin = atob(job.b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const file = new File([bytes], job.name, { type: job.type || "application/octet-stream", lastModified: job.lastModified });
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  fire(input, "input");
  fire(input, "change");

  // The description box can appear only after a file is chosen.
  const desc = await wait(() => document.querySelector(job.selDesc), 10000);
  if (!desc) return { found: true, error: `Description field "${job.selDesc}" not found` };
  desc.focus();
  desc.value = job.description;
  fire(desc, "input");
  fire(desc, "change");
  desc.blur();

  const button = document.querySelector(job.selSubmit);
  if (!button) return { found: true, error: `Upload button "${job.selSubmit}" not found` };

  // Click after returning, so a page reload doesn't cut off this result.
  setTimeout(() => button.click(), 100);
  return { found: true, ok: true };
}

// ---------- talking to the tab ----------
async function runInTab(tabId, func, args) {
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func,
    args,
  });
  return results.filter((r) => r && r.result !== undefined && r.result !== null);
}

async function countInTab(tabId, text) {
  const results = await runInTab(tabId, pageCountText, [text]);
  return results.reduce((s, r) => s + (r.result || 0), 0);
}

async function waitForTabReady(tabId, selector, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (stopRequested) return false;
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status === "complete") {
        const results = await runInTab(tabId, pageHasSelector, [selector]);
        if (results.some((r) => r.result === true)) return true;
      }
    } catch (e) {
      // Page is navigating; try again.
    }
    await sleep(500);
  }
  return false;
}

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function baseName(name) {
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(0, i) : name;
}

async function uploadOne(tabId, item) {
  const { file } = item;
  const timeoutMs = settings.timeout * 1000;

  const ready = await waitForTabReady(tabId, settings.selFile, 30000);
  if (!ready) {
    if (stopRequested) throw new Error("Stopped");
    const err = new Error(`Upload field "${settings.selFile}" not found. Are you on the e-GP upload page?`);
    err.fatal = true;
    throw err;
  }

  // Count how often the file name is already shown, so an older upload with the same name isn't mistaken for success.
  const before = await countInTab(tabId, file.name);

  const job = {
    name: file.name,
    type: file.type,
    lastModified: file.lastModified,
    b64: await readAsBase64(file),
    description: baseName(file.name),
    selFile: settings.selFile,
    selDesc: settings.selDesc,
    selSubmit: settings.selSubmit,
  };
  const results = await runInTab(tabId, pageUpload, [job]);
  const hit = results.find((r) => r.result.found);
  if (!hit) throw new Error(`Upload field "${settings.selFile}" not found.`);
  if (hit.result.error) throw new Error(hit.result.error);

  // Wait until e-GP shows the file name once more than before.
  const end = Date.now() + timeoutMs;
  await sleep(1500);
  while (Date.now() < end) {
    if (stopRequested) throw new Error("Stopped");
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status === "complete" && (await countInTab(tabId, file.name)) > before) return;
    } catch (e) {
      // Page is reloading after the upload; keep waiting.
    }
    await sleep(1000);
  }
  throw new Error(`e-GP did not show "${file.name}" within ${settings.timeout}s.`);
}

async function start() {
  const tabId = Number($("tab").value);
  if (!tabId) return;
  const queue = files.filter((f) => f.status === "pending");
  if (!queue.length) return;

  running = true;
  stopRequested = false;
  updateButtons();
  log(`Starting upload of ${queue.length} file(s).`);

  let ok = 0;
  let failed = 0;
  for (const item of queue) {
    if (stopRequested) break;
    setStatus(item, "uploading");
    log(`📤 Uploading: ${item.file.name}`);
    try {
      await uploadOne(tabId, item);
      setStatus(item, "done");
      ok++;
      log(`✅ Uploaded: ${item.file.name}`);
    } catch (err) {
      if (stopRequested) {
        setStatus(item, "pending");
        break;
      }
      setStatus(item, "failed");
      failed++;
      log(`❌ Failed: ${item.file.name} (${err.message})`);
      if (err.fatal) {
        log("⏸ Paused. Open the upload page in the e-GP tab, then press Retry failed.");
        for (const rest of queue) if (rest.status === "pending") setStatus(rest, "failed");
        break;
      }
    }
    if (!stopRequested) await sleep(settings.pause * 1000);
  }

  running = false;
  ok = queue.filter((f) => f.status === "done").length;
  failed = queue.filter((f) => f.status === "failed").length;
  log(stopRequested ? `⏹ Stopped. ${ok} uploaded, ${failed} failed.` : `🏁 Finished. ${ok} uploaded, ${failed} failed.`);
  stopRequested = false;
  updateButtons();
}

function retryFailed() {
  for (const item of files) if (item.status === "failed") setStatus(item, "pending");
  start();
}

// ---------- wiring ----------
$("folderInput").addEventListener("change", (e) => setFiles(e.target.files, true));
$("filesInput").addEventListener("change", (e) => setFiles(e.target.files, false));
$("start").addEventListener("click", start);
$("stop").addEventListener("click", () => {
  stopRequested = true;
  log("Stopping after the current step…");
});
$("retry").addEventListener("click", retryFailed);
$("tab").addEventListener("change", updateButtons);
$("openEgp").addEventListener("click", async () => {
  const tab = await chrome.tabs.create({ url: EGP_HOME });
  await refreshTabs();
  $("tab").value = String(tab.id);
  updateButtons();
});
$("saveSettings").addEventListener("click", saveSettings);
$("resetSettings").addEventListener("click", resetSettings);

chrome.tabs.onUpdated.addListener((id, info) => {
  if (info.title || info.url || info.status === "complete") refreshTabs();
});
chrome.tabs.onRemoved.addListener(refreshTabs);
chrome.tabs.onActivated.addListener(refreshTabs);

window.addEventListener("beforeunload", (e) => {
  if (running) e.preventDefault();
});

loadSettings().then(refreshTabs);
log("Ready. Log in to e-GP, open the upload page, choose your files, then press Start upload.");
