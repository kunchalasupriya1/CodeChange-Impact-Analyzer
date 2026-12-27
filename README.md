# CodeScope — Code Change Impact Analyzer

**Understand what changed. Discover what might break.**

CodeScope is a lightweight, browser-based developer tool that compares two versions of source code, highlights line-level additions and removals, detects likely function changes, and identifies possible impact areas by finding references to changed functions.

## Features

- Compare previous and updated code versions.
- Detect added and removed lines using a longest-common-subsequence (LCS) diff.
- Detect added, removed, and modified function declarations for supported syntax patterns.
- Find possible direct references to changed functions.
- Display a compact change summary.
- Export an analysis report as a text file.
- Runs locally in the browser; no account, backend, API key, or data upload required.
- Responsive dark dashboard.

## Technology

- HTML5
- CSS3
- Vanilla JavaScript

## Run locally

1. Download or clone this repository.
2. Open the project folder in Visual Studio Code.
3. Open `index.html` in your browser, or use the **Live Server** extension in VS Code.
4. Select **Load sample** to populate example code.
5. Select **Analyze changes** to view the results.

No build step or package installation is required.

## How the analysis works

1. **Line comparison:** an LCS-based algorithm compares normalized lines to classify additions, removals, and unchanged lines.
2. **Function detection:** language-specific regular expressions identify common function declaration patterns.
3. **Change classification:** function names are compared across versions, and same-name function blocks are checked for differences.
4. **Impact hints:** the analyzer searches detected function bodies for direct calls to changed function names.
5. **Report export:** the summary can be downloaded as a plain-text report.

## Limitations

This is a learning-focused static-analysis prototype, not a replacement for a compiler, language server, AST parser, or full dependency graph.

- Function detection supports common declaration patterns and may miss complex syntax, overloads, decorators, nested constructs, or unusual formatting.
- Impact detection is heuristic and may produce false positives or miss indirect dependencies.
- The line diff is designed for small and medium code samples; very large inputs may be slow.
- Always review changes and run automated tests before merging code.

## Project structure

```text
CodeChange-Impact-Analyzer/
├── index.html
├── style.css
├── script.js
├── README.md
└── assets/
```

## Future improvements

- Add syntax-aware parsing with language-specific AST tools.
- Add side-by-side highlighted diff with line numbers.
- Support file upload and multiple-file comparison.
- Detect imports and cross-file dependencies.
- Add downloadable HTML or JSON reports.
- Add automated test suggestions.

## Author

Built as a portfolio project to explore code comparison, lightweight static analysis, and developer productivity tooling.
