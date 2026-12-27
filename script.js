const oldCode = document.getElementById("oldCode");
const newCode = document.getElementById("newCode");
const languageSelect = document.getElementById("languageSelect");
const analyzeBtn = document.getElementById("analyzeBtn");
const sampleBtn = document.getElementById("sampleBtn");
const downloadBtn = document.getElementById("downloadBtn");

const sampleOld = `function calculateTotal(price, quantity) {
    return price * quantity;
}

function generateInvoice(price, quantity) {
    return calculateTotal(price, quantity);
}

function showMessage() {
    console.log("Invoice ready");
}`;
const sampleNew = `function calculateTotal(price, quantity, tax) {
    return (price * quantity) + tax;
}

function generateInvoice(price, quantity) {
    return calculateTotal(price, quantity, 10);
}

function applyDiscount(total) {
    return total * 0.9;
}

function showMessage() {
    console.log("Invoice generated");
}`;

let latestReport = "";

function lineCount(value) {
  return value.length ? value.split("\n").length : 0;
}

function updateEditorMeta() {
  [["old", oldCode], ["new", newCode]].forEach(([prefix, editor]) => {
    const count = lineCount(editor.value);
    document.getElementById(`${prefix}LineCount`).textContent = `${count} ${count === 1 ? "line" : "lines"}`;
    const gutter = document.getElementById(`${prefix}Gutter`);
    gutter.textContent = count ? Array.from({ length: count }, (_, i) => i + 1).join("\n") : "1";
    editor.scrollTop = editor.scrollTop;
  });
}

function normalizeLine(line) {
  return line.trim().replace(/\s+/g, " ");
}

// LCS-based line diff. This is suitable for small/medium pasted code samples.
function compareLines(oldText, newText) {
  const a = oldText.split("\n");
  const b = newText.split("\n");
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp = Array.from({ length: rows }, () => new Uint16Array(cols));

  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = normalizeLine(a[i]) === normalizeLine(b[j])
        ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result = [];
  let i = 0, j = 0, added = 0, removed = 0;
  while (i < a.length && j < b.length) {
    if (normalizeLine(a[i]) === normalizeLine(b[j])) {
      result.push({ type: "same", text: a[i] }); i++; j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: "removed", text: a[i] }); removed++; i++;
    } else {
      result.push({ type: "added", text: b[j] }); added++; j++;
    }
  }
  while (i < a.length) { result.push({ type: "removed", text: a[i++] }); removed++; }
  while (j < b.length) { result.push({ type: "added", text: b[j++] }); added++; }
  return { lines: result, added, removed };
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function extractFunctions(code, language) {
  const found = [];
  const patterns = {
    javascript: /\b(?:function\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>|([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{)/g,
    python: /^\s*def\s+([A-Za-z_]\w*)\s*\(/gm,
    java: /\b(?:public|private|protected|static|final|synchronized|\s)+[\w<>\[\], ?]+\s+([A-Za-z_]\w*)\s*\([^;]*\)\s*\{/g,
    generic: /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g
  };
  const regex = patterns[language] || patterns.generic;
  let match;
  while ((match = regex.exec(code)) !== null) {
    const name = match[1] || match[2] || match[3];
    if (name && !["if", "for", "while", "switch", "catch"].includes(name)) {
      if (!found.some(item => item.name === name)) found.push({ name, index: match.index });
    }
    if (match[0].length === 0) regex.lastIndex++;
  }
  return found;
}

function analyzeFunctions(oldText, newText, language) {
  const oldFunctions = extractFunctions(oldText, language);
  const newFunctions = extractFunctions(newText, language);
  const oldNames = new Set(oldFunctions.map(fn => fn.name));
  const newNames = new Set(newFunctions.map(fn => fn.name));
  const added = newFunctions.filter(fn => !oldNames.has(fn.name));
  const removed = oldFunctions.filter(fn => !newNames.has(fn.name));
  const modified = [];

  // A same-name function is considered changed when its extracted source block differs.
  const oldLines = oldText.split("\n");
  const newLines = newText.split("\n");
  const getBlock = (lines, fn) => {
    const start = lines.findIndex(line => line.includes(fn.name));
    if (start < 0) return "";
    let depth = 0, started = false, block = [];
    for (let i = start; i < lines.length; i++) {
      block.push(lines[i]);
      for (const ch of lines[i]) {
        if (ch === "{") { depth++; started = true; }
        if (ch === "}") depth--;
      }
      if (language === "python") {
        if (i > start && lines[i].trim() && !/^\s/.test(lines[i])) break;
        if (i > start && !lines[i].trim()) break;
      } else if (started && depth <= 0) break;
      if (i - start > 100) break;
    }
    return block.join("\n").trim();
  };

  oldFunctions.filter(fn => newNames.has(fn.name)).forEach(fn => {
    const next = newFunctions.find(item => item.name === fn.name);
    if (getBlock(oldLines, fn) !== getBlock(newLines, next)) modified.push(fn);
  });
  return { added, removed, modified, oldFunctions, newFunctions };
}

function findImpacts(changedNames, newText, oldText) {
  const allText = `${newText}\n${oldText}`;
  const newFunctions = extractFunctions(newText, languageSelect.value);
  const impacts = [];
  changedNames.forEach(name => {
    newFunctions.forEach(fn => {
      if (fn.name === name) return;
      const bodyStart = fn.index;
      const bodyEnd = newText.indexOf("\n}", bodyStart);
      const body = newText.slice(bodyStart, bodyEnd < 0 ? newText.length : bodyEnd + 2);
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\s*\\(`).test(body)) {
        impacts.push({ functionName: fn.name, changedName: name });
      }
    });
  });
  return impacts;
}

function renderFunctionResults(data) {
  const container = document.getElementById("functionResults");
  const items = [
    ...data.added.map(fn => ({ name: fn.name, type: "Added", cls: "badge-added", detail: "New function in the updated version." })),
    ...data.removed.map(fn => ({ name: fn.name, type: "Removed", cls: "badge-removed", detail: "Function no longer appears in the updated version." })),
    ...data.modified.map(fn => ({ name: fn.name, type: "Modified", cls: "badge-modified", detail: "Function body or signature appears to have changed." }))
  ];
  document.getElementById("functionPill").textContent = `${items.length} detected`;
  container.innerHTML = items.length ? items.map(item =>
    `<div class="result-item"><div><strong>${escapeHtml(item.name)}()</strong><small>${item.detail}</small></div><span class="item-badge ${item.cls}">${item.type}</span></div>`
  ).join("") : '<p class="muted">No function changes detected.</p>';
}

function renderImpactResults(impacts) {
  const container = document.getElementById("impactResults");
  document.getElementById("impactPill").textContent = `${impacts.length} found`;
  container.innerHTML = impacts.length ? impacts.map(item =>
    `<div class="result-item"><div><strong>${escapeHtml(item.functionName)}()</strong><small>References changed function <b>${escapeHtml(item.changedName)}()</b>.</small></div><span class="item-badge badge-impact">Review</span></div>`
  ).join("") : '<p class="muted">No direct references to changed functions were detected.</p>';
}

function renderDiff(diff) {
  const container = document.getElementById("diffResults");
  const changes = diff.lines.filter(line => line.type !== "same").length;
  document.getElementById("diffPill").textContent = `${changes} changes`;
  container.innerHTML = diff.lines.map(line => {
    const sign = line.type === "added" ? "+" : line.type === "removed" ? "−" : " ";
    return `<div class="diff-line diff-${line.type}"><span class="sign">${sign}</span><span>${escapeHtml(line.text) || "&nbsp;"}</span></div>`;
  }).join("");
}

function analyze() {
  const oldText = oldCode.value;
  const newText = newCode.value;
  if (!oldText.trim() || !newText.trim()) {
    alert("Please enter both the previous and updated code before analyzing.");
    return;
  }
  if (oldText.length + newText.length > 200000) {
    alert("This demo supports up to 200,000 combined characters. Try a smaller code sample.");
    return;
  }

  const diff = compareLines(oldText, newText);
  const functions = analyzeFunctions(oldText, newText, languageSelect.value);
  const changedNames = [...functions.added, ...functions.removed, ...functions.modified].map(fn => fn.name);
  const impacts = findImpacts(changedNames, newText, oldText);

  document.getElementById("addedCount").textContent = diff.added;
  document.getElementById("removedCount").textContent = diff.removed;
  document.getElementById("changedCount").textContent = functions.added.length + functions.removed.length + functions.modified.length;
  document.getElementById("impactCount").textContent = impacts.length;
  renderFunctionResults(functions);
  renderImpactResults(impacts);
  renderDiff(diff);

  document.getElementById("emptyState").classList.add("hidden");
  document.getElementById("resultsContent").classList.remove("hidden");
  document.getElementById("resultSubtitle").textContent = `Analysis completed for ${languageSelect.options[languageSelect.selectedIndex].text}.`;
  downloadBtn.disabled = false;

  latestReport = [
    "CODESCOPE — CODE CHANGE IMPACT REPORT",
    `Generated: ${new Date().toLocaleString()}`,
    `Language: ${languageSelect.value}`,
    "",
    `Added lines: ${diff.added}`,
    `Removed lines: ${diff.removed}`,
    `Changed functions: ${functions.added.length + functions.removed.length + functions.modified.length}`,
    `Potential impacts: ${impacts.length}`,
    "",
    "FUNCTION CHANGES",
    ...[
      ...functions.added.map(fn => `ADDED: ${fn.name}()`),
      ...functions.removed.map(fn => `REMOVED: ${fn.name}()`),
      ...functions.modified.map(fn => `MODIFIED: ${fn.name}()`)
    ],
    "",
    "POTENTIAL IMPACTS",
    ...impacts.map(item => `${item.functionName}() references ${item.changedName}()`),
    "",
    "Note: This report is based on heuristic text analysis, not full compiler-level dependency analysis."
  ].join("\n");
  document.getElementById("resultsSection").scrollIntoView({ behavior: "smooth", block: "start" });
}

function loadSample() {
  oldCode.value = sampleOld;
  newCode.value = sampleNew;
  languageSelect.value = "javascript";
  updateEditorMeta();
  analyze();
}

oldCode.addEventListener("input", updateEditorMeta);
newCode.addEventListener("input", updateEditorMeta);
oldCode.addEventListener("scroll", () => { document.getElementById("oldGutter").scrollTop = oldCode.scrollTop; });
newCode.addEventListener("scroll", () => { document.getElementById("newGutter").scrollTop = newCode.scrollTop; });
analyzeBtn.addEventListener("click", analyze);
sampleBtn.addEventListener("click", loadSample);
document.getElementById("clearOldBtn").addEventListener("click", () => { oldCode.value = ""; updateEditorMeta(); });
document.getElementById("clearNewBtn").addEventListener("click", () => { newCode.value = ""; updateEditorMeta(); });
downloadBtn.addEventListener("click", () => {
  if (!latestReport) return;
  const blob = new Blob([latestReport], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "codescope-analysis-report.txt";
  anchor.click();
  URL.revokeObjectURL(url);
});

updateEditorMeta();
