/* Phòng thực hành trực tiếp trong bài giảng (Word / Excel Formula Sandbox / PowerPoint / Windows Explorer / Security / Network) */
(function () {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Safe Excel Formula Evaluator (no eval) ---------- */
  function evalExcelFormula(raw, grid) {
    const input = String(raw || "").trim();
    if (!input) return { ok: false, error: "Hãy nhập công thức bắt đầu bằng dấu '='." };
    if (!input.startsWith("=")) return { ok: true, value: input, isText: true, note: "Thiếu dấu '=' nên Excel coi đây là chữ thường, không tính toán!" };

    const expr = input.slice(1).trim();
    const cellVal = (ref) => {
      const m = /^([A-E])([2-4])$/i.exec(ref.trim());
      if (!m) return NaN;
      const col = { A: 0, B: 1, C: 2, D: 3, E: 4 }[m[1].toUpperCase()];
      const row = Number(m[2]) - 2;
      const rawV = grid[row]?.[col];
      const n = Number(rawV);
      return Number.isFinite(n) ? n : NaN;
    };
    const expandRange = (spec) => {
      const out = [];
      const parts = spec.split(",").map((p) => p.trim()).filter(Boolean);
      for (const p of parts) {
        const rm = /^([A-E])([2-4]):([A-E])([2-4])$/i.exec(p);
        if (rm) {
          const c1 = "ABCDE".indexOf(rm[1].toUpperCase()), r1 = Number(rm[2]);
          const c2 = "ABCDE".indexOf(rm[3].toUpperCase()), r2 = Number(rm[4]);
          for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
            for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
              out.push(cellVal("ABCDE"[c] + r));
            }
          }
        } else {
          out.push(cellVal(p));
        }
      }
      return out.filter((v) => Number.isFinite(v));
    };

    const fnMatch = /^([A-Z]+)\((.*)\)$/i.exec(expr);
    if (fnMatch) {
      const fn = fnMatch[1].toUpperCase();
      const args = fnMatch[2].trim();
      if (["SUM", "AVERAGE", "MAX", "MIN", "COUNT"].includes(fn)) {
        const vals = expandRange(args);
        if (!vals.length) return { ok: false, error: `#VALUE! — Vùng ô "${args}" không có số hợp lệ (thử E2:E4).` };
        if (fn === "SUM") return { ok: true, value: round2(vals.reduce((a, b) => a + b, 0)), fn };
        if (fn === "AVERAGE") return { ok: true, value: round2(vals.reduce((a, b) => a + b, 0) / vals.length), fn };
        if (fn === "MAX") return { ok: true, value: Math.max(...vals), fn };
        if (fn === "MIN") return { ok: true, value: Math.min(...vals), fn };
        if (fn === "COUNT") return { ok: true, value: vals.length, fn };
      }
      if (fn === "COUNTIF") {
        const cm = /^(.+?)\s*,\s*["']?\s*(>=|<=|>|<|=)\s*(-?\d+(?:\.\d+)?)\s*["']?$/.exec(args);
        if (!cm) return { ok: false, error: 'Cú pháp gợi ý: =COUNTIF(E2:E4, ">=8")' };
        const vals = expandRange(cm[1]);
        const op = cm[2], thr = Number(cm[3]);
        const cnt = vals.filter((v) => op === ">=" ? v >= thr : op === "<=" ? v <= thr : op === ">" ? v > thr : op === "<" ? v < thr : v === thr).length;
        return { ok: true, value: cnt, fn };
      }
      if (fn === "IF") {
        const im = /^([A-E][2-4])\s*(>=|<=|>|<|=)\s*(-?\d+(?:\.\d+)?)\s*,\s*["']([^"']*)["']\s*,\s*["']([^"']*)["']$/i.exec(args);
        if (!im) return { ok: false, error: 'Cú pháp gợi ý: =IF(E2>=5, "Đạt", "Thi lại")' };
        const v = cellVal(im[1]);
        if (!Number.isFinite(v)) return { ok: false, error: `#VALUE! — Ô ${im[1]} không phải số.` };
        const op = im[2], thr = Number(im[3]);
        const pass = op === ">=" ? v >= thr : op === "<=" ? v <= thr : op === ">" ? v > thr : op === "<" ? v < thr : v === thr;
        return { ok: true, value: pass ? im[4] : im[5], fn };
      }
      return { ok: false, error: `#NAME? — Hàm ${fn} chưa được hỗ trợ trong sandbox (thử SUM, AVERAGE, MAX, MIN, COUNT, COUNTIF, IF).` };
    }

    // Simple arithmetic with cell references (safe tokenizer — no eval)
    let replaced = expr.replace(/\b([A-E][2-4])\b/gi, (m) => {
      const v = cellVal(m);
      return Number.isFinite(v) ? String(v) : "NaN";
    });
    if (/[^0-9.+\-*/()\s]/.test(replaced) || replaced.includes("NaN")) {
      return { ok: false, error: "#ERROR! — Công thức chưa đúng cú pháp. Ví dụ: =SUM(E2:E4) hoặc =C2*0.1+D2*0.3+E2*0.6" };
    }
    try {
      const val = safeCalc(replaced);
      if (!Number.isFinite(val)) return { ok: false, error: "#DIV/0! — Không thể chia cho 0." };
      return { ok: true, value: round2(val), fn: "EXPR" };
    } catch (e) {
      return { ok: false, error: "#ERROR! — Kiểm tra lại dấu ngoặc hoặc toán tử nhé." };
    }
  }

  function round2(n) { return Math.round(n * 100) / 100; }

  function safeCalc(expr) {
    // Recursive-descent arithmetic parser: + - * / ( )
    const tokens = expr.match(/\d+(?:\.\d+)?|[+\-*/()]/g) || [];
    let i = 0;
    function parseExpr() {
      let v = parseTerm();
      while (tokens[i] === "+" || tokens[i] === "-") {
        const op = tokens[i++];
        const r = parseTerm();
        v = op === "+" ? v + r : v - r;
      }
      return v;
    }
    function parseTerm() {
      let v = parseFactor();
      while (tokens[i] === "*" || tokens[i] === "/") {
        const op = tokens[i++];
        const r = parseFactor();
        v = op === "*" ? v * r : v / r;
      }
      return v;
    }
    function parseFactor() {
      if (tokens[i] === "(") { i++; const v = parseExpr(); if (tokens[i] === ")") i++; return v; }
      if (tokens[i] === "-") { i++; return -parseFactor(); }
      const n = Number(tokens[i++]);
      if (!Number.isFinite(n)) throw new Error("bad token");
      return n;
    }
    const res = parseExpr();
    if (i !== tokens.length) throw new Error("trailing");
    return res;
  }

  /* ---------- 1. Office Guided Mini-Lab (Word / Excel / PowerPoint) ---------- */
  function mountOfficeLab(container, lesson, { onProgress, onHotkeysMount }) {
    const lab = lesson.lab || {};
    const sw = lab.sw || "Word";
    const steps = lab.steps || [];
    let stepIdx = 0;
    let mistakes = 0;
    let showHint = false;
    let freePlay = false;
    let lastActionMsg = "";
    let sim = null;

    container.innerHTML = `
      <div class="lab-shell">
        <div class="lab-top">
          <div>
            <span class="chip chip-excel" style="margin-bottom:6px">Thực hành trực tiếp · ${esc(sw)}</span>
            <h3 class="mb-0">${esc(lab.title || "Thực hành trên giao diện " + sw)}</h3>
            <p class="small muted mb-0 mt-1">${esc(lab.desc || "")}</p>
          </div>
          <div class="lab-stats">
            <span class="chip chip-ink mono" id="ll-step-pill">${steps.length ? `0/${steps.length} bước` : "Tự do"}</span>
            <button type="button" class="btn btn-ghost btn-sm" id="ll-free-btn" ${steps.length ? "" : "style='display:none'"}>🎛 Thực hành tự do</button>
            <button type="button" class="btn btn-ghost btn-sm" id="ll-hint-btn" ${steps.length ? "" : "style='display:none'"}>💡 Gợi ý</button>
            <button type="button" class="btn btn-ghost btn-sm" id="ll-reset-btn">↺ Làm lại</button>
          </div>
        </div>
        ${steps.length ? `
          <div class="progress mt-2 mb-2" style="height:7px"><span id="ll-prog-bar" style="width:0%;background:var(--excel)"></span></div>
          <div class="lab-mission-grid" id="ll-steps"></div>
          <div id="ll-active-bar" class="lab-active-bar mt-2"></div>
          <div id="ll-hint-box" class="lab-hint-box" style="display:none"></div>
          <div id="ll-complete-banner" style="display:none" class="lab-done-banner mt-2"></div>
        ` : ""}
        <div class="mt-2" id="ll-sim-host"></div>
      </div>`;

    const simHost = container.querySelector("#ll-sim-host");

    function attachHotspots() {
      if (!sim || !lesson.hotkeys) return;
      lesson.hotkeys.forEach((h) => {
        const el = simHost.querySelector(`[data-target="${h.target}"]`);
        if (el && !el.querySelector(".hot-tip")) {
          el.classList.add("hotspot");
          const tip = document.createElement("span");
          tip.className = "hot-tip";
          tip.innerHTML = `${esc(h.action)} · <span class="kbd" style="background:#252c40;color:#fff;border-color:#4a5164">${esc(h.keys)}</span>`;
          el.appendChild(tip);
        }
      });
    }

    function ensureTabFor(target) {
      const cfg = SIM.RIBBONS[sw] || SIM.RIBBONS.Word;
      const tab = Object.keys(cfg.ribbons).find((t) => cfg.ribbons[t].some((g) => g.b.some(([bt]) => bt === target)));
      if (tab) sim.setTab(tab);
    }

    function renderSteps() {
      if (!steps.length) return;
      const pill = container.querySelector("#ll-step-pill");
      const bar = container.querySelector("#ll-prog-bar");
      const list = container.querySelector("#ll-steps");
      const activeBar = container.querySelector("#ll-active-bar");
      const hintBox = container.querySelector("#ll-hint-box");
      const doneBanner = container.querySelector("#ll-complete-banner");
      const freeBtn = container.querySelector("#ll-free-btn");

      const done = stepIdx >= steps.length;
      pill.textContent = freePlay ? "🎛 Chế độ Tự do" : done ? `✓ Xong ${steps.length}/${steps.length}` : `${stepIdx}/${steps.length} bước`;
      pill.className = `chip mono ${done ? "chip-ok" : freePlay ? "chip-violet" : "chip-ink"}`;
      bar.style.width = `${(stepIdx / steps.length) * 100}%`;
      if (freeBtn) freeBtn.textContent = freePlay ? "📋 Theo từng bước" : "🎛 Thực hành tự do";

      list.innerHTML = steps.map((s, i) => `
        <div class="lab-step ${i < stepIdx ? "is-done" : i === stepIdx ? "is-cur" : ""}">
          <span class="lab-step-num">${i < stepIdx ? "✓" : i + 1}</span>
          <span class="lab-step-txt">${esc(s.instruction)}</span>
        </div>`).join("");

      if (activeBar) {
        if (freePlay) {
          activeBar.innerHTML = `<span>🎛 <b>Chế độ Tự do:</b> Bạn có thể gõ văn bản, sửa số liệu Excel, thử mọi nút trên Ribbon hoặc bấm phím tắt thật để xem kết quả trực tiếp.${lastActionMsg ? ` <span class="chip chip-ok" style="margin-left:6px">${esc(lastActionMsg)}</span>` : ""}</span>`;
        } else if (!done) {
          activeBar.innerHTML = `<span><b>▶ Nhiệm vụ bước ${stepIdx + 1}/${steps.length}:</b> ${esc(steps[stepIdx].instruction)}${lastActionMsg ? ` <span class="chip chip-ok" style="margin-left:6px">${esc(lastActionMsg)}</span>` : ""}</span>`;
        } else {
          activeBar.innerHTML = "";
          activeBar.style.display = "none";
        }
        if (freePlay || !done) activeBar.style.display = "flex";
      }

      if (showHint && !done && !freePlay) {
        hintBox.style.display = "block";
        hintBox.innerHTML = `<b>💡 Gợi ý bước ${stepIdx + 1}:</b> ${esc(steps[stepIdx].hint || "Bấm vào nút đang nhấp nháy màu vàng trên giao diện.")}`;
      } else {
        hintBox.style.display = "none";
      }

      if (done) {
        doneBanner.style.display = "flex";
        doneBanner.innerHTML = `<span>🎉 <b>Xuất sắc!</b> Bạn đã hoàn thành thử thách ${steps.length} bước (${mistakes === 0 ? "không sai lần nào!" : mistakes + " lần bấm nhầm"}). Bạn có thể tiếp tục bấm thử tự do bên dưới!</span>`;
        sim.highlight(null);
      } else {
        doneBanner.style.display = "none";
        sim.highlight(freePlay ? null : steps[stepIdx].target);
        attachHotspots();
      }

      onProgress && onProgress({ done: stepIdx, total: steps.length, completed: done });
    }

    function handleAction(target, el) {
      if (!freePlay && steps.length && stepIdx < steps.length) {
        const expected = steps[stepIdx].target;
        if (target === expected) {
          ensureTabFor(target);
          sim.apply(target);
          attachHotspots();
          sim.markDone(target);
          lastActionMsg = `✓ Xong bước ${stepIdx + 1}`;
          stepIdx++;
          showHint = false;
          renderSteps();
          if (stepIdx >= steps.length) THP.toast(`🎉 Hoàn thành thử thách thực hành ${sw}!`, "success");
          return true;
        }
        // Allow switching tabs freely without punishing mistakes unless tab itself is the target
        if (target.startsWith("tab-") && !expected.startsWith("tab-")) {
          sim.apply(target);
          attachHotspots();
          return false;
        }
        mistakes++;
        showHint = true;
        if (el) { el.classList.add("sim-shake"); setTimeout(() => el.classList.remove("sim-shake"), 420); }
        renderSteps();
        THP.toast(`Chưa đúng bước ${stepIdx + 1}. Xem gợi ý đang hiện nhé!`, "warn");
        return false;
      }
      // Free-play mode after finishing (or no steps)
      sim.apply(target);
      attachHotspots();
      lastActionMsg = `✓ Đã thao tác: ${target.replace("btn-", "")}`;
      renderSteps();
      return true;
    }

    function mountSim() {
      sim = SIM.mount(simHost, sw);
      sim.onClick((target, el) => handleAction(target, el));
      attachHotspots();
      renderSteps();
    }

    mountSim();

    container.querySelector("#ll-free-btn")?.addEventListener("click", () => {
      freePlay = !freePlay;
      renderSteps();
    });
    container.querySelector("#ll-hint-btn")?.addEventListener("click", () => {
      if (stepIdx >= steps.length) return;
      showHint = !showHint;
      renderSteps();
    });
    container.querySelector("#ll-reset-btn").onclick = () => {
      stepIdx = 0; mistakes = 0; showHint = false; freePlay = false; lastActionMsg = "";
      mountSim();
      THP.toast("Đã đặt lại bài thực hành.", "info");
    };

    const api = {
      triggerTarget(target) {
        ensureTabFor(target);
        const el = simHost.querySelector(`[data-target="${target}"]`);
        handleAction(target, el);
        const afterEl = simHost.querySelector(`[data-target="${target}"]`);
        if (afterEl) {
          afterEl.classList.add("pulse");
          setTimeout(() => afterEl.classList.remove("pulse"), 1100);
          afterEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      },
      reset() { stepIdx = 0; mistakes = 0; showHint = false; mountSim(); }
    };
    onHotkeysMount && onHotkeysMount(api);
    return api;
  }

  /* ---------- 2. Excel Live Formula Sandbox ---------- */
  function mountExcelSandbox(container, challenges, onSandboxProgress) {
    const rows = [
      ["Võ Thu Hà", "CSE122", 9, 8, 7],
      ["Đặng Quốc Bảo", "CSE122", 8, 9, 9],
      ["Bùi Ngọc Lan", "CSE122", 7, 6, 8]
    ];
    const solved = new Set();
    let lastFormula = "=SUM(E2:E4)";

    function draw() {
      const evalRes = evalExcelFormula(lastFormula, rows);
      container.innerHTML = `
        <div class="lab-shell mt-2" style="border-left:5px solid var(--excel)">
          <div class="lab-top">
            <div>
              <span class="chip chip-excel" style="margin-bottom:6px">Phòng thí nghiệm công thức sống</span>
              <h3 class="mb-0">Tự gõ hàm Excel & sửa điểm trực tiếp</h3>
              <p class="small muted mb-0 mt-1">Thử <b>sửa số điểm</b> trong cột C, D, E hoặc gõ công thức như <code>=SUM(E2:E4)</code>, <code>=AVERAGE(E2:E4)</code>, <code>=COUNTIF(E2:E4, "&gt;=8")</code>, <code>=IF(E2&gt;=5, "Đạt", "Thi lại")</code> rồi bấm Enter!</p>
            </div>
            <span class="chip mono ${solved.size === challenges.length ? "chip-ok" : "chip-ink"}" id="sb-pill">${solved.size}/${challenges.length} nhiệm vụ</span>
          </div>

          <div class="sb-challenges mt-2">
            ${challenges.map((c) => `
              <button type="button" class="sb-chip ${solved.has(c.id) ? "is-done" : ""}" data-fill="${esc(c.formulaHint)}">
                <span>${solved.has(c.id) ? "✓" : "○"}</span>
                <span>${esc(c.label)}</span>
              </button>`).join("")}
          </div>

          <div class="sb-formula-row mt-2">
            <span class="kbd mono" style="background:var(--excel-soft);color:var(--excel);border-color:var(--excel)">fx</span>
            <input type="text" class="input mono" id="sb-input" value="${esc(lastFormula)}" placeholder="VD: =SUM(E2:E4)" aria-label="Thanh công thức Excel">
            <button type="button" class="btn btn-excel btn-sm" id="sb-run">Tính ngay</button>
          </div>
          <div class="sb-result mt-1 ${evalRes.ok ? (evalRes.isText ? "is-warn" : "is-ok") : "is-err"}" id="sb-out">
            ${evalRes.ok
              ? (evalRes.isText ? `⚠ Kết quả hiển thị dạng chữ: <b>${esc(evalRes.value)}</b> — ${esc(evalRes.note)}` : `✓ Kết quả ô <b>E5</b>: <b class="mono sb-val">${esc(evalRes.value)}</b> <span class="muted small">(hãy thử đổi số ở cột E để xem kết quả tự nhảy!)</span>`)
              : `✗ ${esc(evalRes.error)}`}
          </div>

          <div class="sheet mt-2">
            <table>
              <thead>
                <tr><th style="min-width:34px"></th><th>A</th><th>B</th><th>C</th><th>D</th><th>E</th></tr>
                <tr><th>1</th><td style="background:#eef1f6;font-weight:700">Sinh viên</td><td style="background:#eef1f6;font-weight:700">Lớp</td><td style="background:#eef1f6;font-weight:700">Chuyên cần</td><td style="background:#eef1f6;font-weight:700">Giữa kỳ</td><td style="background:#eef1f6;font-weight:700">Điểm</td></tr>
              </thead>
              <tbody>
                ${rows.map((r, ri) => `
                  <tr>
                    <th>${ri + 2}</th>
                    <td>${esc(r[0])}</td>
                    <td>${esc(r[1])}</td>
                    ${[2, 3, 4].map((ci) => `<td class="sb-edit-td"><input type="number" step="0.5" min="0" max="10" class="sb-cell-inp mono" data-r="${ri}" data-c="${ci}" value="${r[ci]}" aria-label="Ô ${"ABCDE"[ci]}${ri + 2}"></td>`).join("")}
                  </tr>`).join("")}
                <tr>
                  <th>5</th><td></td><td></td><td></td>
                  <td style="font-weight:700;background:#f4f8f4">Kết quả</td>
                  <td class="hl-cell mono" id="sb-e5">${evalRes.ok ? esc(evalRes.value) : "#ERR"}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="flex flex-wrap mt-2" style="gap:6px">
            <span class="small muted" style="align-self:center">Thử nhanh:</span>
            ${['=SUM(E2:E4)', '=AVERAGE(E2:E4)', '=MAX(E2:E4)', '=MIN(E2:E4)', '=COUNTIF(E2:E4, ">=8")', '=IF(E2>=5, "Đạt", "Thi lại")', '=C2*0.1+D2*0.3+E2*0.6'].map((f) =>
              `<button type="button" class="btn btn-ghost btn-sm mono" data-quick="${esc(f)}" style="font-size:.74rem">${esc(f)}</button>`).join("")}
          </div>
        </div>`;

      const inp = container.querySelector("#sb-input");
      const out = container.querySelector("#sb-out");
      const e5 = container.querySelector("#sb-e5");

      const evaluate = (checkChallenge = true) => {
        lastFormula = inp.value;
        const r = evalExcelFormula(lastFormula, rows);
        out.className = `sb-result mt-1 ${r.ok ? (r.isText ? "is-warn" : "is-ok") : "is-err"}`;
        if (r.ok && !r.isText) {
          out.innerHTML = `✓ Kết quả ô <b>E5</b>: <b class="mono sb-val">${esc(r.value)}</b> <span class="muted small">(thử sửa điểm ở bảng để xem tự cập nhật!)</span>`;
          e5.textContent = r.value;
          if (checkChallenge && r.fn) {
            challenges.forEach((c) => {
              if (c.match === r.fn && !solved.has(c.id)) {
                solved.add(c.id);
                THP.toast(`✓ Hoàn thành nhiệm vụ: ${c.label}`, "success");
              }
            });
            updateChips();
          }
        } else if (r.ok && r.isText) {
          out.innerHTML = `⚠ Kết quả hiển thị dạng chữ: <b>${esc(r.value)}</b> — ${esc(r.note)}`;
          e5.textContent = r.value;
        } else {
          out.innerHTML = `✗ ${esc(r.error)}`;
          e5.textContent = "#ERR";
        }
        onSandboxProgress && onSandboxProgress({ done: solved.size, total: challenges.length, completed: solved.size >= challenges.length });
      };

      const updateChips = () => {
        const pill = container.querySelector("#sb-pill");
        pill.textContent = `${solved.size}/${challenges.length} nhiệm vụ`;
        pill.className = `chip mono ${solved.size === challenges.length ? "chip-ok" : "chip-ink"}`;
        container.querySelectorAll(".sb-chip").forEach((b, idx) => {
          const done = solved.has(challenges[idx].id);
          b.classList.toggle("is-done", done);
          b.querySelector("span").textContent = done ? "✓" : "○";
        });
      };

      container.querySelector("#sb-run").onclick = () => evaluate(true);
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); evaluate(true); } });
      container.querySelectorAll("[data-quick], [data-fill]").forEach((b) => {
        b.onclick = () => { inp.value = b.dataset.quick || b.dataset.fill; evaluate(true); };
      });
      container.querySelectorAll(".sb-cell-inp").forEach((ci) => {
        ci.addEventListener("input", () => {
          rows[Number(ci.dataset.r)][Number(ci.dataset.c)] = ci.value === "" ? 0 : Number(ci.value);
          evaluate(false);
        });
      });
    }

    draw();
  }

  /* ---------- 3. Windows File Explorer Simulator ---------- */
  function mountWinExplorer(container, { onProgress, onHotkeysMount }) {
    const initialFolders = {
      "C:\\Downloads": [
        { id: "f1", name: "baocao_final_FINAL2 (1).docx", size: "142 KB", type: "Word" },
        { id: "f2", name: "anh_chup_nham.tmp", size: "820 KB", type: "Tạm" },
        { id: "f3", name: "BangDiem_CLB.xlsx", size: "48 KB", type: "Excel" }
      ],
      "C:\\HocTap\\CSE122\\BaoCao": [],
      "C:\\HocTap\\CSE122\\Slide": [
        { id: "f4", name: "2026-12-26_Slide_Nhom3.pptx", size: "1.4 MB", type: "PowerPoint" }
      ]
    };
    let folders, cwd, selectedId, lastDeleted, missions, historyLog;

    function resetState() {
      folders = JSON.parse(JSON.stringify(initialFolders));
      cwd = "C:\\Downloads";
      selectedId = "f1";
      lastDeleted = null;
      missions = { renamed: false, moved: false, undone: false };
      historyLog = "Chọn tệp trong thư mục Downloads để bắt đầu dọn dẹp!";
    }
    resetState();

    const fileIcon = (type) => ({ Word: "📄", Excel: "📊", PowerPoint: "📑", Tạm: "🗑", Folder: "📁" }[type] || "📃");

    function notifyProg() {
      const done = Object.values(missions).filter(Boolean).length;
      onProgress && onProgress({ done, total: 3, completed: done === 3 });
    }

    function draw() {
      const files = folders[cwd] || [];
      const selFile = files.find((f) => f.id === selectedId) || null;
      const doneCnt = Object.values(missions).filter(Boolean).length;

      container.innerHTML = `
        <div class="lab-shell">
          <div class="lab-top">
            <div>
              <span class="chip chip-violet" style="margin-bottom:6px">Mô phỏng trực tiếp · Windows File Explorer</span>
              <h3 class="mb-0">Dọn gọn thư mục Downloads trong 3 nhiệm vụ</h3>
              <p class="small muted mb-0 mt-1">Thử bấm đổi tên (<b>F2</b>), nhập thử ký tự cấm như <code>/</code> hoặc <code>?</code> để xem Windows chặn, di chuyển file đúng chỗ và hoàn tác xóa nhầm (<b>Ctrl+Z</b>).</p>
            </div>
            <div class="lab-stats">
              <span class="chip mono ${doneCnt === 3 ? "chip-ok" : "chip-ink"}">${doneCnt}/3 nhiệm vụ</span>
              <button type="button" class="btn btn-ghost btn-sm" id="we-reset">↺ Làm lại</button>
            </div>
          </div>

          <div class="lab-mission-grid mt-2">
            <div class="lab-step ${missions.renamed ? "is-done" : "is-cur"}"><span class="lab-step-num">${missions.renamed ? "✓" : 1}</span><span class="lab-step-txt">Đổi tên <b>baocao_final_FINAL2 (1).docx</b> theo chuẩn (vd: <code>CSE122_BaoCao1_Khoa.docx</code>)</span></div>
            <div class="lab-step ${missions.moved ? "is-done" : missions.renamed ? "is-cur" : ""}"><span class="lab-step-num">${missions.moved ? "✓" : 2}</span><span class="lab-step-txt">Di chuyển file báo cáo sang <code>C:\\HocTap\\CSE122\\BaoCao</code></span></div>
            <div class="lab-step ${missions.undone ? "is-done" : ""}"><span class="lab-step-num">${missions.undone ? "✓" : 3}</span><span class="lab-step-txt">Xóa nhầm <b>anh_chup_nham.tmp</b> rồi bấm <b>Hoàn tác (Ctrl+Z)</b> để cứu lại!</span></div>
          </div>

          <div class="app-window mt-2" style="--app-color:var(--violet)">
            <div class="app-titlebar">
              <span class="dots"><i></i><i></i><i></i></span>
              <span style="flex:1;text-align:center">File Explorer — ${esc(cwd)}</span>
              <span class="mono small" style="opacity:.75">Win11</span>
            </div>
            <div class="we-toolbar">
              <span class="we-path mono">${esc(cwd)}</span>
              <div class="flex flex-wrap" style="gap:6px">
                <button type="button" class="btn btn-ghost btn-sm" id="we-rename" ${selFile ? "" : "disabled"}>✎ Đổi tên (F2)</button>
                <button type="button" class="btn btn-ghost btn-sm" id="we-move" ${selFile ? "" : "disabled"}>↪ Di chuyển</button>
                <button type="button" class="btn btn-ghost btn-sm" id="we-del" style="color:var(--danger)" ${selFile ? "" : "disabled"}>🗑 Xóa</button>
                <button type="button" class="btn btn-word btn-sm" id="we-undo" ${lastDeleted ? "" : "disabled"}>↩ Hoàn tác (Ctrl+Z)</button>
              </div>
            </div>
            <div class="we-grid">
              <div class="we-side">
                ${Object.keys(folders).map((p) => `
                  <button type="button" class="we-folder ${p === cwd ? "on" : ""}" data-path="${esc(p)}">
                    <span>📁</span>
                    <span class="mono small">${esc(p.split("\\").pop())}</span>
                    <span class="we-count">${folders[p].length}</span>
                  </button>`).join("")}
              </div>
              <div class="we-list">
                ${files.length ? files.map((f) => `
                  <button type="button" class="we-file ${f.id === selectedId ? "on" : ""}" data-fid="${f.id}">
                    <span class="we-fico">${fileIcon(f.type)}</span>
                    <span style="flex:1;text-align:left"><b>${esc(f.name)}</b><br><span class="small muted">${esc(f.type)} · ${esc(f.size)}</span></span>
                  </button>`).join("") : `<div class="small muted text-center" style="padding:26px">Thư mục trống</div>`}
              </div>
            </div>
            <div class="we-status small" id="we-status">${esc(historyLog)}</div>
          </div>
          <div id="we-action-box"></div>
        </div>`;

      container.querySelectorAll("[data-path]").forEach((b) => b.onclick = () => {
        cwd = b.dataset.path;
        selectedId = folders[cwd][0]?.id || null;
        draw();
      });
      container.querySelectorAll("[data-fid]").forEach((b) => b.onclick = () => {
        selectedId = b.dataset.fid;
        draw();
      });
      container.querySelector("#we-reset").onclick = () => { resetState(); draw(); notifyProg(); };
      container.querySelector("#we-rename")?.addEventListener("click", openRename);
      container.querySelector("#we-move")?.addEventListener("click", openMove);
      container.querySelector("#we-del")?.addEventListener("click", doDelete);
      container.querySelector("#we-undo")?.addEventListener("click", doUndo);
      notifyProg();
    }

    function openRename() {
      const f = (folders[cwd] || []).find((x) => x.id === selectedId);
      if (!f) return;
      const box = container.querySelector("#we-action-box");
      box.innerHTML = `
        <div class="lab-inline-form mt-2">
          <b class="small">Đổi tên tệp (F2):</b>
          <input class="input mono" id="we-newname" value="${esc(f.name)}" placeholder="VD: CSE122_BaoCao1_Khoa.docx">
          <button type="button" class="btn btn-excel btn-sm" id="we-save-name">Lưu tên</button>
          <button type="button" class="btn btn-ghost btn-sm" id="we-cancel-name">Hủy</button>
          <div class="small" id="we-name-err" style="width:100%;color:var(--danger);display:none"></div>
        </div>`;
      const inp = box.querySelector("#we-newname");
      const err = box.querySelector("#we-name-err");
      inp.focus(); inp.select();
      const save = () => {
        const next = inp.value.trim();
        const bad = /[\\/:*?"<>|]/.exec(next);
        if (!next) { err.style.display = "block"; err.textContent = "Tên tệp không được để trống."; return; }
        if (bad) {
          err.style.display = "block";
          err.textContent = `⛔ Windows chặn! Tên tệp chứa ký tự cấm "${bad[0]}". Không được dùng \\ / : * ? " < > |`;
          THP.toast(`Ký tự "${bad[0]}" bị Windows cấm!`, "error");
          return;
        }
        const old = f.name;
        f.name = next;
        historyLog = `✓ Đã đổi tên "${old}" → "${next}"`;
        if (f.id === "f1" && !/final|bai cua/i.test(next) && next.includes("_") && next.length >= 10) {
          missions.renamed = true;
          THP.toast("✓ Hoàn thành nhiệm vụ 1: Đặt tên tệp khoa học!", "success");
        }
        draw();
      };
      box.querySelector("#we-save-name").onclick = save;
      box.querySelector("#we-cancel-name").onclick = () => { box.innerHTML = ""; };
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") save(); });
    }

    function openMove() {
      const f = (folders[cwd] || []).find((x) => x.id === selectedId);
      if (!f) return;
      const dests = Object.keys(folders).filter((p) => p !== cwd);
      const box = container.querySelector("#we-action-box");
      box.innerHTML = `
        <div class="lab-inline-form mt-2">
          <b class="small">Di chuyển "${esc(f.name)}" tới:</b>
          <select class="select" id="we-dest" style="max-width:300px">
            ${dests.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join("")}
          </select>
          <button type="button" class="btn btn-excel btn-sm" id="we-do-move">Chuyển ngay</button>
          <button type="button" class="btn btn-ghost btn-sm" id="we-cancel-mv">Hủy</button>
        </div>`;
      box.querySelector("#we-do-move").onclick = () => {
        const dest = box.querySelector("#we-dest").value;
        folders[cwd] = folders[cwd].filter((x) => x.id !== f.id);
        folders[dest].push(f);
        historyLog = `✓ Đã di chuyển "${f.name}" sang ${dest}`;
        if (f.id === "f1" && dest === "C:\\HocTap\\CSE122\\BaoCao") {
          missions.moved = true;
          THP.toast("✓ Hoàn thành nhiệm vụ 2: Phân loại báo cáo đúng thư mục!", "success");
        }
        cwd = dest; selectedId = f.id;
        draw();
      };
      box.querySelector("#we-cancel-mv").onclick = () => { box.innerHTML = ""; };
    }

    function doDelete() {
      const f = (folders[cwd] || []).find((x) => x.id === selectedId);
      if (!f) return;
      folders[cwd] = folders[cwd].filter((x) => x.id !== f.id);
      lastDeleted = { file: f, from: cwd };
      selectedId = folders[cwd][0]?.id || null;
      historyLog = `🗑 Đã chuyển "${f.name}" vào Thùng rác — bấm "Hoàn tác (Ctrl+Z)" để khôi phục!`;
      THP.toast(`Đã xóa "${f.name}". Thử nhấn Ctrl+Z để hoàn tác nhé!`, "warn");
      draw();
    }

    function doUndo() {
      if (!lastDeleted) {
        THP.toast("Chưa có thao tác xóa nào để hoàn tác — thử xóa tệp anh_chup_nham.tmp trước nhé!", "info");
        return;
      }
      folders[lastDeleted.from].push(lastDeleted.file);
      cwd = lastDeleted.from;
      selectedId = lastDeleted.file.id;
      historyLog = `↩ Đã hoàn tác (Ctrl+Z): Khôi phục "${lastDeleted.file.name}" về ${cwd}`;
      lastDeleted = null;
      missions.undone = true;
      THP.toast("✓ Hoàn thành nhiệm vụ 3: Đã cứu lại tệp bằng Ctrl+Z!", "success");
      draw();
    }

    draw();
    const api = {
      triggerTarget(target) {
        if (target === "win-rename") openRename();
        else if (target === "win-undo") doUndo();
        else if (target === "win-mkdir") THP.toast("Ctrl+Shift+N: tạo thư mục mới ngay tại vị trí hiện tại!", "info");
        else if (target === "win-open") THP.toast("Win+E: mở nhanh cửa sổ File Explorer!", "info");
      }
    };
    onHotkeysMount && onHotkeysMount(api);
    return api;
  }

  /* ---------- 4. Security Lab: Password Strength + Phishing Inspector ---------- */
  function mountSecurityLab(container, { onProgress, onHotkeysMount }) {
    const EMAILS = [
      {
        id: "e1",
        fromName: "Phòng Đào Tạo",
        fromAddr: "thongbao-sv@reset-acc.xyz",
        subject: "[KHẨN] Tài khoản sinh viên sẽ bị KHÓA trong 24 giờ!",
        body: "Bạn chưa xác minh học kỳ mới. Vui lòng bấm link bên dưới và nhập mật khẩu cổng đào tạo + mã OTP để tránh bị hủy điểm rèn luyện.",
        linkText: "https://daotao.edu.vn/xac-minh",
        realUrl: "http://reset-acc.xyz/steal-login?id=sv",
        isPhishing: true,
        explain: "3 dấu hiệu lừa đảo rõ ràng: (1) Hối thúc 24h gây hoảng sợ, (2) Người gửi dùng tên miền lạ reset-acc.xyz, (3) Link thật khi di chuột là http://reset-acc.xyz chứ không phải daotao.edu.vn!"
      },
      {
        id: "e2",
        fromName: "Cô Trần Thị Giảng",
        fromAddr: "giangvien@tinhocportal.edu.vn",
        subject: "Nhắc lịch nộp báo cáo thực hành Word tuần 4",
        body: "Chào các em, nhớ nộp bài định dạng báo cáo dạng PDF trước 23:59 thứ Sáu trên hệ thống môn học nhé. Không gửi mật khẩu hay file .exe qua email.",
        linkText: "https://lms.tinhocportal.edu.vn/nop-bai",
        realUrl: "https://lms.tinhocportal.edu.vn/nop-bai",
        isPhishing: false,
        explain: "Email an toàn: tên miền chính thức .edu.vn, URL hiển thị khớp hoàn toàn URL thật, giọng văn bình thường và KHÔNG đòi mật khẩu/OTP."
      },
      {
        id: "e3",
        fromName: "Học Bổng Sinh Viên 2026",
        fromAddr: "support.hocbong2026@gmail.com",
        subject: "Chúc mừng bạn nhận học bổng 5.000.000đ — nhận ngay!",
        body: "Tải file đính kèm 'DanhSachNhanTien.zip' và đăng nhập bằng tài khoản ngân hàng tại cổng xác nhận trong 30 phút.",
        linkText: "https://portal.hocbong.edu.vn/nhan-tien",
        realUrl: "https://portal.hocbong.edu.vn.nhan-thuong.top/pay",
        isPhishing: true,
        explain: "Lừa đảo! Tên miền gmail cá nhân, mồi chài tiền thưởng hối thúc 30 phút, và tên miền thật của link là nhan-thuong.top (không phải .edu.vn)!"
      }
    ];

    let pwDone = false;
    let pwShow = false;
    let pwVal = "";
    const answers = {};

    function scorePassword(pw) {
      const checks = [
        { label: "Dài >= 12 ký tự", ok: pw.length >= 12 },
        { label: "Có chữ HOA (A-Z)", ok: /[A-Z]/.test(pw) },
        { label: "Có chữ thường (a-z)", ok: /[a-z]/.test(pw) },
        { label: "Có chữ số (0-9)", ok: /\d/.test(pw) },
        { label: "Có ký tự đặc biệt (!@#$...)", ok: /[^A-Za-z0-9]/.test(pw) },
        { label: "Không dễ đoán (123456, password...)", ok: pw.length > 0 && !/(1234|password|qwerty|matkhau|ngaysinh)/i.test(pw) }
      ];
      let score = 0;
      if (pw.length >= 8) score += 15;
      if (pw.length >= 12) score += 20;
      if (pw.length >= 16) score += 10;
      if (checks[1].ok) score += 12;
      if (checks[2].ok) score += 12;
      if (checks[3].ok) score += 12;
      if (checks[4].ok) score += 19;
      if (!checks[5].ok && pw.length > 0) score = Math.min(score, 35);
      score = Math.min(100, score);
      let crack = "Tức thì (< 1 giây)", color = "var(--danger)", tier = "Rất yếu";
      if (score >= 85) { crack = "Hàng trăm năm 🛡️"; color = "var(--ok)"; tier = "Rất mạnh"; }
      else if (score >= 60) { crack = "Vài tháng – vài năm"; color = "var(--amber)"; tier = "Khá mạnh"; }
      else if (score >= 35) { crack = "Vài giờ – vài ngày"; color = "var(--ppt)"; tier = "Trung bình"; }
      return { score, checks, crack, color, tier };
    }

    function notifyProg() {
      const done = (pwDone ? 1 : 0) + Object.keys(answers).length;
      const total = 1 + EMAILS.length;
      onProgress && onProgress({ done, total, completed: done >= total });
    }

    function renderPwOnly() {
      const info = scorePassword(pwVal);
      if (info.score >= 85 && !pwDone) {
        pwDone = true;
        THP.toast("🛡️ Tuyệt vời! Mật khẩu của bạn đạt chuẩn Rất mạnh!", "success");
      }
      const bar = container.querySelector("#sec-pw-bar");
      const meta = container.querySelector("#sec-pw-meta");
      const list = container.querySelector("#sec-pw-checks");
      const pill = container.querySelector("#sec-pw-pill");
      if (bar) { bar.style.width = info.score + "%"; bar.style.background = info.color; }
      if (meta) meta.innerHTML = `<b style="color:${info.color}">${esc(info.tier)} (${info.score}/100)</b> · Thời gian ước tính để bẻ khóa: <b>${esc(info.crack)}</b>`;
      if (list) list.innerHTML = info.checks.map((c) => `<span class="sec-chk ${c.ok ? "ok" : ""}">${c.ok ? "✓" : "○"} ${esc(c.label)}</span>`).join("");
      if (pill) {
        pill.textContent = pwDone ? "✓ Đạt chuẩn" : "Cần >= 85 điểm";
        pill.className = `chip mono ${pwDone ? "chip-ok" : "chip-amber"}`;
      }
      const allPill = container.querySelector("#sec-all-pill");
      if (allPill) {
        const done = (pwDone ? 1 : 0) + Object.keys(answers).length;
        const total = 1 + EMAILS.length;
        allPill.textContent = `${done}/${total} hoàn thành`;
        allPill.className = `chip mono ${done >= total ? "chip-ok" : "chip-ink"}`;
      }
      notifyProg();
    }

    function draw() {
      const total = 1 + EMAILS.length;
      const done = (pwDone ? 1 : 0) + Object.keys(answers).length;
      container.innerHTML = `
        <div class="lab-shell">
          <div class="lab-top">
            <div>
              <span class="chip chip-magenta" style="margin-bottom:6px">Phòng thí nghiệm An ninh mạng</span>
              <h3 class="mb-0">2 thử thách thực chiến bảo vệ tài khoản</h3>
              <p class="small muted mb-0 mt-1">Tất cả chỉ chạy cục bộ trên trình duyệt — bạn không nên gõ mật khẩu thật đang dùng nhé!</p>
            </div>
            <span class="chip mono ${done >= total ? "chip-ok" : "chip-ink"}" id="sec-all-pill">${done}/${total} hoàn thành</span>
          </div>

          <!-- Mission 1: Password -->
          <div class="card card-pad-sm mt-2" style="background:var(--paper)">
            <div class="flex-between mb-1">
              <b>Nhiệm vụ 1: Thử tạo mật khẩu đạt >= 85 điểm (Passphrase)</b>
              <span class="chip mono ${pwDone ? "chip-ok" : "chip-amber"}" id="sec-pw-pill">${pwDone ? "✓ Đạt chuẩn" : "Cần >= 85 điểm"}</span>
            </div>
            <div class="flex" style="gap:8px">
              <input type="${pwShow ? "text" : "password"}" class="input mono" id="sec-pw-inp" value="${esc(pwVal)}" placeholder="Gợi ý kiểu Passphrase: CaPheSua@2026!DaLat">
              <button type="button" class="btn btn-ghost btn-sm" id="sec-pw-eye">${pwShow ? "Ẩn" : "Hiện"}</button>
              <button type="button" class="btn btn-ghost btn-sm" id="sec-pw-sample">Ví dụ mạnh</button>
            </div>
            <div class="progress mt-2" style="height:8px"><span id="sec-pw-bar" style="width:0%"></span></div>
            <div class="small mt-1" id="sec-pw-meta"></div>
            <div class="sec-chk-grid mt-2" id="sec-pw-checks"></div>
          </div>

          <!-- Mission 2: Phishing -->
          <div class="mt-3">
            <div class="flex-between mb-1">
              <b>Nhiệm vụ 2: Thanh tra 3 email thực tế — di chuột lên đường link để soi URL thật!</b>
              <span class="small muted mono" id="sec-hover-url">Di chuột vào link màu xanh để xem URL thật</span>
            </div>
            <div class="grid" style="gap:12px">
              ${EMAILS.map((em, idx) => {
                const picked = answers[em.id];
                const isRight = picked !== undefined && ((picked === "phishing") === em.isPhishing);
                return `
                <article class="sec-email ${picked ? (isRight ? "is-right" : "is-wrong") : ""}">
                  <div class="flex-between small">
                    <div><b>${esc(em.fromName)}</b> <span class="mono muted">&lt;${esc(em.fromAddr)}&gt;</span></div>
                    <span class="chip chip-ink">Email #${idx + 1}</span>
                  </div>
                  <div class="mt-1"><b>${esc(em.subject)}</b></div>
                  <p class="small muted mb-1 mt-1">${esc(em.body)}</p>
                  <button type="button" class="sec-fake-link mono small" data-url="${esc(em.realUrl)}">🔗 ${esc(em.linkText)}</button>
                  <div class="flex flex-wrap mt-2" style="gap:8px">
                    <button type="button" class="btn btn-sm ${picked === "safe" ? "btn-excel" : "btn-ghost"}" data-vote="safe" data-em="${em.id}">✓ Email an toàn</button>
                    <button type="button" class="btn btn-sm ${picked === "phishing" ? "btn-danger" : "btn-ghost"}" data-vote="phishing" data-em="${em.id}">⚠ Lừa đảo (Phishing)</button>
                  </div>
                  ${picked ? `<div class="explain mt-2 mb-0"><b>${isRight ? "✓ Chính xác!" : "✗ Coi chừng bị lừa!"}</b> ${esc(em.explain)}</div>` : ""}
                </article>`;
              }).join("")}
            </div>
          </div>
        </div>`;

      const inp = container.querySelector("#sec-pw-inp");
      inp.addEventListener("input", () => { pwVal = inp.value; renderPwOnly(); });
      container.querySelector("#sec-pw-eye").onclick = () => { pwShow = !pwShow; inp.type = pwShow ? "text" : "password"; container.querySelector("#sec-pw-eye").textContent = pwShow ? "Ẩn" : "Hiện"; };
      container.querySelector("#sec-pw-sample").onclick = () => { pwShow = true; pwVal = "TraSua@2026!MuonQuaMon"; inp.type = "text"; inp.value = pwVal; container.querySelector("#sec-pw-eye").textContent = "Ẩn"; renderPwOnly(); };
      const hoverBar = container.querySelector("#sec-hover-url");
      container.querySelectorAll("[data-url]").forEach((btn) => {
        const show = () => {
          hoverBar.innerHTML = `🔍 URL thật: <b style="color:var(--danger)">${esc(btn.dataset.url)}</b>`;
        };
        btn.addEventListener("mouseenter", show);
        btn.addEventListener("focus", show);
        btn.addEventListener("click", show);
      });
      container.querySelectorAll("[data-vote]").forEach((btn) => {
        btn.onclick = () => {
          const id = btn.dataset.em;
          const vote = btn.dataset.vote;
          answers[id] = vote;
          const em = EMAILS.find((x) => x.id === id);
          const ok = (vote === "phishing") === em.isPhishing;
          THP.toast(ok ? "✓ Nhận diện chính xác!" : "✗ Chưa đúng — xem phần giải thích dưới email nhé!", ok ? "success" : "warn");
          draw();
        };
      });
      renderPwOnly();
      notifyProg();
    }

    draw();
    const api = {
      triggerTarget(target) {
        if (target === "sec-incognito") THP.toast("Ctrl+Shift+N: mở cửa sổ ẩn danh không lưu cookie/lịch sử!", "info");
        else if (target === "sec-url") THP.toast("Ctrl+L: bôi đen thanh địa chỉ để đọc kỹ tên miền gốc!", "info");
        else if (target === "sec-lock") THP.toast("Win+L: khóa máy ngay lập tức khi đứng dậy rời phòng máy!", "info");
      }
    };
    onHotkeysMount && onHotkeysMount(api);
    return api;
  }

  /* ---------- 5. Network & Academic Search Lab ---------- */
  function mountNetLab(container, { onProgress, onHotkeysMount }) {
    const URLS = [
      {
        id: "u1",
        parts: ["https://", "daotao.", "truong.edu.vn", "/lich-thi?hk=1"],
        answerIdx: 2,
        explain: "Tên miền gốc là truong.edu.vn (nằm ngay trước dấu '/'). Chấm đuôi .edu.vn xác nhận tổ chức giáo dục."
      },
      {
        id: "u2",
        parts: ["https://", "portal.hcmut.edu.vn.", "verify-sv.xyz", "/login"],
        answerIdx: 2,
        explain: "Coi chừng bẫy! Kẻ gian chèn chữ edu.vn ở phía trước để đánh lừa, nhưng tên miền THẬT trước dấu '/' là verify-sv.xyz!"
      },
      {
        id: "u3",
        parts: ["https://", "docs.", "microsoft.com", "/vi-vn/excel"],
        answerIdx: 2,
        explain: "microsoft.com là tên miền gốc của Microsoft; 'docs.' chỉ là subdomain (tên miền phụ)."
      }
    ];

    const DOCS = [
      { title: "Giáo trình Tin học đại cương — Chương Excel & Word", url: "https://lib.hust.edu.vn/docs/tin-hoc-dai-cuong.pdf", type: "pdf", edu: true, snippet: "Tài liệu chính thống gồm bài giảng, bài tập thực hành Office và câu hỏi ôn tập." },
      { title: "Đề cương học phần CSE122 — Tin học đại cương (2026)", url: "https://cs.uit.edu.vn/files/CSE122_de-cuong.pdf", type: "pdf", edu: true, snippet: "Chuẩn đầu ra, quy chuẩn trình bày báo cáo và rubric chấm điểm." },
      { title: "Top 10 khóa học tin học cấp tốc giảm 70% hôm nay!", url: "https://khoahoc-giare.shop/tin-hoc", type: "html", edu: false, snippet: "Quảng cáo bán khóa học, không có nguồn tham khảo học thuật." },
      { title: "Review mẹo học Word siêu nhanh cho người mới", url: "https://blogtonghop.vn/meo-word", type: "html", edu: false, snippet: "Bài blog tổng hợp chưa kiểm chứng trích dẫn." },
      { title: "Bài giảng An toàn thông tin cho sinh viên năm nhất", url: "https://fet.hcmus.edu.vn/slides/an-toan-thong-tin.pdf", type: "pdf", edu: true, snippet: "Hướng dẫn mật khẩu mạnh, phòng chống phishing và sao lưu 3-2-1." }
    ];

    const urlSolved = new Set();
    let searchDone = false;
    let query = "giáo trình tin học đại cương";

    function notifyProg() {
      const done = urlSolved.size + (searchDone ? 1 : 0);
      const total = URLS.length + 1;
      onProgress && onProgress({ done, total, completed: done >= total });
    }

    function filterDocs(q) {
      const ql = q.toLowerCase();
      let list = [...DOCS];
      if (ql.includes("site:.edu.vn") || ql.includes("site:edu.vn")) list = list.filter((d) => d.edu);
      if (ql.includes("filetype:pdf")) list = list.filter((d) => d.type === "pdf");
      if (ql.includes("-quảng") || ql.includes("-ads")) list = list.filter((d) => !d.snippet.toLowerCase().includes("quảng cáo"));
      return list;
    }

    function draw() {
      const total = URLS.length + 1;
      const done = urlSolved.size + (searchDone ? 1 : 0);
      const results = filterDocs(query);
      container.innerHTML = `
        <div class="lab-shell">
          <div class="lab-top">
            <div>
              <span class="chip chip-cyan" style="margin-bottom:6px">Phòng thí nghiệm Mạng & Tìm kiếm học thuật</span>
              <h3 class="mb-0">Soi đúng tên miền gốc & Lọc tài liệu PDF chuẩn</h3>
            </div>
            <span class="chip mono ${done >= total ? "chip-ok" : "chip-ink"}">${done}/${total} hoàn thành</span>
          </div>

          <div class="mt-2">
            <b>Nhiệm vụ 1: Bấm vào đúng mảnh là <span style="color:var(--danger)">TÊN MIỀN GỐC</span> của từng URL</b>
            <div class="grid mt-1" style="gap:10px">
              ${URLS.map((u, idx) => {
                const ok = urlSolved.has(u.id);
                return `<div class="card card-pad-sm" style="background:var(--paper);box-shadow:none">
                  <div class="small muted mb-1">URL #${idx + 1} ${ok ? '<span class="chip chip-ok" style="margin-left:6px">✓ Chính xác</span>' : ""}</div>
                  <div class="net-url-row mono">
                    ${u.parts.map((pt, pi) => `<button type="button" class="net-part ${ok && pi === u.answerIdx ? "is-correct" : ""}" data-uid="${u.id}" data-pi="${pi}">${esc(pt)}</button>`).join("")}
                  </div>
                  ${ok ? `<div class="explain mt-2 mb-0">${esc(u.explain)}</div>` : ""}
                </div>`;
              }).join("")}
            </div>
          </div>

          <div class="mt-3">
            <div class="flex-between mb-1">
              <b>Nhiệm vụ 2: Dùng toán tử <code>site:.edu.vn</code> hoặc <code>filetype:pdf</code> để lọc bỏ tin rác</b>
              <span class="chip mono ${searchDone ? "chip-ok" : "chip-amber"}">${searchDone ? "✓ Đã lọc chuẩn" : "Chưa dùng toán tử"}</span>
            </div>
            <div class="sb-formula-row">
              <input type="text" class="input mono" id="net-q" value="${esc(query)}" placeholder='VD: "tin học đại cương" site:.edu.vn filetype:pdf'>
              <button type="button" class="btn btn-word btn-sm" id="net-go">🔍 Tìm</button>
            </div>
            <div class="flex flex-wrap mt-1" style="gap:6px">
              <span class="small muted" style="align-self:center">Chèn nhanh:</span>
              ${["site:.edu.vn", "filetype:pdf", '"tin học đại cương"', "-quảng"].map((op) => `<button type="button" class="btn btn-ghost btn-sm mono" data-op="${esc(op)}" style="font-size:.74rem">+ ${esc(op)}</button>`).join("")}
            </div>
            <div class="mt-2 net-results">
              ${results.map((r) => `
                <div class="net-res">
                  <div class="small mono" style="color:${r.edu ? "var(--ok)" : "var(--ink-3)"}">${r.type === "pdf" ? "[PDF] " : ""}${esc(r.url)}</div>
                  <b>${esc(r.title)}</b>
                  <p class="small muted mb-0">${esc(r.snippet)}</p>
                </div>`).join("") || `<div class="small muted text-center" style="padding:18px">Không có kết quả khớp.</div>`}
            </div>
          </div>
        </div>`;

      container.querySelectorAll(".net-part").forEach((b) => {
        b.onclick = () => {
          const u = URLS.find((x) => x.id === b.dataset.uid);
          if (Number(b.dataset.pi) === u.answerIdx) {
            urlSolved.add(u.id);
            THP.toast("✓ Chuẩn! Bạn đã xác định đúng tên miền gốc.", "success");
            draw();
          } else {
            b.classList.add("sim-shake");
            setTimeout(() => b.classList.remove("sim-shake"), 420);
            THP.toast("Chưa đúng! Mẹo: đọc ngay TRƯỚC dấu '/' đầu tiên nhé.", "warn");
          }
        };
      });
      const qInp = container.querySelector("#net-q");
      const runSearch = () => {
        query = qInp.value.trim();
        if (/site:\.?edu\.vn|filetype:pdf/i.test(query)) {
          if (!searchDone) THP.toast("✓ Chuẩn dân IT! Kết quả đã lọc sạch chỉ còn tài liệu học thuật.", "success");
          searchDone = true;
        }
        draw();
      };
      container.querySelector("#net-go").onclick = runSearch;
      qInp.addEventListener("keydown", (e) => { if (e.key === "Enter") runSearch(); });
      container.querySelectorAll("[data-op]").forEach((b) => {
        b.onclick = () => {
          if (!qInp.value.includes(b.dataset.op)) qInp.value = (qInp.value + " " + b.dataset.op).trim();
          runSearch();
        };
      });
      notifyProg();
    }

    draw();
    const api = {
      triggerTarget(target) {
        if (target === "net-url") { container.querySelector("#net-q")?.focus(); THP.toast("Ctrl+L: nhảy lên thanh địa chỉ URL!", "info"); }
        else if (target === "net-tab") THP.toast("Ctrl+T: mở tab mới!", "info");
        else if (target === "net-reopen") THP.toast("Ctrl+Shift+T: khôi phục tab vừa lỡ tay đóng!", "info");
        else if (target === "net-find") THP.toast("Ctrl+F: tìm nhanh từ khóa trong trang hoặc file PDF!", "info");
      }
    };
    onHotkeysMount && onHotkeysMount(api);
    return api;
  }

  function mount(container, lesson, hooks = {}) {
    const lab = lesson.lab || { type: "office", sw: "Word" };
    if (lab.type === "win-explorer") return mountWinExplorer(container, hooks);
    if (lab.type === "security-lab") return mountSecurityLab(container, hooks);
    if (lab.type === "net-lab") return mountNetLab(container, hooks);
    if (lab.type === "excel-combo") {
      container.innerHTML = `<div id="ll-office-part"></div><div id="ll-sandbox-part"></div>`;
      const state = { aDone: 0, aTotal: (lab.steps || []).length, bDone: 0, bTotal: (lab.sandboxChallenges || []).length };
      const emit = () => {
        const done = state.aDone + state.bDone;
        const total = state.aTotal + state.bTotal;
        hooks.onProgress && hooks.onProgress({ done, total, completed: total > 0 && done >= total });
      };
      const api = mountOfficeLab(container.querySelector("#ll-office-part"), lesson, {
        onHotkeysMount: hooks.onHotkeysMount,
        onProgress: (p) => { state.aDone = p.done; state.aTotal = p.total; emit(); }
      });
      mountExcelSandbox(container.querySelector("#ll-sandbox-part"), lab.sandboxChallenges || [], (p) => {
        state.bDone = p.done; state.bTotal = p.total; emit();
      });
      return api;
    }
    return mountOfficeLab(container, lesson, hooks);
  }

  window.LESSON_LABS = { mount, evalExcelFormula };
})();
