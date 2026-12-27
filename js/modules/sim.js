/* SIM — bộ dựng mock-up Word / Excel / PowerPoint chân thực bằng HTML/CSS + state sống.
   Hỗ trợ: highlight tùy chọn (tắt được ở chế độ Tự tìm nút / Thi thật),
   Excel formula bar gõ công thức thật, Word ruler/status bar/editable, PowerPoint đa slide + trình chiếu thật. */
(function () {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const round2 = (n) => Math.round(n * 100) / 100;

  /* ---------- Safe Excel Formula Evaluator (no eval) ---------- */
  function evalFormula(raw, rows) {
    const input = String(raw ?? "").trim();
    if (!input) return { ok: false, error: "Ô công thức đang trống." };
    if (!input.startsWith("=")) return { ok: true, value: input, isText: true, fn: "TEXT" };
    const expr = input.slice(1).trim();

    const cellVal = (ref) => {
      const m = /^([A-E])([2-4])$/i.exec(ref.trim());
      if (!m) return NaN;
      const col = { A: 0, B: 1, C: 2, D: 3, E: 4 }[m[1].toUpperCase()];
      const row = Number(m[2]) - 2;
      const n = Number(rows[row]?.[col]);
      return Number.isFinite(n) ? n : NaN;
    };
    const expandRange = (spec) => {
      const out = [];
      for (const p of spec.split(",").map((x) => x.trim()).filter(Boolean)) {
        const rm = /^([A-E])([2-4]):([A-E])([2-4])$/i.exec(p);
        if (rm) {
          const c1 = "ABCDE".indexOf(rm[1].toUpperCase()), r1 = Number(rm[2]);
          const c2 = "ABCDE".indexOf(rm[3].toUpperCase()), r2 = Number(rm[4]);
          for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
            for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) out.push(cellVal("ABCDE"[c] + r));
          }
        } else out.push(cellVal(p));
      }
      return out.filter((v) => Number.isFinite(v));
    };

    const fnMatch = /^([A-Z]+)\((.*)\)$/i.exec(expr);
    if (fnMatch) {
      const fn = fnMatch[1].toUpperCase();
      const args = fnMatch[2].trim();
      if (["SUM", "AVERAGE", "MAX", "MIN", "COUNT"].includes(fn)) {
        const vals = expandRange(args);
        if (!vals.length) return { ok: false, error: `#VALUE! — Vùng "${args}" không hợp lệ (thử E2:E4).` };
        if (fn === "SUM") return { ok: true, value: round2(vals.reduce((a, b) => a + b, 0)), fn };
        if (fn === "AVERAGE") return { ok: true, value: round2(vals.reduce((a, b) => a + b, 0) / vals.length), fn };
        if (fn === "MAX") return { ok: true, value: Math.max(...vals), fn };
        if (fn === "MIN") return { ok: true, value: Math.min(...vals), fn };
        return { ok: true, value: vals.length, fn };
      }
      if (fn === "COUNTIF") {
        const cm = /^(.+?)\s*,\s*["']?\s*(>=|<=|>|<|=)\s*(-?\d+(?:\.\d+)?)\s*["']?$/.exec(args);
        if (!cm) return { ok: false, error: 'Cú pháp đúng: =COUNTIF(E2:E4, ">=8")' };
        const vals = expandRange(cm[1]);
        const op = cm[2], thr = Number(cm[3]);
        const cnt = vals.filter((v) => op === ">=" ? v >= thr : op === "<=" ? v <= thr : op === ">" ? v > thr : op === "<" ? v < thr : v === thr).length;
        return { ok: true, value: cnt, fn };
      }
      if (fn === "IF") {
        const im = /^([A-E][2-4])\s*(>=|<=|>|<|=)\s*(-?\d+(?:\.\d+)?)\s*,\s*["']([^"']*)["']\s*,\s*["']([^"']*)["']$/i.exec(args);
        if (!im) return { ok: false, error: 'Cú pháp đúng: =IF(E2>=5, "Đạt", "Học lại")' };
        const v = cellVal(im[1]);
        if (!Number.isFinite(v)) return { ok: false, error: `#VALUE! — Ô ${im[1]} không phải số.` };
        const op = im[2], thr = Number(im[3]);
        const pass = op === ">=" ? v >= thr : op === "<=" ? v <= thr : op === ">" ? v > thr : op === "<" ? v < thr : v === thr;
        return { ok: true, value: pass ? im[4] : im[5], fn };
      }
      return { ok: false, error: `#NAME? — Hàm ${fn} chưa hỗ trợ (thử SUM, AVERAGE, MAX, MIN, COUNT, COUNTIF, IF).` };
    }

    const replaced = expr.replace(/\b([A-E][2-4])\b/gi, (m) => {
      const v = cellVal(m);
      return Number.isFinite(v) ? String(v) : "NaN";
    });
    if (/[^0-9.+\-*/()\s]/.test(replaced) || replaced.includes("NaN")) {
      return { ok: false, error: "#ERROR! — Kiểm tra lại cú pháp (vd: =SUM(E2:E4) hoặc =C2*0.1+D2*0.3+E2*0.6)." };
    }
    try {
      const val = safeCalc(replaced);
      if (!Number.isFinite(val)) return { ok: false, error: "#DIV/0!" };
      return { ok: true, value: round2(val), fn: "EXPR" };
    } catch (e) {
      return { ok: false, error: "#ERROR! — Dấu ngoặc hoặc toán tử chưa đúng." };
    }
  }

  function safeCalc(expr) {
    const tokens = expr.match(/\d+(?:\.\d+)?|[+\-*/()]/g) || [];
    let i = 0;
    function parseExpr() {
      let v = parseTerm();
      while (tokens[i] === "+" || tokens[i] === "-") { const op = tokens[i++]; const r = parseTerm(); v = op === "+" ? v + r : v - r; }
      return v;
    }
    function parseTerm() {
      let v = parseFactor();
      while (tokens[i] === "*" || tokens[i] === "/") { const op = tokens[i++]; const r = parseFactor(); v = op === "*" ? v * r : v / r; }
      return v;
    }
    function parseFactor() {
      if (tokens[i] === "(") { i++; const v = parseExpr(); if (tokens[i] === ")") i++; return v; }
      if (tokens[i] === "-") { i++; return -parseFactor(); }
      const n = Number(tokens[i++]);
      if (!Number.isFinite(n)) throw new Error("bad");
      return n;
    }
    const res = parseExpr();
    if (i !== tokens.length) throw new Error("trailing");
    return res;
  }

  const RIBBONS = {
    Word: {
      color: "#2451d8",
      file: "BaoCao_ThucHanh_CSE122.docx — Microsoft Word",
      tabs: [["tab-file", "File"], ["tab-home", "Home"], ["tab-insert", "Insert"], ["tab-layout", "Layout"]],
      ribbons: {
        "tab-file": [{ g: "Backstage", b: [["btn-save", "💾", "Lưu"], ["btn-print", "🖨", "Xuất PDF / In"], ["btn-open", "📂", "Mở"]] }],
        "tab-home": [
          { g: "Clipboard", b: [["btn-save", "💾", "Lưu"], ["btn-undo", "↩", "Hoàn tác"], ["btn-redo", "↪", "Làm lại"]] },
          { g: "Font", b: [["btn-font-family", "Aa", "Phông chữ"], ["btn-font-size", "13▾", "Cỡ chữ"], ["btn-bold", "B", "In đậm"], ["btn-italic", "I", "Nghiêng"], ["btn-underline", "U", "Gạch chân"]] },
          { g: "Paragraph", b: [["btn-align-left", "≡←", "Căn trái"], ["btn-align-center", "≡↔", "Căn giữa"], ["btn-align-right", "≡→", "Căn phải"], ["btn-justify", "≡≡", "Căn đều"], ["btn-spacing", "↕", "Giãn dòng"], ["btn-bullets", "•≡", "Đánh dấu"]] },
          { g: "Editing", b: [["btn-find", "🔍", "Tìm kiếm"]] }
        ],
        "tab-insert": [
          { g: "Tables", b: [["btn-insert-table", "▦", "Table"]] },
          { g: "Illustrations", b: [["btn-insert-picture", "🖼", "Pictures"], ["btn-insert-shape", "◆", "Shapes"]] },
          { g: "Header & Footer", b: [["btn-page-number", "#", "Số trang"]] }
        ],
        "tab-layout": [
          { g: "Page Setup", b: [["btn-margins", "▯", "Margins"], ["btn-orientation", "⟳", "Orientation"], ["btn-columns", "‖", "Columns"]] }
        ]
      }
    },
    Excel: {
      color: "#157a4a",
      file: "BangDiem_CSE122_HK1.xlsx — Microsoft Excel",
      tabs: [["tab-file", "File"], ["tab-home", "Home"], ["tab-insert", "Insert"], ["tab-formulas", "Formulas"]],
      ribbons: {
        "tab-file": [{ g: "Backstage", b: [["btn-save", "💾", "Lưu"], ["btn-print", "🖨", "In"]] }],
        "tab-home": [
          { g: "Clipboard", b: [["btn-save", "💾", "Lưu"], ["btn-undo", "↩", "Hoàn tác"]] },
          { g: "Font", b: [["btn-bold", "B", "In đậm"], ["btn-italic", "I", "Nghiêng"]] },
          { g: "Number", b: [["btn-percent", "%", "Phần trăm"], ["btn-decimal", ".0", "Thập phân"]] },
          { g: "Editing", b: [["btn-autosum", "Σ", "AutoSum"]] },
          { g: "Sort & Filter", b: [["btn-sort", "A↓Z", "Sort"], ["btn-filter", "⏷", "Filter"]] },
          { g: "Cells", b: [["btn-merge", "⧉", "Merge"]] }
        ],
        "tab-insert": [
          { g: "Charts", b: [["btn-chart", "📊", "Biểu đồ"]] },
          { g: "Tables", b: [["btn-insert-table", "▦", "Table"]] }
        ],
        "tab-formulas": [
          { g: "Function Library", b: [["btn-fx", "fx", "Chèn hàm"], ["btn-autosum", "Σ", "AutoSum"]] }
        ]
      }
    },
    PowerPoint: {
      color: "#e04e1b",
      file: "BaoVeDoAn_Nhom3.pptx — Microsoft PowerPoint",
      tabs: [["tab-file", "File"], ["tab-home", "Home"], ["tab-insert", "Insert"], ["tab-design", "Design"], ["tab-transitions", "Transitions"], ["tab-slideshow", "Slide Show"]],
      ribbons: {
        "tab-file": [{ g: "Backstage", b: [["btn-save", "💾", "Lưu"]] }],
        "tab-home": [
          { g: "Clipboard", b: [["btn-save", "💾", "Lưu"]] },
          { g: "Slides", b: [["btn-new-slide", "▣+", "New Slide"], ["btn-layout", "▤", "Layout"]] },
          { g: "Font", b: [["btn-bold", "B", "In đậm"]] }
        ],
        "tab-insert": [
          { g: "Text", b: [["btn-insert-textbox", "T▭", "Text Box"]] },
          { g: "Images", b: [["btn-insert-picture", "🖼", "Pictures"]] }
        ],
        "tab-design": [
          { g: "Themes", b: [["btn-theme", "🌅", "Bình minh"], ["btn-theme2", "🌊", "Đại dương"]] },
          { g: "Customize", b: [["btn-slide-size", "⭱", "Slide Size"]] }
        ],
        "tab-transitions": [
          { g: "Transition", b: [["btn-transition", "✨", "Fade"], ["btn-transition2", "🌀", "Push"]] }
        ],
        "tab-slideshow": [
          { g: "Start", b: [["btn-play", "▶", "From Beginning"], ["btn-play-current", "▷", "Current Slide"]] }
        ]
      }
    }
  };

  function ribbonHtml(cfg, activeTab) {
    const groups = cfg.ribbons[activeTab] || [];
    return groups.map((g) => `
      <div class="ribbon-group" title="Nhóm ${esc(g.g)}">
        <div class="ribbon-group-btns">
          ${g.b.map(([t, ico, label]) => `<button type="button" class="rbtn sim-target" data-target="${t}"><span class="rico">${ico}</span><span>${esc(label)}</span></button>`).join("")}
        </div>
        <span class="ribbon-group-label">${esc(g.g)}</span>
      </div>`).join("");
  }

  function wordBody() {
    const rulerTicks = Array.from({ length: 17 }, (_, i) => `<span>${i === 0 ? "" : i}</span>`).join("");
    return `
      <div class="sim-findbar" id="sim-findbar" style="display:none">
        <span>🔍 Tìm trong tài liệu:</span>
        <input type="text" id="sim-find-inp" placeholder="VD: thực hành, báo cáo…" value="báo cáo">
        <button type="button" class="btn btn-word btn-sm" id="sim-find-go">Tìm</button>
        <span class="small muted" id="sim-find-count"></span>
        <button type="button" class="btn btn-ghost btn-sm" id="sim-find-x">✕</button>
      </div>
      <div class="sim-ruler mono" aria-hidden="true">${rulerTicks}</div>
      <div class="doc-page" id="sim-doc">
        <h4 class="sim-target" data-target="doc-title" id="sim-doc-title" contenteditable="true" spellcheck="false" style="margin-bottom:14px">BÁO CÁO THỰC HÀNH</h4>
        <div id="sim-doc-meta" style="font-size:.82rem;color:#444;border-bottom:1px solid #e5e5e5;padding-bottom:10px;margin-bottom:14px">
          <p style="margin:0 0 3px"><b>Môn:</b> Tin học đại cương — CSE122</p>
          <p style="margin:0 0 3px"><b>Sinh viên:</b> Phạm Minh Khoa · <b>Lớp:</b> CSE122.N3</p>
          <p style="margin:0"><b>Học kỳ:</b> HK1 · 2026–2027</p>
        </div>
        <p class="sim-target" data-target="doc-para" id="sim-doc-para" contenteditable="true" spellcheck="false">Nội dung báo cáo: thực hành các thao tác soạn thảo văn bản cơ bản gồm định dạng tiêu đề, căn lề chuẩn, chèn bảng tiến độ, đánh số trang tự động và lưu tài liệu đúng quy chuẩn học phần.</p>
        <div id="sim-doc-extra"></div>
        <div id="sim-doc-footer" class="sim-doc-footer" style="display:none"></div>
      </div>`;
  }

  const SHEET_ROWS = [
    ["Võ Thu Hà", "CSE122", 9, 8, 7],
    ["Đặng Quốc Bảo", "CSE122", 8, 9, 9],
    ["Bùi Ngọc Lan", "CSE122", 7, 6, 8]
  ];

  function fmtNum(v, decimalFmt, percentFmt) {
    if (typeof v !== "number" || !Number.isFinite(v)) return esc(v);
    if (percentFmt) return (v * 10).toFixed(0) + "%";
    if (decimalFmt) return v.toFixed(1);
    return String(round2(v));
  }

  function sheetHtml(state) {
    const heads = ["Sinh viên", "Lớp", "Chuyên cần", "Giữa kỳ", "Điểm"];
    const cols = ["A", "B", "C", "D", "E"];
    const shownRows = state.filterMin != null ? state.rows.filter((r) => Number(r[4]) >= state.filterMin) : state.rows;
    const renderSumCell = (id, ref, val) => {
      const active = state.activeCell === ref ? "active-cell" : "";
      const hasVal = val !== "" && val != null;
      return `<td class="sim-target ${active} ${hasVal ? "hl-cell" : ""}" data-target="cell-${ref.toLowerCase()}" id="${id}" style="background:${hasVal ? "" : "#f4f8f4"}">${hasVal ? fmtNum(val, state.decimalFmt, state.percentFmt) : ""}</td>`;
    };
    return `<div class="sheet"><table>
      <thead>
        <tr><th style="min-width:34px"></th>${cols.map((c) => `<th>${c}</th>`).join("")}</tr>
        <tr id="sim-sheet-head"><th>1</th>${heads.map((h, i) => `<td style="background:#eef1f6;font-weight:${state.headerBold ? "800" : "600"};font-style:${state.headerItalic ? "italic" : "normal"}" data-col="${i}">${esc(h)}<span class="f-arrow" style="display:${state.filterOn ? "inline" : "none"};cursor:pointer" data-filter-col="${i}"> ▾</span></td>`).join("")}</tr>
      </thead>
      <tbody>
        ${shownRows.map((r, ri) => {
          const realIdx = state.rows.indexOf(r);
          const rn = realIdx + 2;
          return `<tr><th>${rn}</th>
            <td>${esc(r[0])}</td>
            <td>${esc(r[1])}</td>
            <td class="sim-cell-edit"><input type="number" min="0" max="10" step="0.5" value="${r[2]}" data-cell-rc="${realIdx},2" aria-label="C${rn}"></td>
            <td class="sim-cell-edit"><input type="number" min="0" max="10" step="0.5" value="${r[3]}" data-cell-rc="${realIdx},3" aria-label="D${rn}"></td>
            <td class="sim-target sim-cell-edit ${state.activeCell === "E" + rn ? "active-cell" : ""}" data-target="cell-e${rn}"><input type="number" min="0" max="10" step="0.5" value="${r[4]}" data-cell-rc="${realIdx},4" aria-label="E${rn}"></td>
          </tr>`;
        }).join("")}
        <tr><th>5</th><td colspan="3" class="small muted">${state.mergedTitle ? "<b>BÁO CÁO TỔNG KẾT ĐIỂM CSE122</b>" : ""}</td><td style="font-weight:700">Tổng</td>${renderSumCell("sim-cell-e5", "E5", state.cells.E5.val)}</tr>
        <tr><th>6</th><td></td><td></td><td></td><td style="font-weight:700">Trung bình</td>${renderSumCell("sim-cell-e6", "E6", state.cells.E6.val)}</tr>
        <tr><th>7</th><td></td><td></td><td></td><td style="font-weight:700">Cao nhất</td>${renderSumCell("sim-cell-e7", "E7", state.cells.E7.val)}</tr>
      </tbody>
    </table></div>
    ${state.filterOn ? `<div class="sim-filter-bar mt-1 small">⏷ Bộ lọc Điểm:
      <button type="button" class="btn btn-sm ${state.filterMin == null ? "btn-excel" : "btn-ghost"}" data-fmin="all">Tất cả (${state.rows.length})</button>
      <button type="button" class="btn btn-sm ${state.filterMin === 8 ? "btn-excel" : "btn-ghost"}" data-fmin="8">Điểm &gt;= 8</button>
      <button type="button" class="btn btn-sm ${state.filterMin === 9 ? "btn-excel" : "btn-ghost"}" data-fmin="9">Điểm &gt;= 9</button>
    </div>` : ""}
    <div id="sim-chart-zone">${state.chartShown ? chartHtml(state.rows) : ""}</div>`;
  }

  function chartHtml(rows) {
    return `<div style="background:#fff;border-radius:8px;margin-top:12px;padding:14px;box-shadow:0 2px 10px rgba(0,0,0,.12)">
      <p style="margin:0 0 8px;font-size:.72rem;font-weight:700;color:#555">📊 BIỂU ĐỒ ĐIỂM THEO SINH VIÊN (tự cập nhật khi sửa ô)</p>
      <div style="display:flex;gap:12px;align-items:flex-end;height:86px">
        ${rows.map((r, i) => `<div style="flex:1;text-align:center">
          <div style="font-size:.66rem;font-weight:700;color:#222;margin-bottom:2px">${esc(r[4])}</div>
          <div style="height:${Math.max(6, Number(r[4]) * 7.2)}px;background:${["#157a4a", "#2451d8", "#e04e1b"][i % 3]};border-radius:4px 4px 0 0;transition:height .25s ease"></div>
          <span style="font-size:.62rem;color:#666">${esc(String(r[0]).split(" ").pop())}</span>
        </div>`).join("")}
      </div>
    </div>`;
  }

  const THEMES = {
    plain: { bg: "#ffffff", bar: "linear-gradient(90deg, #e04e1b, #e8a020)", title: "#1b2130", sub: "#666" },
    dawn: { bg: "linear-gradient(135deg,#fff7ec,#ffe6da)", bar: "linear-gradient(90deg, #e04e1b, #e8a020)", title: "#231815", sub: "#6c4e43" },
    ocean: { bg: "linear-gradient(135deg,#dcf2f5,#e3eaff)", bar: "linear-gradient(90deg, #0e8fa3, #2451d8)", title: "#12263a", sub: "#3b5978" }
  };

  function pptBody(state) {
    const sl = state.slides[state.activeSlide] || state.slides[0];
    const th = THEMES[sl.theme] || THEMES.plain;
    return `<div style="display:flex;gap:14px;align-items:flex-start" class="sim-ppt-wrap">
      <div id="sim-thumbs" style="display:flex;flex-direction:column;gap:8px;flex:none">
        ${state.slides.map((s, i) => `
          <button type="button" class="thumb sim-thumb ${i === state.activeSlide ? "on" : ""}" data-slide-idx="${i}"
            style="background:${THEMES[s.theme]?.bg || "#fff"}">
            <span class="sim-thumb-num">${i + 1}</span>
            <span class="sim-thumb-txt">${esc((s.title || "Trống").slice(0, 12))}</span>
          </button>`).join("")}
      </div>
      <div style="flex:1;min-width:0">
        <div class="slide-canvas sim-target ${sl.transition ? "sim-trans-" + sl.transition : ""}" data-target="slide-body" id="sim-slide"
          style="background:${th.bg};--slide-bar:${th.bar}">
          <span id="sim-layout-chip" style="position:absolute;top:16px;right:16px;font-size:.62rem;font-family:var(--mono);color:#666;border:1px dashed #aaa;padding:2px 8px;border-radius:6px;background:rgba(255,255,255,.7)">${esc(sl.layout)}${sl.transition ? " · " + esc(sl.transition) : ""}</span>
          <h4 class="sim-target" data-target="slide-title" id="sim-slide-title" contenteditable="true" spellcheck="false"
            style="font-size:1.45rem;color:${sl.titleColor || th.title};font-weight:${sl.bold ? "800" : "700"};text-align:center;margin:0">${esc(sl.title)}</h4>
          <p id="sim-slide-sub" contenteditable="true" spellcheck="false"
            style="text-align:center;color:${th.sub};margin:8px 0 0;font-size:.86rem">${esc(sl.sub)}</p>
          <div id="sim-slide-extra">${sl.extra || ""}</div>
        </div>
        <div class="sim-notes mt-1">
          <span class="mono small muted">📝 Ghi chú:</span>
          <input type="text" id="sim-note-inp" value="${esc(sl.notes || "")}" placeholder="Nhập ghi chú người thuyết trình (Speaker Notes)…">
        </div>
      </div>
    </div>`;
  }

  function mount(container, swShort) {
    const cfg = RIBBONS[swShort] || RIBBONS.Word;
    let activeTab = "tab-home";
    let formulaHandler = null;
    let wordSelected = "doc-title";
    let clickCb = null;

    const state = {
      // Word
      marginsMode: "Normal (2.54cm)",
      landscape: false,
      twoCols: false,
      fontFamily: "Times New Roman",
      fontSize: 13,
      lineSpacing: 1.5,
      pageNumShown: false,
      // Excel
      rows: SHEET_ROWS.map((r) => [...r]),
      activeCell: "E5",
      cells: {
        E5: { formula: "", val: "" },
        E6: { formula: "", val: "" },
        E7: { formula: "", val: "" }
      },
      headerBold: false,
      headerItalic: false,
      filterOn: false,
      filterMin: null,
      sortDir: "none",
      decimalFmt: false,
      percentFmt: false,
      mergedTitle: false,
      chartShown: false,
      // PowerPoint
      activeSlide: 0,
      slides: [
        { title: "Bấm để nhập tiêu đề…", sub: "Bấm để nhập phụ đề", layout: "Blank", theme: "plain", transition: "", bold: false, extra: "", notes: "" }
      ]
    };

    if (container.__simHandler) { container.removeEventListener("click", container.__simHandler); container.__simHandler = null; }

    function statusHtml() {
      if (swShort === "Word") {
        const docText = (container.querySelector("#sim-doc-title")?.innerText || "") + " " + (container.querySelector("#sim-doc-para")?.innerText || "");
        const words = docText.trim() ? docText.trim().split(/\s+/).length : 0;
        return `Trang 1/1${state.pageNumShown ? " (có số trang)" : ""} · ${words} từ · ${state.fontFamily} ${state.fontSize}pt · Lề: ${state.marginsMode} · ${state.landscape ? "Ngang" : "Dọc"}`;
      }
      if (swShort === "Excel") {
        const vals = state.rows.map((r) => Number(r[4]) || 0);
        return `Ready · Ô: ${state.activeCell} · TB vùng E2:E4 = ${round2(vals.reduce((a, b) => a + b, 0) / vals.length)} · Tổng = ${round2(vals.reduce((a, b) => a + b, 0))}`;
      }
      return `Slide ${state.activeSlide + 1} / ${state.slides.length} · Chủ đề: ${state.slides[state.activeSlide]?.theme || "plain"} · Tiếng Việt`;
    }

    container.innerHTML = `
      <div class="app-window" style="--app-color:${cfg.color}">
        <div class="app-titlebar">
          <span class="dots"><i></i><i></i><i></i></span>
          <span class="sim-file" style="flex:1;text-align:center">${esc(cfg.file)}</span>
          <span class="mono" style="font-size:.68rem;opacity:.75">${esc(swShort)} 365</span>
        </div>
        <div class="ribbon-tabs">
          ${cfg.tabs.map(([t, label]) => `<button type="button" class="ribbon-tab sim-target ${t === activeTab ? "on" : ""}" data-target="${t}">${esc(label)}</button>`).join("")}
        </div>
        ${swShort === "Excel" ? `<div class="sim-fx-bar">
          <span class="mono small" style="border:1px solid var(--line-2);border-radius:6px;padding:3px 10px;background:var(--paper-3);min-width:44px;text-align:center;font-weight:700" id="sim-cellref">E5</span>
          <span class="mono small" style="color:var(--excel);font-weight:800">fx</span>
          <input type="text" class="sim-target" data-target="formula-bar" id="sim-formula" placeholder="Nhập công thức (vd: =SUM(E2:E4)) rồi nhấn Enter…" aria-label="Thanh công thức Excel">
          <button type="button" class="btn btn-excel btn-sm" id="sim-fx-enter" title="Xác nhận công thức (Enter)">↵</button>
        </div>` : ""}
        <div class="ribbon" id="sim-ribbon">${ribbonHtml(cfg, activeTab)}</div>
        <div class="app-body" id="sim-body">${swShort === "Word" ? wordBody() : swShort === "Excel" ? sheetHtml(state) : pptBody(state)}</div>
        <div class="sim-statusbar mono" id="sim-status">${statusHtml()}</div>
      </div>`;

    const win = container.querySelector(".app-window");
    const bodyEl = container.querySelector("#sim-body");

    function updateStatus() {
      const st = container.querySelector("#sim-status");
      if (st) st.textContent = statusHtml();
    }

    function setTab(t) {
      if (!cfg.ribbons[t]) return;
      activeTab = t;
      container.querySelectorAll(".ribbon-tab").forEach((b) => b.classList.toggle("on", b.dataset.target === t));
      container.querySelector("#sim-ribbon").innerHTML = ribbonHtml(cfg, t);
    }

    function flashSaved() {
      const f = container.querySelector(".sim-file");
      const old = cfg.file;
      f.textContent = "✓ Đã lưu — " + old;
      setTimeout(() => { f.textContent = old; }, 1600);
    }

    function flashMsg(msg) {
      const f = container.querySelector(".sim-file");
      f.textContent = msg;
      setTimeout(() => { f.textContent = cfg.file; }, 1800);
    }

    function recomputeExcelFormulas() {
      ["E5", "E6", "E7"].forEach((ref) => {
        const cell = state.cells[ref];
        if (cell.formula) {
          const r = evalFormula(cell.formula, state.rows);
          if (r.ok) cell.val = r.value;
        }
      });
    }

    function syncFormulaBar() {
      const refEl = container.querySelector("#sim-cellref");
      const fb = container.querySelector("#sim-formula");
      if (refEl) refEl.textContent = state.activeCell;
      if (!fb) return;
      if (["E5", "E6", "E7"].includes(state.activeCell)) {
        fb.value = state.cells[state.activeCell].formula || "";
      } else {
        const m = /^E([2-4])$/.exec(state.activeCell);
        fb.value = m ? String(state.rows[Number(m[1]) - 2][4]) : "";
      }
    }

    function commitFormula() {
      const fb = container.querySelector("#sim-formula");
      if (!fb) return;
      const raw = fb.value.trim();
      const ref = ["E5", "E6", "E7"].includes(state.activeCell) ? state.activeCell : "E5";
      const res = evalFormula(raw, state.rows);
      if (res.ok) {
        state.cells[ref] = { formula: raw, val: res.value };
        rerenderSheet();
        updateStatus();
      } else {
        flashMsg(res.error);
      }
      if (formulaHandler) formulaHandler({ ref, raw, res });
    }

    function bindExcelBodyEvents() {
      container.querySelectorAll("[data-cell-rc]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const [ri, ci] = inp.dataset.cellRc.split(",").map(Number);
          state.rows[ri][ci] = inp.value === "" ? 0 : Number(inp.value);
          recomputeExcelFormulas();
          // Update computed summary cells & chart without losing input focus
          ["E5", "E6", "E7"].forEach((ref) => {
            const el = container.querySelector("#sim-cell-" + ref.toLowerCase());
            if (el && state.cells[ref].val !== "") {
              el.textContent = fmtNum(state.cells[ref].val, state.decimalFmt, state.percentFmt);
              el.classList.add("hl-cell");
            }
          });
          if (state.chartShown) {
            const cz = container.querySelector("#sim-chart-zone");
            if (cz) cz.innerHTML = chartHtml(state.rows);
          }
          updateStatus();
        });
      });
      container.querySelectorAll("[data-fmin]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          state.filterMin = btn.dataset.fmin === "all" ? null : Number(btn.dataset.fmin);
          rerenderSheet();
        };
      });
    }

    function rerenderSheet() {
      bodyEl.innerHTML = sheetHtml(state);
      bindExcelBodyEvents();
      syncFormulaBar();
      updateStatus();
    }

    function bindWordBodyEvents() {
      const t = container.querySelector("#sim-doc-title");
      const p = container.querySelector("#sim-doc-para");
      if (t) {
        t.addEventListener("focus", () => { wordSelected = "doc-title"; });
        t.addEventListener("input", updateStatus);
      }
      if (p) {
        p.addEventListener("focus", () => { wordSelected = "doc-para"; });
        p.addEventListener("input", updateStatus);
      }
    }

    function bindPptBodyEvents() {
      container.querySelectorAll("[data-slide-idx]").forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          saveCurrentSlideText();
          state.activeSlide = Number(b.dataset.slideIdx);
          rerenderPpt();
        };
      });
      const noteInp = container.querySelector("#sim-note-inp");
      if (noteInp) {
        noteInp.addEventListener("input", () => { state.slides[state.activeSlide].notes = noteInp.value; });
      }
      const st = container.querySelector("#sim-slide-title");
      const ss = container.querySelector("#sim-slide-sub");
      if (st) st.addEventListener("input", () => { state.slides[state.activeSlide].title = st.innerText; });
      if (ss) ss.addEventListener("input", () => { state.slides[state.activeSlide].sub = ss.innerText; });
    }

    function saveCurrentSlideText() {
      const st = container.querySelector("#sim-slide-title");
      const ss = container.querySelector("#sim-slide-sub");
      const sl = state.slides[state.activeSlide];
      if (!sl) return;
      if (st) sl.title = st.innerText;
      if (ss) sl.sub = ss.innerText;
    }

    function rerenderPpt() {
      bodyEl.innerHTML = pptBody(state);
      bindPptBodyEvents();
      updateStatus();
    }

    function openSlideShow(startIdx = 0) {
      saveCurrentSlideText();
      let idx = startIdx;
      let black = false;
      const ov = document.createElement("div");
      ov.className = "sim-show-overlay";
      const renderShow = () => {
        const sl = state.slides[idx] || state.slides[0];
        const th = THEMES[sl.theme] || THEMES.plain;
        ov.innerHTML = black
          ? `<div style="color:#666;font-family:var(--mono);font-size:.82rem">Màn hình tạm đen (nhấn B để quay lại)</div>`
          : `<div class="sim-show-stage" style="background:${th.bg}">
              <h4 style="color:${th.title};font-size:clamp(1.1rem,2.5vw,1.8rem);margin:0;text-align:center">${esc(sl.title)}</h4>
              <p style="color:${th.sub};font-size:.9rem;margin:10px 0 0;text-align:center">${esc(sl.sub)}</p>
              <div style="margin-top:14px">${sl.extra || ""}</div>
              <p class="mono" style="position:absolute;bottom:10px;right:14px;font-size:.68rem;opacity:.65;margin:0">Slide ${idx + 1} / ${state.slides.length}</p>
            </div>`;
        const bar = document.createElement("div");
        bar.className = "sim-show-bar";
        bar.innerHTML = `
          <button type="button" class="btn btn-sm" data-prev ${idx === 0 ? "disabled" : ""}>← Trước</button>
          <button type="button" class="btn btn-sm" data-next ${idx >= state.slides.length - 1 ? "disabled" : ""}>Tiếp →</button>
          <button type="button" class="btn btn-sm" data-blk>${black ? "Hiện lại (B)" : "Tạm đen (B)"}</button>
          <button type="button" class="btn btn-sm btn-danger" data-exit>Esc · Thoát ✕</button>`;
        ov.appendChild(bar);
        bar.querySelector("[data-prev]").onclick = () => { if (idx > 0) { idx--; renderShow(); } };
        bar.querySelector("[data-next]").onclick = () => { if (idx < state.slides.length - 1) { idx++; renderShow(); } };
        bar.querySelector("[data-blk]").onclick = () => { black = !black; renderShow(); };
        bar.querySelector("[data-exit]").onclick = () => ov.remove();
      };
      renderShow();
      bodyEl.appendChild(ov);
    }

    if (swShort === "Excel") {
      bindExcelBodyEvents();
      const fb = container.querySelector("#sim-formula");
      const fxBtn = container.querySelector("#sim-fx-enter");
      if (fb) {
        fb.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commitFormula(); } });
      }
      if (fxBtn) fxBtn.onclick = (e) => { e.stopPropagation(); commitFormula(); };
    } else if (swShort === "Word") {
      bindWordBodyEvents();
    } else if (swShort === "PowerPoint") {
      bindPptBodyEvents();
    }

    function apply(target) {
      const $ = (sel) => container.querySelector(sel);
      const title = $("#sim-doc-title");
      const para = $("#sim-doc-para");
      const doc = $("#sim-doc");
      const targetEl = swShort === "Word" ? (wordSelected === "doc-para" ? para : title) : null;

      switch (target) {
        case "tab-file": case "tab-home": case "tab-insert": case "tab-layout":
        case "tab-formulas": case "tab-design": case "tab-transitions": case "tab-slideshow":
          setTab(target); break;
        case "btn-save": flashSaved(); break;
        case "btn-print": flashMsg("🖨 Đã xuất xem trước PDF chuẩn A4 — sẵn sàng nộp bài!"); break;
        case "btn-bold":
          if (swShort === "Word" && targetEl) targetEl.style.fontWeight = "800";
          else if (swShort === "Excel") { state.headerBold = !state.headerBold; rerenderSheet(); }
          else { state.slides[state.activeSlide].bold = true; rerenderPpt(); }
          break;
        case "btn-italic":
          if (swShort === "Word" && targetEl) targetEl.style.fontStyle = "italic";
          else if (swShort === "Excel") { state.headerItalic = !state.headerItalic; rerenderSheet(); }
          break;
        case "btn-underline":
          if (targetEl) targetEl.style.textDecoration = "underline";
          break;
        case "btn-align-left": if (targetEl) targetEl.style.textAlign = "left"; break;
        case "btn-align-center": if (targetEl) targetEl.style.textAlign = "center"; break;
        case "btn-align-right": if (targetEl) targetEl.style.textAlign = "right"; break;
        case "btn-justify": if (para) para.style.textAlign = "justify"; break;
        case "btn-spacing":
          state.lineSpacing = state.lineSpacing === 1.5 ? 2.0 : state.lineSpacing === 2.0 ? 1.15 : 1.5;
          if (para) para.style.lineHeight = String(state.lineSpacing);
          flashMsg(`↕ Giãn dòng: ${state.lineSpacing}`);
          updateStatus();
          break;
        case "btn-bullets":
          if (para && !para.innerHTML.startsWith("• ")) para.innerHTML = "• " + para.innerHTML;
          break;
        case "btn-font-family": {
          const fonts = ["Times New Roman", "Arial", "Calibri"];
          state.fontFamily = fonts[(fonts.indexOf(state.fontFamily) + 1) % fonts.length];
          if (doc) doc.style.fontFamily = `'${state.fontFamily}', serif`;
          flashMsg(`Phông chữ: ${state.fontFamily}`);
          updateStatus();
          break;
        }
        case "btn-font-size":
          state.fontSize = state.fontSize === 13 ? 16 : state.fontSize === 16 ? 18 : state.fontSize === 18 ? 12 : 13;
          if (targetEl) targetEl.style.fontSize = (state.fontSize / 12.5).toFixed(2) + "rem";
          flashMsg(`Cỡ chữ: ${state.fontSize}pt`);
          updateStatus();
          break;
        case "doc-title":
          wordSelected = "doc-title";
          if (title) { title.style.outline = "2px solid #2451d8"; title.style.background = "#e3eaff"; }
          if (para) { para.style.outline = ""; para.style.background = ""; }
          break;
        case "doc-para":
          wordSelected = "doc-para";
          if (para) { para.style.outline = "2px solid #2451d8"; para.style.background = "#e3eaff"; }
          if (title) { title.style.outline = ""; title.style.background = ""; }
          break;
        case "btn-insert-table": {
          if (swShort === "Excel") { flashMsg("✓ Đã định dạng vùng dữ liệu dạng Table!"); break; }
          const ex = $("#sim-doc-extra");
          if (ex && !ex.querySelector("table")) {
            ex.innerHTML += `<table style="border-collapse:collapse;margin-top:12px;width:100%"><tbody>${[
              ["Nội dung công việc", "Người phụ trách", "Hạn nộp"],
              ["Soạn thảo báo cáo", "Minh Khoa", "26/12/2026"],
              ["Tổng hợp bảng điểm", "Thu Hà", "27/12/2026"]
            ].map((row, ri) => `<tr>${row.map((c) => `<td contenteditable="true" spellcheck="false" style="border:1px solid #999;padding:6px 10px;font-size:.78rem;background:${ri === 0 ? "#eef1f6" : "#fff"};font-weight:${ri === 0 ? "700" : "400"}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
            flashMsg("✓ Đã chèn bảng 3×3 (bấm vào từng ô để sửa nội dung)");
          }
          break;
        }
        case "btn-insert-picture": {
          if (swShort === "PowerPoint") {
            state.slides[state.activeSlide].extra = `<div style="margin:12px auto 0;width:58%;aspect-ratio:16/6.5;background:linear-gradient(120deg,#ffe6da,#fdf0d4);border-radius:8px;display:grid;place-items:center;font-size:.82rem;color:#8a4f38;font-weight:700">🖼 Hình minh họa đã chèn</div>`;
            rerenderPpt();
          } else {
            const ex = $("#sim-doc-extra");
            if (ex) ex.innerHTML += `<div style="margin-top:12px;height:78px;background:linear-gradient(120deg,#e3eaff,#dcf2f5);border-radius:6px;display:grid;place-items:center;font-size:.85rem;color:#2451d8;font-weight:700">🖼 Hình 1. Minh họa giao diện ứng dụng</div>`;
          }
          break;
        }
        case "btn-insert-shape": {
          const ex = $("#sim-doc-extra");
          if (ex) ex.innerHTML += `<div style="margin-top:10px;padding:7px 14px;border-radius:8px;background:#e3eaff;border:1.5px solid #2451d8;display:inline-block;font-size:.78rem;color:#2451d8;font-weight:700">◆ Khối nhấn mạnh (Callout)</div>`;
          break;
        }
        case "btn-insert-textbox": {
          state.slides[state.activeSlide].extra = (state.slides[state.activeSlide].extra || "") + `<div style="margin-top:10px;border:1.5px dashed #e04e1b;border-radius:6px;padding:6px 12px;font-size:.8rem;color:#444;text-align:center;background:rgba(255,255,255,.75)">• Ý chính 1 · • Ý chính 2 · • Ý chính 3</div>`;
          rerenderPpt();
          break;
        }
        case "btn-page-number": {
          state.pageNumShown = true;
          const ft = $("#sim-doc-footer");
          if (ft) { ft.style.display = "block"; ft.textContent = "— Trang 1 / 1 —"; }
          updateStatus();
          break;
        }
        case "btn-margins":
          state.marginsMode = state.marginsMode.includes("3-2-2-2") ? "Normal (2.54cm)" : "Chuẩn ĐH (3-2-2-2cm)";
          if (doc) doc.style.paddingLeft = state.marginsMode.includes("3-2-2-2") ? "54px" : "40px";
          flashMsg(`▯ Lề trang: ${state.marginsMode}`);
          updateStatus();
          break;
        case "btn-orientation":
          state.landscape = !state.landscape;
          if (doc) doc.style.width = state.landscape ? "min(700px, 100%)" : "min(560px, 100%)";
          flashMsg(`⟳ Hướng giấy: ${state.landscape ? "Ngang (Landscape)" : "Dọc (Portrait)"}`);
          updateStatus();
          break;
        case "btn-columns":
          state.twoCols = !state.twoCols;
          if (para) para.style.columnCount = state.twoCols ? "2" : "1";
          flashMsg(`‖ Bố cục: ${state.twoCols ? "2 cột" : "1 cột"}`);
          break;
        case "btn-find": {
          const bar = $("#sim-findbar");
          if (bar) {
            bar.style.display = "flex";
            const inp = $("#sim-find-inp");
            const cnt = $("#sim-find-count");
            const runFind = () => {
              const kw = inp.value.trim().toLowerCase();
              const txt = ((title?.innerText || "") + " " + (para?.innerText || "")).toLowerCase();
              const hits = kw ? (txt.split(kw).length - 1) : 0;
              cnt.textContent = kw ? `${hits} kết quả` : "";
            };
            runFind();
            $("#sim-find-go").onclick = runFind;
            $("#sim-find-x").onclick = () => { bar.style.display = "none"; };
          }
          break;
        }
        case "btn-undo":
          if (swShort === "Word" && title) {
            title.style.fontWeight = ""; title.style.fontStyle = ""; title.style.textDecoration = "";
            title.style.textAlign = ""; title.style.outline = ""; title.style.background = ""; title.style.fontSize = "";
            if (para) { para.style.outline = ""; para.style.background = ""; para.style.textAlign = ""; para.style.columnCount = "1"; }
            const ex = $("#sim-doc-extra"); if (ex) ex.innerHTML = "";
            const ft = $("#sim-doc-footer"); if (ft) ft.style.display = "none";
            state.pageNumShown = false; updateStatus();
          }
          break;
        case "btn-open": case "btn-redo": case "btn-slide-size": case "btn-fx":
          flashMsg("✓ Đã thực hiện: " + target.replace("btn-", ""));
          break;
        // Excel
        case "cell-e2": case "cell-e3": case "cell-e4": case "cell-e5": case "cell-e6": case "cell-e7":
          state.activeCell = target.replace("cell-", "").toUpperCase();
          rerenderSheet();
          break;
        case "btn-autosum":
          state.activeCell = "E5";
          state.cells.E5 = { formula: "=SUM(E2:E4)", val: "" };
          rerenderSheet();
          { const c = $("#sim-cell-e5"); if (c) { c.textContent = "=SUM(E2:E4)"; c.style.fontSize = ".68rem"; } }
          break;
        case "formula-bar": {
          const fb = $("#sim-formula");
          if (state.cells.E5.formula === "=SUM(E2:E4)" && state.cells.E5.val === "") {
            state.cells.E5.val = round2(state.rows.reduce((a, r) => a + (Number(r[4]) || 0), 0));
            rerenderSheet();
          } else if (fb) fb.focus();
          break;
        }
        case "btn-sort":
          state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
          state.rows.sort((a, b) => state.sortDir === "desc" ? Number(b[4]) - Number(a[4]) : Number(a[4]) - Number(b[4]));
          recomputeExcelFormulas();
          rerenderSheet();
          flashMsg(`Đã sắp xếp Điểm: ${state.sortDir === "desc" ? "Cao → Thấp" : "Thấp → Cao"}`);
          break;
        case "btn-filter":
          state.filterOn = !state.filterOn;
          if (!state.filterOn) state.filterMin = null;
          rerenderSheet();
          break;
        case "btn-percent":
          state.percentFmt = !state.percentFmt;
          if (state.percentFmt) state.decimalFmt = false;
          rerenderSheet();
          break;
        case "btn-decimal":
          state.decimalFmt = !state.decimalFmt;
          if (state.decimalFmt) state.percentFmt = false;
          rerenderSheet();
          break;
        case "btn-merge":
          state.mergedTitle = !state.mergedTitle;
          rerenderSheet();
          break;
        case "btn-chart":
          state.chartShown = true;
          rerenderSheet();
          break;
        // PowerPoint
        case "btn-new-slide":
          saveCurrentSlideText();
          state.slides.push({
            title: `Slide ${state.slides.length + 1}: Nội dung chính`,
            sub: "Bấm để sửa phụ đề hoặc chèn ảnh / text box",
            layout: "Title and Content",
            theme: state.slides[state.activeSlide]?.theme || "plain",
            transition: "",
            bold: false, extra: "", notes: ""
          });
          state.activeSlide = state.slides.length - 1;
          rerenderPpt();
          break;
        case "btn-layout": {
          const layouts = ["Title Slide", "Title and Content", "Two Content", "Blank"];
          const sl = state.slides[state.activeSlide];
          sl.layout = layouts[(layouts.indexOf(sl.layout) + 1) % layouts.length];
          rerenderPpt();
          break;
        }
        case "slide-title": {
          const sl = state.slides[state.activeSlide];
          if (/Bấm để nhập|Nội dung chính/.test(sl.title)) {
            sl.title = "TIN HỌC ĐẠI CƯƠNG — NHÓM 3";
            sl.sub = "CSE122 · Báo cáo bảo vệ học phần";
            sl.titleColor = "#1b2130";
            rerenderPpt();
          }
          break;
        }
        case "slide-body": { const s = $("#sim-slide"); if (s) s.style.outline = "2.5px solid #e04e1b"; break; }
        case "btn-theme": state.slides.forEach((sl) => sl.theme = "dawn"); rerenderPpt(); break;
        case "btn-theme2": state.slides.forEach((sl) => sl.theme = "ocean"); rerenderPpt(); break;
        case "btn-transition": state.slides[state.activeSlide].transition = "fade"; rerenderPpt(); break;
        case "btn-transition2": state.slides[state.activeSlide].transition = "push"; rerenderPpt(); break;
        case "btn-play": openSlideShow(0); break;
        case "btn-play-current": openSlideShow(state.activeSlide); break;
      }
      const el = container.querySelector(`[data-target="${target}"]`);
      if (el) { el.classList.add("sim-hit-flash"); setTimeout(() => el.classList.remove("sim-hit-flash"), 450); }
    }

    return {
      el: win,
      apply,
      setTab,
      getActiveTab: () => activeTab,
      getState: () => state,
      targets: () => container.querySelectorAll(".sim-target"),
      onFormulaSubmit(cb) { formulaHandler = cb; },
      focusFormulaBar() { container.querySelector("#sim-formula")?.focus(); },
      setFormula(val) { const fb = container.querySelector("#sim-formula"); if (fb) fb.value = val; },
      onClick(cb) {
        clickCb = cb;
        if (container.__simHandler) container.removeEventListener("click", container.__simHandler);
        container.__simHandler = (e) => {
          const t = e.target.closest(".sim-target");
          if (t && container.contains(t)) clickCb(t.dataset.target, t);
        };
        container.addEventListener("click", container.__simHandler);
      },
      highlight(target, autoSwitch = true) {
        container.querySelectorAll(".sim-target.pulse").forEach((x) => x.classList.remove("pulse"));
        if (!target) return;
        if (autoSwitch) {
          const cfgTab = Object.keys(cfg.ribbons).find((tab) => (cfg.ribbons[tab] || []).some((g) => g.b.some(([t]) => t === target)));
          if (cfgTab && cfgTab !== activeTab && !cfg.tabs.some(([t]) => t === target)) setTab(cfgTab);
        }
        const el = container.querySelector(`[data-target="${target}"]`);
        if (el) { el.classList.add("pulse"); el.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
      },
      resetHighlight() { container.querySelectorAll(".sim-target.pulse").forEach((x) => x.classList.remove("pulse")); },
      markDone(target) {
        const el = container.querySelector(`[data-target="${target}"]`);
        if (el) { el.classList.remove("pulse"); el.classList.add("done-hit"); setTimeout(() => el.classList.remove("done-hit"), 1100); }
      },
      reset() { mount(container, swShort); }
    };
  }

  window.SIM = { mount, RIBBONS, evalFormula };
})();
