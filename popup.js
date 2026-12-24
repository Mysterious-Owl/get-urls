const $ = (id) => document.getElementById(id);

const SCOPE_LABELS = {
  active: "Active tab of every window",
  current: "All tabs in current window",
  normal: "All normal windows",
  incognito: "Incognito windows only",
  all: "All windows in this profile (normal + incognito)",
};
const EXT = { txt: "txt", md: "md", csv: "csv", json: "json", html: "html" };
const MIME = {
  txt: "text/plain", md: "text/markdown", csv: "text/csv",
  json: "application/json", html: "text/html",
};

let filenameEdited = false;
let current = { content: "", count: 0 };

// ---------- helpers ----------
const pad = (n) => String(n).padStart(2, "0");
function stamp(d, forFile) {
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = forFile
    ? `${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`
    : `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return forFile ? `${date}_${time}` : `${date} ${time}`;
}
// Remove characters Windows / Chrome downloads reject.
const safeName = (s) => s.replace(/[<>:"/\\|?*\x00-\x1f~]/g, "_").replace(/^[.\s]+|[.\s]+$/g, "").trim();
const safeFolder = (s) =>
  s.split(/[\\/]+/).map(safeName).filter((p) => p && p !== "..").join("/");

const profileName = () => $("profile").value.trim() || "Profile";
const scope = () => document.querySelector('input[name="scope"]:checked').value;
const fmt = () => $("format").value;

function defaultFilename() {
  return `${stamp(new Date(), true)} - ${safeName(profileName()) || "Profile"}.${EXT[fmt()]}`;
}

const isInternal = (url) =>
  /^(chrome|chrome-extension|edge|about|devtools|chrome-untrusted|view-source):/i.test(url || "");

// ---------- collect tabs ----------
async function collect() {
  const sc = scope();
  const currentWin = await chrome.windows.getCurrent();
  let windows = await chrome.windows.getAll({ populate: true, windowTypes: ["normal", "popup", "app"] });

  if (sc === "current") windows = windows.filter((w) => w.id === currentWin.id);
  if (sc === "normal") windows = windows.filter((w) => !w.incognito);
  if (sc === "incognito") windows = windows.filter((w) => w.incognito);

  const skip = $("skipInternal").checked;
  let n = 0;
  const result = windows.map((w) => {
    let tabs = w.tabs || [];
    if (sc === "active") tabs = tabs.filter((t) => t.active);
    tabs = tabs
      .map((t) => ({
        title: t.title || "",
        url: t.url || t.pendingUrl || "",
        active: !!t.active,
        pinned: !!t.pinned,
      }))
      .filter((t) => t.url && !(skip && isInternal(t.url)));
    n++;
    return {
      index: n,
      incognito: w.incognito,
      current: w.id === currentWin.id,
      focused: w.focused,
      tabs,
    };
  }).filter((w) => w.tabs.length);

  // Renumber after filtering so numbering has no gaps.
  result.forEach((w, i) => (w.index = i + 1));
  return result;
}

// ---------- formatters ----------
function winHeading(w) {
  const bits = [w.incognito ? "incognito" : "normal", `${w.tabs.length} tab${w.tabs.length === 1 ? "" : "s"}`];
  if (w.current) bits.push("current");
  return `Window ${w.index} (${bits.join(", ")})`;
}

function build(windows, meta) {
  const total = windows.reduce((s, w) => s + w.tabs.length, 0);
  const header = [
    `Exported: ${meta.when}`,
    `Profile:  ${meta.profile}`,
    `Scope:    ${meta.scopeLabel}`,
    `Windows:  ${windows.length}   Tabs: ${total}`,
  ];

  switch (fmt()) {
    case "txt": {
      const out = [...header, ""];
      for (const w of windows) {
        out.push(`=== ${winHeading(w)} ===`, "");
        for (const t of w.tabs) out.push(t.title || "(no title)", t.url, "");
      }
      return { content: out.join("\r\n"), total };
    }
    case "md": {
      const esc = (s) => s.replace(/([\[\]\\])/g, "\\$1");
      const out = [`# Tabs — ${meta.profile} — ${meta.when}`, "", `_${meta.scopeLabel} · ${windows.length} windows · ${total} tabs_`, ""];
      for (const w of windows) {
        out.push(`## ${winHeading(w)}`, "");
        for (const t of w.tabs) out.push(`- [${esc(t.title || t.url)}](<${t.url}>)`);
        out.push("");
      }
      return { content: out.join("\n"), total };
    }
    case "csv": {
      const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
      const out = [["Window", "Incognito", "Active", "Pinned", "Title", "URL"].join(",")];
      for (const w of windows)
        for (const t of w.tabs)
          out.push([w.index, w.incognito, t.active, t.pinned, q(t.title), q(t.url)].join(","));
      // BOM so Excel opens UTF-8 titles correctly.
      return { content: "﻿" + out.join("\r\n"), total };
    }
    case "json": {
      const obj = {
        exported: meta.when, profile: meta.profile, scope: meta.scopeLabel,
        windowCount: windows.length, tabCount: total,
        windows: windows.map((w) => ({
          window: w.index, incognito: w.incognito, current: w.current, tabs: w.tabs,
        })),
      };
      return { content: JSON.stringify(obj, null, 2), total };
    }
    case "html": {
      // Netscape bookmark format: can be imported via chrome://bookmarks → Import.
      const h = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      const out = [
        "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
        '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
        `<TITLE>Tabs - ${h(meta.profile)} - ${h(meta.when)}</TITLE>`,
        `<H1>Tabs - ${h(meta.profile)} - ${h(meta.when)}</H1>`,
        "<DL><p>",
        `  <DT><H3>Tabs - ${h(meta.profile)} - ${h(meta.when)}</H3>`,
        "  <DL><p>",
      ];
      for (const w of windows) {
        out.push(`    <DT><H3>${h(winHeading(w))}</H3>`, "    <DL><p>");
        for (const t of w.tabs) out.push(`      <DT><A HREF="${h(t.url)}">${h(t.title || t.url)}</A>`);
        out.push("    </DL><p>");
      }
      out.push("  </DL><p>", "</DL><p>");
      return { content: out.join("\n"), total };
    }
  }
}

// ---------- UI ----------
async function refresh() {
  const windows = await collect();
  const meta = {
    when: stamp(new Date(), false),
    profile: profileName(),
    scopeLabel: SCOPE_LABELS[scope()],
  };
  const { content, total } = build(windows, meta);
  current = { content, count: total };

  $("preview").value = content.replace(/^﻿/, "");
  $("summary").textContent = `${windows.length} window${windows.length === 1 ? "" : "s"}, ${total} tab${total === 1 ? "" : "s"}`;
  $("save").disabled = $("copy").disabled = total === 0;

  if (!filenameEdited) $("filename").value = defaultFilename();
  else {
    // Keep the user's name but follow the selected format's extension.
    $("filename").value = $("filename").value.replace(/\.(txt|md|csv|json|html)$/i, "") + "." + EXT[fmt()];
  }
}

function saveSettings() {
  chrome.storage.local.set({
    profile: $("profile").value.trim(),
    format: fmt(),
    scope: scope(),
    folder: $("folder").value.trim(),
    saveAs: $("saveAs").checked,
    skipInternal: $("skipInternal").checked,
  });
}

function setStatus(msg, isError) {
  $("status").textContent = msg;
  $("status").style.color = isError ? "#d93025" : "";
}

async function init() {
  const s = await chrome.storage.local.get({
    profile: "", format: "txt", scope: "current", folder: "", saveAs: true, skipInternal: false,
  });
  $("profile").value = s.profile;
  $("format").value = s.format;
  $("folder").value = s.folder;
  $("saveAs").checked = s.saveAs;
  $("skipInternal").checked = s.skipInternal;
  const radio = document.querySelector(`input[name="scope"][value="${s.scope}"]`);
  if (radio) radio.checked = true;

  const incogAllowed = await chrome.extension.isAllowedIncognitoAccess();
  const updateNote = () => {
    $("incogNote").hidden = incogAllowed || !["incognito", "all", "active"].includes(scope());
  };
  updateNote();

  document.querySelectorAll('input[name="scope"]').forEach((r) =>
    r.addEventListener("change", () => { updateNote(); saveSettings(); refresh(); })
  );
  ["format", "skipInternal"].forEach((id) =>
    $(id).addEventListener("change", () => { saveSettings(); refresh(); })
  );
  $("profile").addEventListener("input", () => { saveSettings(); refresh(); });
  ["folder", "saveAs"].forEach((id) => $(id).addEventListener("change", saveSettings));
  $("filename").addEventListener("input", () => (filenameEdited = $("filename").value.trim() !== ""));

  $("copy").addEventListener("click", async () => {
    await navigator.clipboard.writeText(current.content.replace(/^﻿/, ""));
    setStatus(`Copied ${current.count} tabs to clipboard.`);
  });

  $("save").addEventListener("click", async () => {
    let name = safeName($("filename").value) || defaultFilename();
    if (!/\.\w+$/.test(name)) name += "." + EXT[fmt()];
    const folder = safeFolder($("folder").value);
    const filename = folder ? `${folder}/${name}` : name;

    setStatus("Saving…");
    const res = await chrome.runtime.sendMessage({
      type: "download", content: current.content, mime: MIME[fmt()],
      filename, saveAs: $("saveAs").checked,
    });
    if (res?.ok) setStatus(`Saved ${current.count} tabs → ${filename}`);
    else setStatus(`Save failed: ${res?.error || "unknown error"}`, true);
  });

  refresh();
}

init();
