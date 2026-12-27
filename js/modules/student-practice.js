/* Thực hành mô phỏng chuẩn văn phòng: 3 chế độ (Hướng dẫn / Tự tìm nút / Thi thật),
   hỗ trợ phím tắt thật, gõ công thức Excel thật & chấm điểm tự động */
(function () {
  if (!window.THP) return;
  const { esc, toast, skelRows, emptyHtml, qs, fmtDuration } = THP;

  const SHORTCUT_MAP = {
    "Ctrl+S": "btn-save",
    "Ctrl+B": "btn-bold",
    "Ctrl+I": "btn-italic",
    "Ctrl+U": "btn-underline",
    "Ctrl+E": "btn-align-center",
    "Ctrl+L": "btn-align-left",
    "Ctrl+J": "btn-justify",
    "Ctrl+Z": "btn-undo",
    "Ctrl+F": "btn-find",
    "Ctrl+P": "btn-print",
    "Ctrl+M": "btn-new-slide",
    "Alt+=": "btn-autosum",
    "Ctrl+Shift+L": "btn-filter",
    "F5": "btn-play",
    "Shift+F5": "btn-play-current"
  };

  let db, sw, practice = null, sim = null, keyHandler = null;
  let mode = "standard"; // guided | standard | exam
  let stepIdx = 0, mistakes = 0, hintsUsed = 0, seconds = 0, timer = null, finished = false, submitted = false, timedOut = false;
  const simEl = document.getElementById("pd-sim");

  function fmtMMSS(sec) {
    const s = Math.max(0, sec);
    return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }

  function calcScore() {
    const penMistake = mode === "exam" ? 0.5 : 0.3;
    const penHint = mode === "guided" ? 0 : 0.5;
    const penTime = timedOut ? 1.0 : 0;
    return Math.max(0, Math.round((10 - mistakes * penMistake - hintsUsed * penHint - penTime) * 10) / 10);
  }

  function syncTopHud() {
    const timerEl = document.getElementById("pd-timer");
    const mEl = document.getElementById("pd-mistakes");
    const scEl = document.getElementById("pd-score");
    if (mEl) mEl.textContent = String(mistakes);
    if (scEl) scEl.textContent = calcScore().toFixed(1);
    if (timerEl) {
      if (mode === "exam" && practice?.timeLimitSec) {
        const left = Math.max(0, practice.timeLimitSec - seconds);
        timerEl.textContent = `${fmtMMSS(left)}`;
        timerEl.parentElement.className = `chip mono ${left <= 30 ? "chip-danger" : "chip-amber"}`;
      } else {
        timerEl.textContent = fmtMMSS(seconds);
        timerEl.parentElement.className = "chip chip-ink mono";
      }
    }
    const hintBtn = document.getElementById("pd-hint");
    if (hintBtn) {
      hintBtn.disabled = mode === "exam" || finished;
      hintBtn.title = mode === "exam" ? "Chế độ Thi thật đã khóa gợi ý!" : "Hiện gợi ý cho bước hiện tại";
      hintBtn.textContent = mode === "exam" ? "🔒 Gợi ý (Thi)" : "💡 Gợi ý";
    }
  }

  function startTimer() {
    stopTimer();
    timer = setInterval(() => {
      seconds++;
      if (mode === "exam" && practice?.timeLimitSec && seconds >= practice.timeLimitSec && !finished) {
        timedOut = true;
        toast("⏰ Hết thời gian làm bài! Điểm bị trừ 1.0đ — hãy hoàn thành nốt các bước để nộp.", "error");
      }
      syncTopHud();
    }, 1000);
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

  function renderSteps() {
    const total = practice.steps.length;
    document.getElementById("pd-count").textContent = `${stepIdx}/${total}`;
    document.getElementById("pd-bar").style.width = (stepIdx / total) * 100 + "%";
    document.getElementById("pd-steps").innerHTML = practice.steps.map((s, i) => {
      const isFormula = s.inputType === "formula";
      return `
      <div class="step-item ${i < stepIdx ? "done" : i === stepIdx ? "current" : ""}">
        <span class="step-n">${i < stepIdx ? "✓" : i + 1}</span>
        <div>
          <div class="step-txt">${esc(s.instruction)} ${isFormula ? '<span class="chip chip-excel" style="font-size:.66rem;padding:1px 6px">Gõ fx</span>' : ""}</div>
          ${i === stepIdx && !finished ? `<div class="step-hint" id="pd-live-hint" style="display:none">💡 ${esc(s.hint)}</div>` : ""}
        </div>
      </div>`;
    }).join("");

    if (!finished && stepIdx < total) {
      if (mode === "guided") sim.highlight(practice.steps[stepIdx].target, true);
      else sim.resetHighlight();
    } else {
      sim.resetHighlight();
    }
    syncTopHud();
  }

  function advanceStep(target, msg) {
    sim.markDone(target);
    stepIdx++;
    renderSteps();
    if (msg) toast(msg, "success");
    if (stepIdx >= practice.steps.length) finish();
  }

  function registerMistake(el, message) {
    mistakes++;
    if (el) { el.classList.add("sim-shake"); setTimeout(() => el.classList.remove("sim-shake"), 450); }
    syncTopHud();
    toast(message || `Chưa đúng bước ${stepIdx + 1}. Đọc kỹ yêu cầu bên phải nhé!`, "warn");
  }

  function finish() {
    finished = true;
    stopTimer();
    sim.resetHighlight();
    const score = calcScore();
    const modeLabel = mode === "exam" ? "Thi thật" : mode === "guided" ? "Hướng dẫn" : "Tự tìm nút";
    document.getElementById("pd-submit-zone").innerHTML = `
      <hr class="rule" style="margin:16px 0">
      <div class="text-center">
        <div style="font-size:2rem">${score >= 8 ? "🏆" : score >= 5 ? "🎉" : "💪"}</div>
        <b>Hoàn thành cả ${practice.steps.length} bước!</b>
        <div class="mono mt-1" style="font-size:1.35rem;font-weight:800;color:${score >= 8 ? "var(--ok)" : score >= 5 ? "var(--warn)" : "var(--danger)"}">Điểm tự chấm: ${score.toFixed(1)} / 10</div>
        <p class="small muted mt-1">${modeLabel} · ${fmtDuration(seconds)} · ${mistakes} sai · ${hintsUsed} gợi ý</p>
        <button type="button" class="btn btn-excel" id="pd-submit" style="width:100%">📤 Nộp bài cho giảng viên</button>
        <a class="small mt-1" style="display:block" href="student-submission-result.html">Xem các bài đã nộp →</a>
      </div>`;
    document.getElementById("pd-submit").onclick = submit;
    toast(`Hoàn thành! Điểm dự kiến: ${score.toFixed(1)}/10`, "success");
    syncTopHud();
  }

  async function submit() {
    if (submitted) return;
    const me = THP.user();
    const btn = document.getElementById("pd-submit");
    btn.disabled = true; btn.textContent = "Đang nộp…";
    const autoScore = calcScore();
    const sub = await API.create("submissions", {
      practiceId: practice.id, studentId: me.id, status: "pending", score: null, autoScore,
      mode, feedback: "", stepsDone: stepIdx, stepsTotal: practice.steps.length, durationSec: seconds,
      mistakes, hintsUsed, submittedAt: new Date().toISOString(), gradedAt: null
    });
    submitted = true;
    const teachers = (API.snapshot().users || []).filter((u) => u.role === "teacher" && u.status === "active");
    for (const t of teachers) await THP.notify(t.id, `${me.name} vừa nộp bài "${practice.title}" (tự chấm ${autoScore.toFixed(1)}đ · ${mode}) — chờ chấm.`, "info");
    THP.openModal(`
      <div class="modal-head"><h3>📤 Đã nộp bài thành công</h3></div>
      <div class="modal-body text-center">
        <div style="font-size:2.6rem">✅</div>
        <p><b>${esc(practice.title)}</b> đang chờ giảng viên chấm.</p>
        <div class="grid grid-4 small mt-2" style="gap:8px">
          <div class="card card-pad-sm"><b class="mono" style="font-size:1.15rem;color:var(--excel)">${autoScore.toFixed(1)}</b><br><span class="muted">Tự chấm</span></div>
          <div class="card card-pad-sm"><b class="mono" style="font-size:1.15rem">${fmtDuration(seconds)}</b><br><span class="muted">Thời gian</span></div>
          <div class="card card-pad-sm"><b class="mono" style="font-size:1.15rem">${mistakes}</b><br><span class="muted">Lần sai</span></div>
          <div class="card card-pad-sm"><b class="mono" style="font-size:1.15rem">${hintsUsed}</b><br><span class="muted">Gợi ý</span></div>
        </div>
        <p class="small muted mt-2">Mã bài nộp: <code class="kbd">${esc(sub.id)}</code></p>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-ghost" data-stay>Luyện bài khác</button>
        <a class="btn btn-word" href="student-submission-result.html">Xem kết quả nộp bài</a>
      </div>`);
    document.querySelector("[data-stay]").onclick = THP.closeModal;
    btn.textContent = "✓ Đã nộp — chờ chấm";
  }

  function handleTarget(target, el) {
    if (finished || submitted) { sim.apply(target); return; }
    const step = practice.steps[stepIdx];
    const expected = step.target;

    // Allow exploring Ribbon tabs without mistake penalty unless the tab itself is explicitly required
    if (target.startsWith("tab-") && !expected.startsWith("tab-")) {
      sim.apply(target);
      if (mode === "guided") sim.highlight(expected, false);
      return;
    }

    // Formula input step: clicking formula bar just focuses it so user can type!
    if (step.inputType === "formula" && target === "formula-bar") {
      sim.focusFormulaBar();
      return;
    }

    if (target === expected) {
      sim.apply(target);
      advanceStep(target);
    } else {
      registerMistake(el, `Chưa đúng bước ${stepIdx + 1} (${mode === "standard" ? "thử kiểm tra tab khác trên Ribbon!" : "đọc kỹ yêu cầu nhé!"}).`);
    }
  }

  function bindKeyboard() {
    if (keyHandler) document.removeEventListener("keydown", keyHandler);
    keyHandler = (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable) return;
      if (!practice || finished) return;
      const keyName = e.key.length === 1 ? e.key.toUpperCase() : e.key;
      const combo = (e.ctrlKey ? "Ctrl+" : "") + (e.altKey ? "Alt+" : "") + (e.shiftKey ? "Shift+" : "") + keyName;
      const mapped = SHORTCUT_MAP[combo];
      if (!mapped) return;
      const target = practice.steps[stepIdx]?.target;
      if (mapped === target) {
        e.preventDefault();
        sim.apply(mapped);
        advanceStep(mapped, `⌨ Phím tắt ${combo} chính xác!`);
      } else {
        e.preventDefault();
        registerMistake(null, `Phím tắt ${combo} chưa đúng yêu cầu bước ${stepIdx + 1}.`);
      }
    };
    document.addEventListener("keydown", keyHandler);
  }

  function loadPractice(pid) {
    practice = db.practices.find((p) => p.id === pid);
    if (!practice) return;
    stepIdx = 0; mistakes = 0; hintsUsed = 0; seconds = 0; finished = false; submitted = false; timedOut = false;

    document.getElementById("pd-submit-zone").innerHTML = "";
    document.getElementById("pd-title").textContent = practice.title;
    document.getElementById("pd-desc").textContent = practice.description;
    const lvBadge = document.getElementById("pd-level-badge");
    if (lvBadge) {
      lvBadge.textContent = `${practice.level} · ${practice.steps.length} bước${practice.timeLimitSec ? " · " + fmtMMSS(practice.timeLimitSec) : ""}`;
      lvBadge.className = `chip mono ${practice.level === "Nâng cao" ? "chip-danger" : practice.level === "Trung bình" ? "chip-amber" : "chip-excel"}`;
    }
    const scEl = document.getElementById("pd-scenario");
    if (scEl) {
      if (practice.scenario) {
        scEl.style.display = "block";
        scEl.innerHTML = `<span class="ls-sc-label mono">🎬 TÌNH HUỐNG THỰC TẾ</span><p class="small mb-0">${esc(practice.scenario)}</p>`;
      } else {
        scEl.style.display = "none";
      }
    }

    const swShort = db.softwaretitles.find((s) => s.id === practice.softwareId)?.short || "Word";
    sim = SIM.mount(simEl, swShort);
    sim.onClick((target, el) => handleTarget(target, el));
    sim.onFormulaSubmit(({ raw, res }) => {
      if (finished || submitted) return;
      const step = practice.steps[stepIdx];
      if (!step) return;
      if (step.inputType === "formula") {
        if (!res.ok) {
          registerMistake(simEl.querySelector("#sim-formula"), `Công thức lỗi: ${res.error}`);
        } else if (res.isText) {
          registerMistake(simEl.querySelector("#sim-formula"), "Thiếu dấu '=' ở đầu công thức! Excel đang coi đây là chữ thường.");
        } else if (step.expectFn && res.fn !== step.expectFn) {
          registerMistake(simEl.querySelector("#sim-formula"), `Cần dùng hàm ${step.expectFn} (bạn vừa nhập ${res.fn}).`);
        } else {
          advanceStep("formula-bar", `✓ Công thức ${raw} = ${res.value} chính xác!`);
        }
      } else if (step.target === "formula-bar") {
        advanceStep("formula-bar", "✓ Đã xác nhận công thức trên thanh fx!");
      }
    });

    bindKeyboard();
    renderSteps();
    startTimer();
    history.replaceState(null, "", "?practice=" + practice.id);
  }

  function renderSelect() {
    const list = db.practices.filter((p) => p.softwareId === sw && p.status === "published");
    const sel = document.getElementById("pd-practice");
    sel.innerHTML = list.map((p) => `<option value="${p.id}">[${esc(p.level)}] ${esc(p.title)} (${p.steps.length} bước)</option>`).join("");
    if (list.length) loadPractice(list[0].id);
    else { stopTimer(); simEl.innerHTML = emptyHtml("Chưa có bài thực hành cho phần mềm này", "Giảng viên sẽ sớm bổ sung.", "⌨"); document.getElementById("pd-steps").innerHTML = ""; }
  }

  async function init() {
    simEl.innerHTML = skelRows(5);
    db = API.snapshot();
    const wantPractice = qs("practice");
    const fromQuery = wantPractice && db.practices.find((p) => p.id === wantPractice);
    sw = fromQuery ? fromQuery.softwareId : (THP.prefs().defaultSoftware || "sw1");
    const tabsEl = document.getElementById("pd-tabs");
    tabsEl.innerHTML = db.softwaretitles.map((s) => `
      <button type="button" class="tab-btn ${s.id === sw ? "on" : ""}" data-sw="${s.id}" style="--tab-color:${s.color}">
        <span class="soft-ico" style="background:${s.color};width:24px;height:24px;font-size:.7rem;border-radius:6px;box-shadow:none">${s.letter}</span>${esc(s.short)}
      </button>`).join("");
    tabsEl.querySelectorAll("[data-sw]").forEach((b) => b.onclick = async () => {
      if (!finished && stepIdx > 0) {
        const ok = await THP.confirm({ title: "Đổi phần mềm?", message: "Tiến độ bài đang làm sẽ mất. Tiếp tục chứ?", okText: "Đổi tab" });
        if (!ok) return;
      }
      sw = b.dataset.sw;
      tabsEl.querySelectorAll(".tab-btn").forEach((x) => x.classList.toggle("on", x === b));
      renderSelect();
    });

    document.querySelectorAll("[data-mode]").forEach((b) => b.onclick = () => {
      mode = b.dataset.mode;
      document.querySelectorAll("[data-mode]").forEach((x) => x.classList.toggle("on", x === b));
      toast(
        mode === "exam" ? "🔴 Chế độ Thi thật: Đã tắt gợi ý & bật đồng hồ đếm ngược!" :
        mode === "guided" ? "🟢 Chế độ Hướng dẫn: Hiện vòng sáng vàng dẫn từng nút." :
        "🟡 Chế độ Tự tìm nút: Không hiện vòng sáng — tự tìm đúng tab và công cụ!",
        "info"
      );
      if (practice) renderSteps();
    });

    document.getElementById("pd-practice").onchange = async (e) => {
      if (!finished && stepIdx > 0) {
        const ok = await THP.confirm({ title: "Đổi bài thực hành?", message: "Tiến độ bài đang làm sẽ mất. Tiếp tục chứ?", okText: "Đổi bài" });
        if (!ok) { e.target.value = practice.id; return; }
      }
      loadPractice(e.target.value);
    };
    document.getElementById("pd-reset").onclick = async () => {
      if (stepIdx > 0 && !finished) {
        const ok = await THP.confirm({ title: "Làm lại từ đầu?", message: "Toàn bộ bước đã làm, điểm và thời gian sẽ đặt lại.", okText: "Làm lại", danger: true });
        if (!ok) return;
      }
      loadPractice(practice.id);
      toast("Đã đặt lại bài thực hành.", "info");
    };
    document.getElementById("pd-hint").onclick = () => {
      if (mode === "exam") { toast("Chế độ Thi thật không cho xem gợi ý!", "warn"); return; }
      const h = document.getElementById("pd-live-hint");
      if (h) {
        if (h.style.display === "none") { hintsUsed++; h.style.display = "block"; syncTopHud(); }
        else h.style.display = "none";
      } else toast("Bài đã hoàn thành, không cần gợi ý nữa!", "info");
    };

    renderSelect();
    if (fromQuery) { document.getElementById("pd-practice").value = fromQuery.id; loadPractice(fromQuery.id); }
    window.THP_AI?.mountPracticeAI(document.getElementById("pd-ai-zone"), () => practice);
  }
  init();
  window.addEventListener("beforeunload", stopTimer);
})();
