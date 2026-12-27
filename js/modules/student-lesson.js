/* Bài giảng tương tác & thực hành trực tiếp */
(function () {
  if (!window.THP) return;
  const { esc, icon, toast, skelRows, emptyHtml, qs } = THP;
  const CH_SW = { ch1: "Word", ch2: "Excel", ch3: "PowerPoint", ch4: "Windows", ch5: "Mạng & Internet", ch6: "An toàn thông tin" };
  const TIME_KEY = "thp_study_time";
  const REVIEW_KEY = "thp_chapter_reviews";

  const CHAPTER_REVIEW_BANK = {
    ch3: [
      { q: "Phím tắt nào dùng để thêm một slide mới trong PowerPoint?", options: ["Ctrl+N", "Ctrl+M", "Ctrl+S", "F5"], answer: 1, explain: "Ctrl+M thêm slide mới vào bài trình chiếu hiện tại." },
      { q: "Để chạy trình chiếu từ slide đầu tiên, ta bấm phím nào?", options: ["F2", "F5", "Esc", "Ctrl+P"], answer: 1, explain: "F5 bắt đầu trình chiếu từ đầu; Shift+F5 chiếu từ slide hiện tại." }
    ],
    ch4: [
      { q: "Phím tắt nào mở nhanh File Explorer trong Windows?", options: ["Win+E", "Win+R", "Ctrl+E", "Alt+Tab"], answer: 0, explain: "Win+E mở nhanh cửa sổ File Explorer." },
      { q: "Phím tắt nào dùng để đổi tên tệp hoặc thư mục đang chọn?", options: ["F5", "F2", "Delete", "Ctrl+Z"], answer: 1, explain: "F2 cho phép đổi tên tệp/thư mục nhanh." }
    ],
    ch5: [
      { q: "Mạng cục bộ trong phạm vi một tòa nhà hoặc phòng máy gọi là gì?", options: ["WAN", "LAN", "VPN", "URL"], answer: 1, explain: "LAN (Local Area Network) là mạng cục bộ phạm vi hẹp." },
      { q: "Toán tử nào giúp Google chỉ tìm tài liệu PDF?", options: ["type:pdf", "filetype:pdf", "site:pdf", "format:pdf"], answer: 1, explain: "filetype:pdf lọc chính xác các tệp định dạng PDF." }
    ]
  };

  let db, lessons, current = null, labApi = null, keyHandler = null, studyTimer = null;
  let searchText = "";
  let labCompleted = false;
  let quizAnswers = {};

  function getStudyMap() {
    try { return JSON.parse(localStorage.getItem(TIME_KEY) || "{}"); } catch (e) { return {}; }
  }
  function getStudiedSec(uid, lid) {
    return Number(getStudyMap()[`${uid}_${lid}`] || 0);
  }
  function addStudiedSec(uid, lid, sec = 1) {
    const map = getStudyMap();
    const k = `${uid}_${lid}`;
    map[k] = Number(map[k] || 0) + sec;
    localStorage.setItem(TIME_KEY, JSON.stringify(map));
    return map[k];
  }
  function fmtMMSS(sec) {
    const m = Math.floor(sec / 60), s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  function hasReviewedChapter(uid, chId) {
    try {
      const map = JSON.parse(localStorage.getItem(REVIEW_KEY) || "{}");
      return !!(map[uid] && map[uid][chId]);
    } catch (e) { return false; }
  }
  function markReviewedChapter(uid, chId) {
    try {
      const map = JSON.parse(localStorage.getItem(REVIEW_KEY) || "{}");
      map[uid] = map[uid] || {};
      map[uid][chId] = true;
      localStorage.setItem(REVIEW_KEY, JSON.stringify(map));
    } catch (e) { /* ignore */ }
  }

  function calcLessonMinutes(l) {
    if (!l) return 1;
    const text = [l.summary || "", l.scenario || "", ...(l.sections || []).map((s) => `${s.h || ""} ${s.p || ""} ${(s.bullets || []).join(" ")}`)].join(" ").trim();
    const words = text ? text.split(/\s+/).length : 0;
    const est = Math.ceil(words / 180);
    return Math.max(1, Math.min(l.duration || 10, est || 1));
  }

  function isDone(lid) {
    const me = THP.user();
    return db.progress.some((p) => p.userId === me.id && p.lessonId === lid && p.done);
  }

  function labTag(l) {
    const t = l.lab?.type || "office";
    if (t === "excel-combo") return "Excel + Sandbox";
    if (t === "win-explorer") return "File Explorer";
    if (t === "security-lab") return "An ninh mạng";
    if (t === "net-lab") return "URL & Search";
    return l.lab?.sw || CH_SW[l.chapterId] || "Thực hành";
  }

  function renderList() {
    const totalChip = document.getElementById("ls-total-chip");
    const doneCnt = lessons.filter((l) => isDone(l.id)).length;
    if (totalChip) totalChip.textContent = `${doneCnt}/${lessons.length}`;

    const q = searchText.trim().toLowerCase();
    const filtered = q
      ? lessons.filter((l) => `${l.title} ${l.summary} ${l.badge || ""}`.toLowerCase().includes(q))
      : lessons;

    const byCh = {};
    filtered.forEach((l) => { (byCh[l.chapterId] = byCh[l.chapterId] || []).push(l); });

    const html = Object.entries(byCh).map(([chid, ls]) => {
      const ch = db.chapters.find((c) => c.id === chid);
      if (!ch) return "";
      return `<div class="mb-2">
        <div class="mono small mb-1" style="color:${ch.color};font-weight:700">${esc(ch.code)} · ${esc(ch.title)}</div>
        ${ls.map((l) => {
          const active = current?.id === l.id;
          return `<button type="button" class="menu-item ls-item ${active ? "active" : ""}" data-l="${l.id}"
            style="${active ? `background:color-mix(in srgb,${ch.color} 12%,transparent);color:${ch.color};font-weight:700` : ""};border-radius:9px">
            <span style="flex:none">${isDone(l.id) ? "✅" : "📘"}</span>
            <span style="flex:1;line-height:1.3">${esc(l.title)}<br><span class="small muted" style="font-weight:400;font-size:.73rem">${calcLessonMinutes(l)} phút · ⌨ ${esc(labTag(l))}</span></span>
          </button>`;
        }).join("")}
      </div>`;
    }).join("");

    document.getElementById("ls-list").innerHTML = html || `<p class="small muted mb-0">Không tìm thấy bài phù hợp.</p>`;
    document.querySelectorAll("[data-l]").forEach((b) => b.onclick = () => trySwitchLesson(b.dataset.l));
  }

  function trySwitchLesson(lid) {
    const target = lessons.find((l) => l.id === lid);
    if (!target) return;
    const me = THP.user();
    if (!current || target.chapterId === current.chapterId || hasReviewedChapter(me.id, current.chapterId) || isDone(current.id) || labCompleted) {
      load(lid);
      return;
    }
    const ch = db.chapters.find((c) => c.id === current.chapterId);
    const quiz = db.quizzes.find((q) => q.chapterId === current.chapterId);
    const fallback = current.miniQuiz?.length ? current.miniQuiz : (CHAPTER_REVIEW_BANK[current.chapterId] || CHAPTER_REVIEW_BANK.ch3);
    const questions = (quiz?.questions?.length ? quiz.questions : fallback).slice(0, 3);

    const { el, close } = THP.openModal(`
      <div class="modal-head">
        <h3>📝 Ôn tập nhanh trước khi đổi chương</h3>
        <button type="button" class="btn btn-ghost btn-icon btn-sm" data-x aria-label="Đóng">${icon("x", 16)}</button>
      </div>
      <div class="modal-body">
        <p class="small muted mb-2">Bạn chuẩn bị rời <b>${esc(ch?.code || "")} · ${esc(ch?.title || "")}</b>. Trả lời đúng tối thiểu <b>${Math.ceil(questions.length / 2)}/${questions.length}</b> câu để mở khóa chuyển chương (hoặc hoàn thành bài thực hành trong trang!):</p>
        <div id="ch-rev-qs">
          ${questions.map((q, qi) => `
            <div class="mb-2" data-q="${qi}">
              <div class="small mb-1"><b>Câu ${qi + 1}:</b> ${esc(q.q)}</div>
              ${q.options.map((opt, oi) => `
                <label class="flex small" style="gap:8px;padding:5px 8px;border-radius:8px;cursor:pointer;border:1px solid var(--line);margin-bottom:4px">
                  <input type="radio" name="rev_${qi}" value="${oi}"> <span>${esc(opt)}</span>
                </label>`).join("")}
              <div class="small" data-exp="${qi}" style="display:none"></div>
            </div>`).join("")}
        </div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-ghost" data-stay>Ở lại chương này</button>
        <button type="button" class="btn btn-word" data-check>Kiểm tra & Chuyển chương</button>
      </div>`);

    el.querySelector("[data-x]").onclick = close;
    el.querySelector("[data-stay]").onclick = close;
    el.querySelector("[data-check]").onclick = () => {
      let correct = 0, answered = 0;
      questions.forEach((q, qi) => {
        const picked = el.querySelector(`input[name="rev_${qi}"]:checked`);
        const expEl = el.querySelector(`[data-exp="${qi}"]`);
        if (picked) answered++;
        const ok = picked && Number(picked.value) === q.answer;
        if (ok) correct++;
        expEl.style.display = "block";
        expEl.innerHTML = ok
          ? `<span style="color:var(--ok);font-weight:600">✓ Chính xác!</span> <span class="muted">${esc(q.explain)}</span>`
          : `<span style="color:var(--danger);font-weight:600">✗ Chưa đúng.</span> <span class="muted">${esc(q.explain)}</span>`;
      });
      if (answered < questions.length) {
        toast("Vui lòng chọn đáp án cho tất cả câu hỏi ôn tập.", "warn");
        return;
      }
      const need = Math.ceil(questions.length / 2);
      if (correct >= need) {
        markReviewedChapter(me.id, current.chapterId);
        toast(`Đạt ${correct}/${questions.length} câu ôn tập! Đang chuyển chương…`, "success");
        setTimeout(() => { close(); load(lid); }, 650);
      } else {
        toast(`Bạn mới đúng ${correct}/${questions.length} câu (cần >= ${need}). Xem giải thích và chọn lại nhé!`, "error");
      }
    };
  }

  function bindKeyboard() {
    if (keyHandler) document.removeEventListener("keydown", keyHandler);
    keyHandler = (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (!current?.hotkeys?.length) return;
      const keyName = e.key.length === 1 ? e.key.toUpperCase() : e.key;
      const combo = (e.ctrlKey ? "Ctrl+" : "") + (e.altKey ? "Alt+" : "") + (e.shiftKey ? "Shift+" : "") + keyName;
      const hit = current.hotkeys.find((h) => h.keys.toLowerCase() === combo.toLowerCase());
      if (hit) {
        e.preventDefault();
        if (labApi && labApi.triggerTarget) labApi.triggerTarget(hit.target);
        toast(`${hit.keys} — ${hit.action} ✓`, "success");
      }
    };
    document.addEventListener("keydown", keyHandler);
  }

  function renderMiniQuiz(container, questions) {
    if (!container || !questions?.length) return;
    const total = questions.length;
    const answered = Object.keys(quizAnswers).length;
    const correct = questions.reduce((sum, q, i) => sum + (quizAnswers[i] === q.answer ? 1 : 0), 0);

    container.innerHTML = `
      <div class="card mt-2" id="sec-quiz">
        <div class="card-title">
          <h3>⚡ Kiểm tra nhanh hiểu bài</h3>
          <span class="chip mono ${answered === total ? (correct === total ? "chip-ok" : "chip-amber") : "chip-ink"}">${answered === total ? `Kết quả ${correct}/${total}` : `${answered}/${total} câu`}</span>
        </div>
        <div class="grid" style="gap:16px">
          ${questions.map((q, qi) => {
            const pick = quizAnswers[qi];
            return `<div class="ls-mq-item">
              <p class="mb-1" style="font-weight:700;font-size:.92rem"><span class="sec-num">${String(qi + 1).padStart(2, "0")}</span>${esc(q.q)}</p>
              <div class="grid" style="gap:6px">
                ${q.options.map((opt, oi) => {
                  let cls = "quiz-opt ls-mq-opt";
                  if (pick !== undefined) {
                    if (oi === q.answer) cls += " correct";
                    else if (oi === pick) cls += " wrong";
                  }
                  return `<button type="button" class="${cls}" data-mq="${qi}" data-oi="${oi}" style="margin-bottom:0;padding:10px 13px">
                    <span class="opt-key">${"ABCD"[oi]}</span><span>${esc(opt)}</span>
                  </button>`;
                }).join("")}
              </div>
              ${pick !== undefined ? `<div class="explain mt-1 mb-0"><b>${pick === q.answer ? "✓ Chính xác!" : "✗ Chưa đúng:"}</b> ${esc(q.explain)}</div>` : ""}
            </div>`;
          }).join("")}
        </div>
      </div>`;

    container.querySelectorAll("[data-mq]").forEach((btn) => {
      btn.onclick = () => {
        const qi = Number(btn.dataset.mq);
        const oi = Number(btn.dataset.oi);
        quizAnswers[qi] = oi;
        renderMiniQuiz(container, questions);
      };
    });
  }

  function load(lid) {
    current = lessons.find((l) => l.id === lid) || lessons[0];
    if (!current) {
      document.getElementById("ls-main").innerHTML = emptyHtml("Chưa có bài giảng", "Giảng viên sẽ sớm đăng bài.", "📘");
      return;
    }
    history.replaceState(null, "", "?lesson=" + current.id);
    const ch = db.chapters.find((c) => c.id === current.chapterId);
    const idx = lessons.indexOf(current);
    const done = isDone(current.id);
    const relatedPractice = db.practices.find((p) => p.chapterId === current.chapterId && p.status === "published");
    labCompleted = false;
    quizAnswers = {};

    const me = THP.user();
    const reqMin = calcLessonMinutes(current);
    const reqSec = reqMin * 60;
    let studiedSec = done ? Math.max(reqSec, getStudiedSec(me.id, current.id)) : getStudiedSec(me.id, current.id);

    const hasMiniQuiz = Array.isArray(current.miniQuiz) && current.miniQuiz.length > 0;
    const hotkeys = current.hotkeys || [];
    const secCount = (current.sections || []).length;
    const chPractices = db.practices.filter((p) => p.chapterId === current.chapterId && p.status === "published");
    const chQuiz = db.quizzes.find((q) => q.chapterId === current.chapterId);
    const quizAttempts = chQuiz ? db.quizAttempts.filter((a) => a.userId === me.id && a.quizId === chQuiz.id) : [];
    const bestQuiz = quizAttempts.sort((a, b) => b.score - a.score)[0];
    const reviewedCh = hasReviewedChapter(me.id, current.chapterId);
    let fontScale = 1;

    document.getElementById("ls-main").innerHTML = `
      <div class="ls-progress-card">
        <div class="flex-between small mb-1">
          <span>Tiến độ cuộn chương</span>
          <b class="mono" id="ls-scroll-pct">0%</b>
        </div>
        <div class="progress mb-2" style="height:6px"><span id="ls-scroll-bar" style="width:0%;background:var(--excel)"></span></div>
        <div class="flex-between small mb-1">
          <span>Thời gian đọc đã ghi nhận</span>
          <b class="mono" id="ls-timer-badge">${fmtMMSS(studiedSec)} / ${fmtMMSS(reqSec)}</b>
        </div>
        <div class="progress" style="height:6px"><span id="ls-time-bar" style="width:${Math.min(100, (studiedSec / reqSec) * 100)}%;background:var(--amber)"></span></div>
        <div class="small mt-1" id="ls-done-line" style="color:var(--excel);font-weight:700;display:${done ? "block" : "none"}">✓ Đã đọc xong bài này.</div>
      </div>

      <article class="card" id="ls-reader-card">
        <div class="small muted mb-1">Giáo trình CSE122 / ${esc(ch.code)} · ${esc(ch.title)}</div>
        <h2 style="font-size:clamp(1.35rem,2.4vw,1.8rem);margin-bottom:6px">${esc(current.title)}</h2>
        <div class="flex-between mb-3" style="flex-wrap:wrap;gap:10px">
          <div class="flex flex-wrap" style="gap:10px;align-items:center">
            <span class="small muted">Khoảng ${reqMin} phút đọc · ${secCount} mục</span>
            <div class="flex" style="gap:4px">
              <button type="button" class="ls-font-btn" id="ls-font-dec" title="Giảm cỡ chữ">A-</button>
              <button type="button" class="ls-font-btn" id="ls-font-inc" title="Tăng cỡ chữ">A+</button>
            </div>
            ${current.badge ? `<span class="chip chip-ink">${esc(current.badge)}</span>` : ""}
          </div>
          <div class="flex flex-wrap" style="gap:8px">
            <a class="btn btn-excel btn-sm" data-need-study="Thực hành" href="${relatedPractice ? `student-practice-do.html?practice=${esc(relatedPractice.id)}` : "#sec-lab"}" style="border-radius:10px">⌨ Vào Thực hành</a>
            <a class="btn btn-ppt btn-sm" data-need-study="Trắc nghiệm" href="${chQuiz ? `student-quiz.html?quiz=${esc(chQuiz.id)}` : "student-quiz.html"}" style="border-radius:10px">⚡ Vào Trắc nghiệm</a>
          </div>
        </div>

        ${chPractices.length ? `
          <div class="ls-attached-box mb-3">
            <div class="mono small mb-1" style="font-weight:700;letter-spacing:.06em;color:var(--violet)">BÀI THỰC HÀNH TƯƠNG TÁC ĐI KÈM CHƯƠNG NÀY</div>
            ${chPractices.map((p) => `
              <a class="ls-attached-link" data-need-study="Thực hành" href="student-practice-do.html?practice=${esc(p.id)}">
                <b>${esc(p.title)}</b> <span class="muted">(~${Math.ceil((p.timeLimitSec || 180) / 60)} phút · ${esc(p.level)})</span> — <b>Mở phòng thực hành →</b>
              </a>`).join("")}
          </div>` : ""}

        ${current.objectives?.length ? `
          <div class="ls-objectives mb-3" id="sec-obj">
            <div class="small" style="font-weight:800;margin-bottom:6px;text-transform:uppercase;letter-spacing:.06em;color:var(--excel)">🎯 Mục tiêu bài học</div>
            <ul class="check-list">
              ${current.objectives.map((o) => `<li>${esc(o)}</li>`).join("")}
            </ul>
          </div>` : ""}

        ${current.scenario ? `
          <div class="ls-scenario mb-3" id="sec-scenario">
            <span class="ls-sc-label mono">🎬 TÌNH HUỐNG THỰC TẾ</span>
            <p class="small mb-0" style="line-height:1.6">${esc(current.scenario)}</p>
          </div>` : ""}

        <div id="sec-theory">
          ${(current.sections || []).map((s, i) => `
            <section class="ls-section" id="sec-item-${i}">
              <h3><span class="sec-num">${esc(ch.order || 1)}.${i + 1}</span>${esc(s.h)}</h3>
              <p class="mb-1">${esc(s.p)}</p>
              ${s.bullets?.length ? `<ul class="ls-bullets">${s.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}
              ${s.code ? `<pre class="ls-code mono">${esc(s.code)}</pre>` : ""}
              ${s.tip ? `<div class="ls-callout is-tip mt-2"><b>💡 Mẹo nhanh</b> · ${esc(s.tip.replace(/^Mẹo nhanh:\s*/i, ""))}</div>` : ""}
              ${s.mistake ? `<div class="ls-callout is-mistake mt-2"><b>⚠ Lỗi hay gặp</b> · ${esc(s.mistake.replace(/^Lỗi hay gặp:\s*/i, ""))}</div>` : ""}
            </section>`).join("")}
        </div>

        ${current.realExample ? `
          <section class="mt-3" id="sec-example">
            <h3><span class="sec-num">★</span>${esc(current.realExample.title || "So sánh thực tế")}</h3>
            <div class="ls-compare mt-2">
              <div class="ls-cmp is-bad">
                <span class="chip chip-danger mb-1">✗ ${esc(current.realExample.badLabel || "Chưa chuẩn")}</span>
                <p class="small mb-0" style="line-height:1.55">${esc(current.realExample.bad)}</p>
              </div>
              <div class="ls-cmp is-good">
                <span class="chip chip-ok mb-1">✓ ${esc(current.realExample.goodLabel || "Chuẩn thực tế")}</span>
                <p class="small mb-0" style="line-height:1.55">${esc(current.realExample.good)}</p>
              </div>
            </div>
          </section>` : ""}
      </article>

      <section id="sec-lab"></section>

      ${hotkeys.length ? `
        <div class="card" id="sec-keys">
          <div class="card-title">
            <h3>🗝 Bảng phím tắt tương tác của bài</h3>
            <span class="small muted">Nhấn phím thật trên bàn phím hoặc bấm "Thử ngay"</span>
          </div>
          <div class="table-wrap" style="box-shadow:none">
            <table class="table" style="min-width:420px">
              <thead><tr><th>Phím tắt</th><th>Tác dụng thực tế</th><th>Thử ngay</th></tr></thead>
              <tbody>
                ${hotkeys.map((h) => `<tr>
                  <td><span class="kbd">${esc(h.keys)}</span></td>
                  <td>${esc(h.action)}</td>
                  <td><button type="button" class="btn btn-ghost btn-sm" data-try="${esc(h.target)}" data-keys="${esc(h.keys)}" data-action="${esc(h.action)}">${icon("play", 13)} Thử ngay</button></td>
                </tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>` : ""}

      <div id="ls-quiz-host"></div>

      ${relatedPractice ? `
        <div class="ls-action-card">
          <h3 class="mb-1" style="font-size:1.05rem">Thực hành trực tiếp &amp; Nộp bài · ${esc(ch.code)}</h3>
          <p class="small muted mb-2">Thực hành từng bước trên giao diện mô phỏng ${esc(CH_SW[current.chapterId] || "văn phòng")}, tự chấm điểm và gửi bài cho giảng viên duyệt.</p>
          <a class="btn btn-word" data-need-study="Thực hành" style="border-radius:999px" href="student-practice-do.html?practice=${esc(relatedPractice.id)}">Thực hành ngay · ${esc(relatedPractice.title)}</a>
        </div>` : ""}

      ${chQuiz ? `
        <div class="ls-action-card is-ppt flex-between" style="flex-wrap:wrap;gap:14px">
          <div style="flex:1;min-width:220px">
            <h3 class="mb-1" style="font-size:1.05rem">${bestQuiz && bestQuiz.score >= 5 || reviewedCh ? "✓ " : ""}Quiz điều kiện mở chương (${esc(chQuiz.questions.length)} câu)</h3>
            <p class="small muted mb-0">${bestQuiz ? `Điểm cao nhất hiện tại: ${bestQuiz.score}/10 (${bestQuiz.correct}/${bestQuiz.total} câu đúng). Làm lại bất kỳ lúc nào để củng cố kiến thức.` : "Hoàn thành bộ câu hỏi trắc nghiệm kèm giải thích từng câu để mở khóa chuyển chương nhanh."}</p>
          </div>
          <a class="btn btn-ppt" data-need-study="Trắc nghiệm" style="border-radius:999px" href="student-quiz.html?quiz=${esc(chQuiz.id)}">${bestQuiz ? "Làm lại / Xem đề →" : "Làm Quiz ngay →"}</a>
        </div>` : ""}

      <div class="flex-between mt-1">
        <button type="button" class="btn btn-ghost" id="ls-prev" ${idx === 0 ? "disabled" : ""}>← Bài trước</button>
        <button type="button" class="btn ${done ? "btn-excel" : "btn-word"}" id="ls-done">${done ? "✓ Đã hoàn thành bài này" : "Đánh dấu đã học xong"}</button>
        <button type="button" class="btn btn-ghost" id="ls-next" ${idx === lessons.length - 1 ? "disabled" : ""}>Bài sau →</button>
      </div>`;

    const rightBar = document.getElementById("ls-rightbar");
    if (rightBar) {
      const tocItems = [
        ...(current.objectives?.length ? [["#sec-obj", "Mục tiêu bài học"]] : []),
        ...(current.scenario ? [["#sec-scenario", "Tình huống thực tế"]] : []),
        ...(current.sections || []).map((s, i) => [`#sec-item-${i}`, `${ch.order || 1}.${i + 1}. ${s.h}`]),
        ...(current.realExample ? [["#sec-example", "So sánh thực tế"]] : []),
        ["#sec-lab", "Thực hành trực tiếp"],
        ...(hotkeys.length ? [["#sec-keys", "Bảng phím tắt"]] : []),
        ...(hasMiniQuiz ? [["#sec-quiz", "Kiểm tra nhanh"]] : [])
      ];
      rightBar.innerHTML = `
        <div class="small muted mb-2" style="font-weight:700;text-transform:uppercase;letter-spacing:.06em;font-size:.72rem">Tiến độ của bạn</div>
        <p class="small muted mb-2" style="line-height:1.45">Đang ghi nhận thời gian đọc ở tab này. Hoàn thành bài thực hành hoặc đủ thời gian để đánh dấu xong.</p>
        <div class="card card-pad-sm mb-2" style="background:${done ? "var(--excel-soft)" : "var(--paper)"};border-color:${done ? "var(--excel)" : "var(--line)"}" id="ls-right-status">
          <b class="small" style="color:${done ? "var(--excel)" : "var(--ink)"}">${done ? "✓ Đã đọc xong chương này" : "📖 Đang học bài này"}</b>
        </div>
        <div class="flex-between small mb-1"><span class="muted">Thời gian đọc</span><b class="mono" id="ls-r-time">${fmtMMSS(studiedSec)} / ${fmtMMSS(reqSec)}</b></div>
        <div class="progress mb-2" style="height:5px"><span id="ls-r-time-bar" style="width:${Math.min(100, (studiedSec / reqSec) * 100)}%;background:var(--excel)"></span></div>
        <div class="flex-between small mb-1"><span class="muted">Đã cuộn</span><b class="mono" id="ls-r-scroll">0% / 90%</b></div>
        <div class="progress mb-3" style="height:5px"><span id="ls-r-scroll-bar" style="width:0%;background:var(--excel)"></span></div>
        <div class="flex" style="flex-direction:column;gap:6px;margin-bottom:10px">
          <a class="btn btn-excel btn-sm" data-need-study="Thực hành" href="${relatedPractice ? `student-practice-do.html?practice=${esc(relatedPractice.id)}` : "#sec-lab"}" style="width:100%">⌨ Vào Thực hành</a>
          <a class="btn btn-ppt btn-sm" data-need-study="Trắc nghiệm" href="${chQuiz ? `student-quiz.html?quiz=${esc(chQuiz.id)}` : "student-quiz.html"}" style="width:100%">⚡ Vào Trắc nghiệm</a>
        </div>
        <hr class="rule" style="margin:10px 0">
        <div class="small muted mb-1" style="font-weight:700;text-transform:uppercase;letter-spacing:.06em;font-size:.72rem">Trong chương này</div>
        <nav class="flex" style="flex-direction:column;gap:2px">
          ${tocItems.map(([href, label]) => `<a class="ls-toc-link" href="${href}">${esc(label)}</a>`).join("")}
        </nav>`;
    }

    const readerCard = document.getElementById("ls-reader-card");
    const applyFontScale = () => {
      if (readerCard) readerCard.style.fontSize = (fontScale * 100).toFixed(0) + "%";
    };
    document.getElementById("ls-font-dec")?.addEventListener("click", () => { fontScale = Math.max(0.85, fontScale - 0.1); applyFontScale(); });
    document.getElementById("ls-font-inc")?.addEventListener("click", () => { fontScale = Math.min(1.25, fontScale + 0.1); applyFontScale(); });

    function updateScrollProgress() {
      const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / docH) * 100)));
      const sp = document.getElementById("ls-scroll-pct");
      const sb = document.getElementById("ls-scroll-bar");
      const rsp = document.getElementById("ls-r-scroll");
      const rsb = document.getElementById("ls-r-scroll-bar");
      if (sp) sp.textContent = pct + "%";
      if (sb) sb.style.width = pct + "%";
      if (rsp) rsp.textContent = `${pct}% / 90%`;
      if (rsb) rsb.style.width = pct + "%";
    }
    window.removeEventListener("scroll", window.__lsScrollFn || (() => {}));
    window.__lsScrollFn = updateScrollProgress;
    window.addEventListener("scroll", updateScrollProgress, { passive: true });
    updateScrollProgress();

    // Mount interactive hands-on lab tailored to this lesson
    const labHost = document.getElementById("sec-lab");
    labApi = null;
    if (window.LESSON_LABS) {
      labApi = LESSON_LABS.mount(labHost, current, {
        onHotkeysMount: (api) => { labApi = api; },
        onProgress: (p) => {
          if (p.completed && !labCompleted) {
            labCompleted = true;
            syncTimerUI();
          }
        }
      });
    }

    bindKeyboard();
    if (hasMiniQuiz) renderMiniQuiz(document.getElementById("ls-quiz-host"), current.miniQuiz);

    document.querySelectorAll("[data-try]").forEach((b) => b.onclick = () => {
      document.getElementById("sec-lab")?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (labApi && labApi.triggerTarget) labApi.triggerTarget(b.dataset.try);
      toast(`${b.dataset.keys} — ${b.dataset.action} ✓`, "success");
    });
    document.getElementById("ls-prev").onclick = () => trySwitchLesson(lessons[idx - 1].id);
    document.getElementById("ls-next").onclick = () => trySwitchLesson(lessons[idx + 1].id);

    const doneBtn = document.getElementById("ls-done");
    function hasEnoughStudyTime() {
      return done || studiedSec >= reqSec;
    }
    function canFinish() {
      return done || labCompleted || studiedSec >= reqSec;
    }
    document.querySelectorAll("[data-need-study]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (hasEnoughStudyTime()) return;
        e.preventDefault();
        const left = Math.max(1, reqSec - studiedSec);
        const kind = el.dataset.needStudy || "nội dung này";
        toast(`⏳ Bạn cần tiếp tục học đủ thời gian (còn ${fmtMMSS(left)}) mới được vào ${kind}!`, "warn");
      });
    });
    function syncTimerUI() {
      const badge = document.getElementById("ls-timer-badge");
      const bar = document.getElementById("ls-time-bar");
      const rTime = document.getElementById("ls-r-time");
      const rBar = document.getElementById("ls-r-time-bar");
      const pct = Math.min(100, (studiedSec / reqSec) * 100) + "%";
      if (badge) badge.textContent = `${fmtMMSS(studiedSec)} / ${fmtMMSS(reqSec)}`;
      if (bar) bar.style.width = pct;
      if (rTime) rTime.textContent = `${fmtMMSS(studiedSec)} / ${fmtMMSS(reqSec)}`;
      if (rBar) rBar.style.width = pct;
      if (!done && doneBtn) {
        if (labCompleted) {
          doneBtn.className = "btn btn-excel";
          doneBtn.textContent = "✓ Đã xong thực hành — Hoàn thành bài học!";
        } else if (studiedSec >= reqSec) {
          doneBtn.className = "btn btn-excel";
          doneBtn.textContent = "✓ Đủ thời gian — Kết thúc buổi học";
        } else {
          doneBtn.className = "btn btn-word";
          doneBtn.textContent = `Làm xong thực hành hoặc đọc thêm ${fmtMMSS(Math.max(0, reqSec - studiedSec))}`;
        }
      }
    }
    syncTimerUI();
    if (studyTimer) clearInterval(studyTimer);
    studyTimer = setInterval(() => {
      studiedSec = addStudiedSec(me.id, current.id, 1);
      syncTimerUI();
    }, 1000);

    doneBtn.onclick = async () => {
      if (!canFinish()) {
        toast("Hãy hoàn thành thử thách thực hành ngay trên trang (hoặc đọc hết thời gian) để kết thúc bài học nhé!", "warn");
        document.getElementById("sec-lab")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      const existing = db.progress.find((p) => p.userId === me.id && p.lessonId === current.id);
      if (existing) {
        await API.update("progress", existing.id, { done: !existing.done, minutesSpent: Math.max(1, Math.round(studiedSec / 60)) });
      } else {
        await API.create("progress", { userId: me.id, lessonId: current.id, done: true, minutesSpent: Math.max(1, Math.round(studiedSec / 60)) });
      }
      db = API.snapshot();
      toast(isDone(current.id) ? "Đã ghi nhận hoàn thành bài học! 🎉" : "Đã bỏ đánh dấu hoàn thành.", "success");
      renderList(); load(current.id);
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    renderList();
  }

  async function init() {
    document.getElementById("ls-main").innerHTML = skelRows(6);
    db = API.snapshot();
    lessons = [...db.lessons].filter((l) => l.status === "published");
    const chapterFilter = qs("chapter");
    if (chapterFilter) {
      const inCh = lessons.filter((l) => l.chapterId === chapterFilter);
      if (inCh.length) lessons = inCh;
    }
    const searchEl = document.getElementById("ls-search");
    if (searchEl) {
      searchEl.addEventListener("input", () => { searchText = searchEl.value; renderList(); });
    }
    load(qs("lesson") || lessons[0]?.id);
  }
  init();
})();
