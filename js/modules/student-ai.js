/* Trợ lý AI hỗ trợ sinh viên (AI-1, AI-2, AI-3)
   Trải nghiệm đầy đủ: Input -> Validation -> Processing -> Result -> Explanation -> Accept/Edit/Reject -> Save */
(function () {
  if (!window.THP) return;
  const { esc, toast, icon } = THP;
  const NOTES_KEY = "thp_ai_notes";

  /* Cây thao tác & tri thức phần mềm (AI-1) */
  const STEP_KB = [
    {
      id: "word-table", sw: "Word",
      keys: ["bảng", "table", "chèn bảng", "kẻ bảng", "cột", "hàng"],
      title: "Chèn bảng biểu (Table) trong Word",
      steps: [
        "Đặt con trỏ chuột tại vị trí muốn đặt bảng trong tài liệu.",
        "Chọn tab Insert trên thanh Ribbon.",
        "Bấm nút Table (biểu tượng lưới ô) và kéo chọn số hàng × số cột (vd: 3×3)."
      ],
      hotkey: "Không có phím tắt mặc định (dùng Alt → N → T)",
      explain: "Trong bộ Office, mọi thao tác THÊM đối tượng mới (bảng, ảnh, hình khối, số trang) đều nằm ở tab Insert chứ không phải Home.",
      practiceId: "p2"
    },
    {
      id: "word-format", sw: "Word",
      keys: ["tiêu đề", "in đậm", "căn giữa", "font", "chữ", "định dạng", "báo cáo", "lưu"],
      title: "Định dạng tiêu đề & lưu văn bản Word",
      steps: [
        "Bôi đen dòng tiêu đề cần định dạng.",
        "Ở tab Home → nhóm Font, bấm Bold (B) hoặc Ctrl+B để in đậm.",
        "Ở nhóm Paragraph, bấm Center (Căn giữa) hoặc Ctrl+E.",
        "Bấm biểu tượng đĩa mềm (Save) hoặc Ctrl+S để lưu."
      ],
      hotkey: "Ctrl+B · Ctrl+E · Ctrl+S",
      explain: "Nhóm Font chỉnh hình thức từng ký tự (đậm, nghiêng, cỡ chữ), còn nhóm Paragraph chỉnh vị trí cả đoạn (căn lề, giãn dòng).",
      practiceId: "p1"
    },
    {
      id: "excel-sum", sw: "Excel",
      keys: ["tổng", "sum", "autosum", "cộng", "tính tổng", "công thức", "điểm"],
      title: "Tính tổng nhanh bằng AutoSum trong Excel",
      steps: [
        "Bấm chọn ô trống ngay dưới cột số cần cộng (ví dụ E5).",
        "Ở tab Home → nhóm Editing (bên phải), bấm AutoSum (Σ) hoặc Alt+=.",
        "Kiểm tra vùng Excel tự chọn (vd: =SUM(E2:E4)) trên thanh công thức rồi bấm Enter.",
        "Bấm Save (Ctrl+S) để lưu bảng tính."
      ],
      hotkey: "Alt+= · Enter · Ctrl+S",
      explain: "AutoSum tự dò các ô số liền kề phía trên hoặc bên trái và viết sẵn hàm =SUM(...), giúp tránh gõ nhầm địa chỉ ô.",
      practiceId: "p3"
    },
    {
      id: "excel-sort-filter", sw: "Excel",
      keys: ["lọc", "filter", "sắp xếp", "sort", "a-z", "danh sách"],
      title: "Sắp xếp và lọc dữ liệu trong Excel",
      steps: [
        "Bấm vào một ô bất kỳ trong bảng dữ liệu (hoặc hàng tiêu đề).",
        "Vào tab Home → Sort & Filter (hoặc tab Data), chọn Sort A→Z để sắp xếp.",
        "Bấm nút Filter (biểu tượng phễu) để hiện mũi tên lọc ở hàng tiêu đề.",
        "Bấm mũi tên ở cột cần lọc để chọn điều kiện (vd: điểm >= 5)."
      ],
      hotkey: "Ctrl+Shift+L (Bật/tắt Filter)",
      explain: "Sort chỉ đổi thứ tự hiển thị, còn Filter ẩn tạm các dòng không đạt điều kiện mà không làm mất dữ liệu gốc.",
      practiceId: "p4"
    },
    {
      id: "ppt-slide", sw: "PowerPoint",
      keys: ["slide", "bố cục", "layout", "tạo slide", "trang chiếu", "mới"],
      title: "Tạo slide mới & chọn bố cục trong PowerPoint",
      steps: [
        "Ở tab Home → nhóm Slides, bấm New Slide (Ctrl+M) để thêm slide.",
        "Bấm nút Layout ngay cạnh đó và chọn bố cục phù hợp (vd: Title Slide).",
        "Bấm vào khung chữ trên slide để nhập tiêu đề, sau đó bấm Ctrl+S để lưu."
      ],
      hotkey: "Ctrl+M · Ctrl+S",
      explain: "Chọn đúng Layout giúp chữ và ảnh tự căn vào khung chuẩn, tiết kiệm thời gian kéo thả thủ công.",
      practiceId: "p5"
    },
    {
      id: "ppt-theme-show", sw: "PowerPoint",
      keys: ["theme", "giao diện", "màu", "trình chiếu", "f5", "chiếu", "slide show"],
      title: "Áp dụng Theme & chạy trình chiếu PowerPoint",
      steps: [
        "Chọn tab Design trên thanh Ribbon để xem danh sách Themes.",
        "Bấm chọn một Theme đồng bộ màu sắc và font chữ cho toàn bài.",
        "Chuyển sang tab Slide Show và bấm From Beginning (hoặc F5) để trình chiếu."
      ],
      hotkey: "F5 (Chiếu từ đầu) · Shift+F5 (Từ slide hiện tại)",
      explain: "Tab Design quản lý giao diện tổng thể của cả bài trình chiếu; nên chọn nền sáng chữ đậm để người ngồi xa dễ đọc.",
      practiceId: "p6"
    },
    {
      id: "security", sw: "An toàn",
      keys: ["mật khẩu", "lừa đảo", "phishing", "sao lưu", "backup", "an toàn", "link"],
      title: "Bảo mật tài khoản & phòng tránh lừa đảo",
      steps: [
        "Đặt mật khẩu dài >= 12 ký tự, kết hợp chữ hoa, thường, số và ký tự đặc biệt.",
        "Di chuột lên đường link lạ để xem URL thật trước khi bấm.",
        "Áp dụng quy tắc sao lưu 3-2-1 cho tài liệu học tập quan trọng."
      ],
      hotkey: "Ctrl+Shift+N (Mở cửa sổ ẩn danh kiểm tra link)",
      explain: "Nhà trường và giảng viên không bao giờ yêu cầu nhập mật khẩu qua email hối thúc. Luôn kiểm tra tên miền thật.",
      practiceId: null
    }
  ];

  function getNotes(userId) {
    try {
      const all = JSON.parse(localStorage.getItem(NOTES_KEY) || "{}");
      return Array.isArray(all[userId]) ? all[userId] : [];
    } catch (e) { return []; }
  }
  function saveNote(userId, note) {
    try {
      const all = JSON.parse(localStorage.getItem(NOTES_KEY) || "{}");
      const list = Array.isArray(all[userId]) ? all[userId] : [];
      list.unshift({ ...note, id: "ai_" + Date.now().toString(36), savedAt: new Date().toISOString() });
      all[userId] = list.slice(0, 12);
      localStorage.setItem(NOTES_KEY, JSON.stringify(all));
      return all[userId];
    } catch (e) { return []; }
  }
  function deleteNote(userId, id) {
    try {
      const all = JSON.parse(localStorage.getItem(NOTES_KEY) || "{}");
      all[userId] = (all[userId] || []).filter((n) => n.id !== id);
      localStorage.setItem(NOTES_KEY, JSON.stringify(all));
      return all[userId];
    } catch (e) { return []; }
  }

  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  }

  function matchAdvisor(query, swFilter) {
    const q = norm(query);
    let best = null, bestScore = 0;
    for (const item of STEP_KB) {
      let score = 0;
      if (swFilter && swFilter !== "all" && norm(item.sw) === norm(swFilter)) score += 1;
      for (const k of item.keys) {
        if (q.includes(norm(k))) score += 3;
      }
      if (q.includes(norm(item.sw))) score += 2;
      if (score > bestScore) { bestScore = score; best = item; }
    }
    if (!best || bestScore < 2) {
      return {
        matched: false,
        title: `Gợi ý thao tác cho: "${query.trim()}"`,
        sw: swFilter && swFilter !== "all" ? swFilter : "Chung",
        steps: [
          "Xác định loại thao tác: định dạng chữ/đoạn chọn tab Home; thêm đối tượng chọn tab Insert; giao diện chọn Design.",
          "Di chuột lên nút lệnh để xem tên chức năng và phím tắt gợi ý.",
          "Nếu thao tác nhầm, bấm Ctrl+Z ngay để hoàn tác an toàn."
        ],
        hotkey: "Ctrl+Z (Hoàn tác) · Ctrl+S (Lưu)",
        explain: "AI chưa tìm thấy mẫu khớp hoàn toàn từ câu hỏi ngắn này. Bạn có thể nêu rõ tên phần mềm (Word/Excel/PowerPoint) và mục tiêu (vd: 'chèn bảng', 'tính tổng AutoSum').",
        practiceId: null
      };
    }
    return { matched: true, ...best };
  }

  /* Khung hiển thị chung cho kết quả AI: Result -> Explanation -> Accept/Edit/Reject -> Save */
  function renderDecisionBox(box, payload, onSaved) {
    const uid = THP.user()?.id || "guest";
    let mode = "view"; // view | edit
    let draftText = payload.steps.map((s, i) => `${i + 1}. ${s}`).join("\n");

    function draw() {
      box.innerHTML = `
        <div class="ai-result mt-2">
          <div class="flex-between mb-1">
            <span class="chip chip-violet">🤖 Kết quả AI · ${esc(payload.badge || payload.sw || "Gợi ý")}</span>
            ${payload.hotkey ? `<span class="kbd">${esc(payload.hotkey)}</span>` : ""}
          </div>
          <h4 class="mb-1" style="font-size:.95rem">${esc(payload.title)}</h4>
          ${mode === "edit"
            ? `<div class="field mb-1">
                 <label>Chỉnh sửa ghi chú trước khi lưu</label>
                 <textarea class="textarea" id="ai-edit-txt" rows="4">${esc(draftText)}</textarea>
               </div>`
            : `<ol class="small mb-2" style="padding-left:18px;margin-top:6px">${draftText.split("\n").filter(Boolean).map((line) => `<li style="margin-bottom:4px">${esc(line.replace(/^\d+\.\s*/, ""))}</li>`).join("")}</ol>`
          }
          <div class="explain" style="margin:10px 0 12px">
            <b>💡 Giải thích từ AI:</b> ${esc(payload.explain)}
          </div>
          <div class="flex flex-wrap" style="gap:8px">
            ${mode === "edit"
              ? `<button type="button" class="btn btn-excel btn-sm" data-ai-save>💾 Lưu bản đã sửa</button>
                 <button type="button" class="btn btn-ghost btn-sm" data-ai-cancel-edit>Hủy sửa</button>`
              : `<button type="button" class="btn btn-excel btn-sm" data-ai-accept>✓ Chấp nhận & Lưu</button>
                 <button type="button" class="btn btn-ghost btn-sm" data-ai-edit>✎ Chỉnh sửa</button>
                 <button type="button" class="btn btn-ghost btn-sm" data-ai-reject style="color:var(--danger)">✕ Bỏ qua</button>`
            }
            ${payload.actionHref ? `<a class="btn btn-word btn-sm" href="${esc(payload.actionHref)}">${esc(payload.actionLabel || "Mở bài luyện")} →</a>` : ""}
          </div>
        </div>`;

      box.querySelector("[data-ai-edit]")?.addEventListener("click", () => { mode = "edit"; draw(); });
      box.querySelector("[data-ai-cancel-edit]")?.addEventListener("click", () => { mode = "view"; draw(); });
      box.querySelector("[data-ai-reject]")?.addEventListener("click", () => {
        box.innerHTML = `<p class="small muted mt-2 mb-0">Đã bỏ qua gợi ý này. Bạn có thể nhập yêu cầu khác để AI hỗ trợ lại.</p>`;
        toast("Đã bỏ qua gợi ý AI.", "info");
      });
      const doSave = () => {
        const txtEl = box.querySelector("#ai-edit-txt");
        if (txtEl) draftText = txtEl.value.trim() || draftText;
        saveNote(uid, { kind: payload.kind, title: payload.title, content: draftText, explain: payload.explain });
        toast("Đã lưu hướng dẫn AI vào Ghi chú học tập!", "success");
        box.innerHTML = `<div class="chip chip-ok mt-2">✓ Đã lưu vào Ghi chú AI cá nhân</div>`;
        if (onSaved) onSaved();
      };
      box.querySelector("[data-ai-accept]")?.addEventListener("click", doSave);
      box.querySelector("[data-ai-save]")?.addEventListener("click", doSave);
    }
    draw();
  }

  function renderSavedNotes(listEl, userId) {
    const notes = getNotes(userId);
    if (!notes.length) {
      listEl.innerHTML = `<p class="small muted mb-0">Chưa có ghi chú AI nào được lưu.</p>`;
      return;
    }
    listEl.innerHTML = notes.map((n) => `
      <div class="card card-pad-sm mb-1" style="background:var(--paper)">
        <div class="flex-between">
          <b class="small">${esc(n.title)}</b>
          <button type="button" class="btn btn-ghost btn-sm btn-icon" data-del-note="${n.id}" title="Xóa ghi chú">${icon("trash", 14)}</button>
        </div>
        <pre class="small muted mb-0 mt-1" style="white-space:pre-wrap;font-family:var(--font)">${esc(n.content)}</pre>
      </div>`).join("");
    listEl.querySelectorAll("[data-del-note]").forEach((b) => {
      b.onclick = () => { deleteNote(userId, b.dataset.delNote); renderSavedNotes(listEl, userId); toast("Đã xóa ghi chú AI.", "info"); };
    });
  }

  /* AI-1 & AI-2 trên trang Thực hành */
  function mountPracticeAI(container, getPractice) {
    if (!container) return;
    const me = THP.user();
    container.innerHTML = `
      <div class="card mt-2" id="ai-practice-card">
        <div class="card-title">
          <h3>🤖 Trợ lý AI hỗ trợ thực hành</h3>
          <span class="chip chip-violet">AI-1 · AI-2</span>
        </div>
        <p class="small muted mb-2">Hỏi AI cách thao tác trên Word/Excel/PowerPoint (AI-1) hoặc tóm tắt nhanh bài thực hành đang mở (AI-2).</p>

        <div class="flex flex-wrap mb-2" style="gap:6px">
          <button type="button" class="btn btn-ghost btn-sm" data-ai-q="tôi muốn chèn bảng biểu">💬 Chèn bảng biểu</button>
          <button type="button" class="btn btn-ghost btn-sm" data-ai-q="tính tổng bằng AutoSum">💬 Tính tổng AutoSum</button>
          <button type="button" class="btn btn-ghost btn-sm" data-ai-q="lọc danh sách điểm">💬 Lọc dữ liệu</button>
          <button type="button" class="btn btn-word btn-sm" id="ai-sum-btn">✨ Tóm tắt bài đang làm</button>
        </div>

        <form id="ai-adv-form" novalidate>
          <div class="form-row" style="grid-template-columns:1fr 140px;gap:10px">
            <div class="field mb-0">
              <input class="input" id="ai-q-input" placeholder="Nhập câu hỏi, vd: tôi muốn chèn bảng biểu...">
              <div class="err-msg"></div>
            </div>
            <select class="select" id="ai-sw-sel">
              <option value="all">Tự nhận diện</option>
              <option value="Word">Word</option>
              <option value="Excel">Excel</option>
              <option value="PowerPoint">PowerPoint</option>
            </select>
          </div>
          <button class="btn btn-ppt btn-sm mt-2" type="submit" id="ai-ask-btn">Hỏi AI gợi ý bước</button>
        </form>

        <div id="ai-practice-out"></div>

        <hr class="rule" style="margin:18px 0">
        <div class="flex-between mb-1"><b class="small">📌 Ghi chú AI đã lưu</b></div>
        <div id="ai-practice-notes"></div>
      </div>`;

    const out = container.querySelector("#ai-practice-out");
    const notesEl = container.querySelector("#ai-practice-notes");
    const input = container.querySelector("#ai-q-input");
    const errEl = input.closest(".field").querySelector(".err-msg");
    renderSavedNotes(notesEl, me.id);

    function runAdvisor(rawQ) {
      const q = rawQ.trim();
      const field = input.closest(".field");
      if (q.length < 3) {
        field.classList.add("invalid");
        errEl.textContent = "Vui lòng nhập câu hỏi tối thiểu 3 ký tự (vd: 'chèn bảng').";
        return;
      }
      field.classList.remove("invalid");
      out.innerHTML = `<div class="small muted mt-2">⏳ AI đang phân tích cây thao tác…</div>`;
      setTimeout(() => {
        const res = matchAdvisor(q, container.querySelector("#ai-sw-sel").value);
        renderDecisionBox(out, {
          kind: "AI-1 Step Advisor",
          badge: "AI-1 · " + res.sw,
          title: res.title,
          steps: res.steps,
          hotkey: res.hotkey,
          explain: res.explain,
          actionHref: res.practiceId ? `student-practice-do.html?practice=${res.practiceId}` : null,
          actionLabel: "Thực hành bài này"
        }, () => renderSavedNotes(notesEl, me.id));
      }, 380);
    }

    container.querySelector("#ai-adv-form").addEventListener("submit", (e) => {
      e.preventDefault();
      runAdvisor(input.value);
    });
    container.querySelectorAll("[data-ai-q]").forEach((b) => {
      b.onclick = () => { input.value = b.dataset.aiQ; runAdvisor(input.value); };
    });

    /* AI-2: Tóm tắt bài thực hành hiện tại */
    container.querySelector("#ai-sum-btn").onclick = () => {
      const p = getPractice();
      if (!p) { toast("Chưa có bài thực hành nào đang mở.", "warn"); return; }
      out.innerHTML = `<div class="small muted mt-2">⏳ AI đang rút gọn các bước bài "${esc(p.title)}"…</div>`;
      setTimeout(() => {
        const shortSteps = p.steps.map((s, i) => `Bước ${i + 1}: ${s.instruction.replace(/\.$/, "")} (Gợi ý: ${s.hint})`);
        renderDecisionBox(out, {
          kind: "AI-2 Practice Summarizer",
          badge: "AI-2 · Tóm tắt " + p.steps.length + " bước",
          title: `Tóm tắt nhanh: ${p.title}`,
          steps: shortSteps,
          hotkey: p.level,
          explain: `Bài này rèn luyện quy trình ${p.steps.length} bước cốt lõi (${p.description}). Hãy hoàn thành đúng trình tự để không bị tính lỗi bấm nhầm.`,
        }, () => renderSavedNotes(notesEl, me.id));
      }, 380);
    };
  }

  /* AI-3 trên Bảng điều khiển sinh viên */
  function mountWeaknessAI(container, db, me) {
    if (!container) return;
    container.innerHTML = `
      <div class="card mt-2" id="ai-weakness-card">
        <div class="card-title">
          <h3>🤖 AI Phân tích điểm yếu & Gợi ý ôn tập</h3>
          <span class="chip chip-violet">AI-3</span>
        </div>
        <p class="small muted mb-2">AI đọc điểm trắc nghiệm, bài thực hành bị từ chối/chưa làm và tiến độ lý thuyết của bạn để đề xuất lộ trình cải thiện.</p>
        <div class="flex flex-wrap" style="gap:8px">
          <select class="select" id="ai-w-scope" style="width:auto;min-width:170px">
            <option value="all">Phân tích toàn diện</option>
            <option value="quiz">Chỉ xem điểm trắc nghiệm</option>
            <option value="practice">Chỉ xem bài thực hành</option>
          </select>
          <button type="button" class="btn btn-word btn-sm" id="ai-w-run">✨ Phân tích ngay</button>
        </div>
        <div id="ai-w-out"></div>
        <hr class="rule" style="margin:16px 0">
        <b class="small">📌 Kế hoạch ôn tập AI đã lưu</b>
        <div id="ai-w-notes" class="mt-1"></div>
      </div>`;

    const out = container.querySelector("#ai-w-out");
    const notesEl = container.querySelector("#ai-w-notes");
    renderSavedNotes(notesEl, me.id);

    container.querySelector("#ai-w-run").onclick = () => {
      const scope = container.querySelector("#ai-w-scope").value;
      const myAttempts = db.quizAttempts.filter((a) => a.userId === me.id);
      const mySubs = db.submissions.filter((s) => s.studentId === me.id);
      const myProg = new Set(db.progress.filter((p) => p.userId === me.id && p.done).map((p) => p.lessonId));

      out.innerHTML = `<div class="small muted mt-2">⏳ AI đang tổng hợp kết quả học tập của ${esc(me.name)}…</div>`;
      setTimeout(() => {
        const findings = [];
        let firstHref = "student-practice-do.html";
        let firstLabel = "Vào luyện tập";

        if (scope === "all" || scope === "quiz") {
          for (const q of db.quizzes) {
            const best = myAttempts.filter((a) => a.quizId === q.id).sort((a, b) => b.score - a.score)[0];
            if (!best) {
              findings.push(`Chưa làm "${q.title}" — cần làm thử để đánh giá kiến thức.`);
              firstHref = `student-quiz.html?quiz=${q.id}`; firstLabel = "Làm quiz ngay";
            } else if (best.score < 8) {
              findings.push(`Cần cải thiện "${q.title}": điểm cao nhất hiện tại ${best.score}/10 (mục tiêu >= 8/10).`);
              firstHref = `student-quiz.html?quiz=${q.id}`; firstLabel = "Ôn lại quiz";
            }
          }
        }
        if (scope === "all" || scope === "practice") {
          const rejected = mySubs.filter((s) => s.status === "rejected");
          rejected.forEach((s) => {
            const p = db.practices.find((x) => x.id === s.practiceId);
            findings.push(`Bài thực hành "${p?.title || "?"}" bị từ chối (${s.feedback || "thiếu bước"}) — nên làm lại.`);
            if (p) { firstHref = `student-practice-do.html?practice=${p.id}`; firstLabel = "Làm lại thực hành"; }
          });
          const undone = db.practices.filter((p) => p.status === "published" && !mySubs.some((s) => s.practiceId === p.id));
          if (undone.length) {
            findings.push(`Còn ${undone.length} bài thực hành chưa nộp (gợi ý bắt đầu với "${undone[0].title}").`);
          }
        }
        if (scope === "all") {
          const unreadLessons = db.lessons.filter((l) => !myProg.has(l.id) && db.chapters.find((c) => c.id === l.chapterId)?.status === "published");
          if (unreadLessons.length) {
            findings.push(`Còn ${unreadLessons.length} bài giảng lý thuyết chưa đánh dấu hoàn thành (nên đọc "${unreadLessons[0].title}").`);
          }
        }

        if (!findings.length) {
          findings.push("Kết quả hiện tại rất ổn định: tất cả quiz >= 8/10 và không có bài thực hành bị lỗi.");
          findings.push("Tiếp tục duy trì bằng cách luyện thêm phím tắt và thử chế độ kiểm tra tốc độ.");
        }

        renderDecisionBox(out, {
          kind: "AI-3 Weakness Detector",
          badge: "AI-3 · Phân tích cá nhân",
          title: `Đề xuất lộ trình cho ${me.name}`,
          steps: findings,
          explain: `AI dựa trên ${myAttempts.length} lượt trắc nghiệm, ${mySubs.length} bài thực hành đã nộp và ${myProg.size}/${db.lessons.length} bài giảng đã học để chỉ ra các chủ đề dưới ngưỡng 8/10 hoặc còn thiếu.`,
          actionHref: firstHref,
          actionLabel: firstLabel
        }, () => renderSavedNotes(notesEl, me.id));
      }, 420);
    };
  }

  /* Trợ lý AI nổi ở góc dưới phải — giao diện hội thoại từng dòng kiểu ChatGPT / Gemini */
  function mountFloatingAI() {
    if (document.getElementById("thp-ai-fab")) return;
    const ROOT = THP.ROOT || "";

    const fab = document.createElement("button");
    fab.id = "thp-ai-fab";
    fab.type = "button";
    fab.className = "ai-fab";
    fab.setAttribute("aria-expanded", "false");
    fab.innerHTML = `<span class="ai-fab-dot" aria-hidden="true"></span><span>✨ Trợ lý AI học tập</span>`;

    const panel = document.createElement("aside");
    panel.id = "thp-ai-panel";
    panel.className = "ai-panel";
    panel.setAttribute("aria-label", "Trợ lý AI học tập");
    panel.innerHTML = `
      <div class="ai-panel-head">
        <div>
          <b style="font-size:.92rem">✨ Trợ lý AI TinHocPortal</b>
          <div class="small muted" style="font-size:.72rem">Trò chuyện từng dòng · Hỗ trợ học tập</div>
        </div>
        <div class="ai-head-actions">
          <button type="button" class="btn btn-ghost btn-sm" id="thp-ai-notes-btn" title="Xem ghi chú đã lưu" style="padding:4px 8px;font-size:.74rem">📌 Ghi chú</button>
          <button type="button" class="btn btn-ghost btn-icon btn-sm" id="thp-ai-new" title="Cuộc trò chuyện mới">${icon("refresh", 15)}</button>
          <button type="button" class="btn btn-ghost btn-icon btn-sm" id="thp-ai-close" aria-label="Đóng">${icon("x", 16)}</button>
        </div>
      </div>

      <div class="ai-chat-thread" id="thp-ai-thread"></div>
      <div class="ai-notes-pane" id="thp-ai-notes-pane" style="display:none">
        <div class="flex-between mb-2">
          <b class="small">📌 Ghi chú AI đã lưu</b>
          <button type="button" class="btn btn-ghost btn-sm" id="thp-ai-back-chat">← Quay lại chat</button>
        </div>
        <div id="thp-ai-notes-list"></div>
      </div>

      <form class="ai-composer" id="thp-ai-form" novalidate>
        <div class="ai-composer-box">
          <textarea id="thp-ai-input" rows="1" placeholder="Nhắn tin cho Trợ lý AI..."></textarea>
          <button type="submit" class="ai-send-btn" id="thp-ai-send" aria-label="Gửi" disabled>${icon("send", 15)}</button>
        </div>
      </form>`;

    document.body.appendChild(fab);
    document.body.appendChild(panel);

    const thread = panel.querySelector("#thp-ai-thread");
    const notesPane = panel.querySelector("#thp-ai-notes-pane");
    const notesList = panel.querySelector("#thp-ai-notes-list");
    const form = panel.querySelector("#thp-ai-form");
    const input = panel.querySelector("#thp-ai-input");
    const sendBtn = panel.querySelector("#thp-ai-send");
    let busy = false;
    let streamTimer = null;

    function scrollBottom() {
      thread.scrollTop = thread.scrollHeight;
    }

    function showWelcome() {
      clearTimeout(streamTimer);
      busy = false;
      sendBtn.disabled = !input.value.trim();
      thread.innerHTML = `
        <div class="ai-welcome">
          <div class="ai-welcome-ico">✨</div>
          <b style="font-size:.98rem">Xin chào! Tôi có thể giúp gì cho bạn?</b>
          <p class="small muted mt-1 mb-0">Hỏi tôi về thao tác Word, Excel, PowerPoint, bảo mật hoặc nhờ tóm tắt bài học.</p>
          <div class="ai-prompts">
            <button type="button" class="ai-prompt-chip" data-fq="Cách chèn bảng biểu trong Word">Chèn bảng Word</button>
            <button type="button" class="ai-prompt-chip" data-fq="Tính tổng bằng AutoSum trong Excel">AutoSum Excel</button>
            <button type="button" class="ai-prompt-chip" data-fq="Tạo slide mới và trình chiếu PowerPoint">Slide PowerPoint</button>
            <button type="button" class="ai-prompt-chip" data-fcmd="sum">✨ Tóm tắt bài hiện tại</button>
            <button type="button" class="ai-prompt-chip" data-fcmd="weak">📊 Phân tích điểm yếu</button>
          </div>
        </div>`;
      thread.querySelectorAll("[data-fq]").forEach((b) => {
        b.onclick = () => sendUserMessage(b.dataset.fq);
      });
      thread.querySelectorAll("[data-fcmd]").forEach((b) => {
        b.onclick = () => runSpecialCommand(b.dataset.fcmd, b.textContent.trim());
      });
    }

    function appendUserBubble(text) {
      thread.querySelector(".ai-welcome")?.remove();
      const row = document.createElement("div");
      row.className = "ai-msg is-user";
      row.innerHTML = `<div class="ai-bubble">${esc(text).replace(/\n/g, "<br>")}</div>`;
      thread.appendChild(row);
      scrollBottom();
    }

    function streamAIResponse(lines, meta = {}) {
      busy = true;
      sendBtn.disabled = true;

      const row = document.createElement("div");
      row.className = "ai-msg is-ai";
      row.innerHTML = `
        <div class="ai-msg-avatar" aria-hidden="true">✨</div>
        <div class="ai-bubble"><div class="ai-typing"><span></span><span></span><span></span></div></div>`;
      thread.appendChild(row);
      scrollBottom();

      const bubble = row.querySelector(".ai-bubble");

      streamTimer = setTimeout(() => {
        bubble.innerHTML = "";
        let idx = 0;

        function nextLine() {
          if (idx < lines.length) {
            const p = document.createElement("div");
            p.className = "ai-stream-line";
            p.innerHTML = lines[idx];
            bubble.appendChild(p);
            scrollBottom();
            idx++;
            streamTimer = setTimeout(nextLine, 170);
            return;
          }

          if (meta.savePayload || meta.actionHref) {
            const act = document.createElement("div");
            act.className = "ai-msg-actions";
            if (meta.savePayload) {
              const saveBtn = document.createElement("button");
              saveBtn.type = "button";
              saveBtn.className = "btn btn-excel btn-sm";
              saveBtn.textContent = "💾 Lưu ghi chú";
              saveBtn.onclick = () => {
                const curUid = THP.user()?.id || "guest";
                saveNote(curUid, meta.savePayload);
                saveBtn.disabled = true;
                saveBtn.textContent = "✓ Đã lưu";
                toast("Đã lưu hướng dẫn AI vào Ghi chú học tập!", "success");
              };
              act.appendChild(saveBtn);
            }
            if (meta.actionHref) {
              const link = document.createElement("a");
              link.className = "btn btn-word btn-sm";
              link.href = meta.actionHref;
              link.textContent = (meta.actionLabel || "Mở bài luyện") + " →";
              act.appendChild(link);
            }
            bubble.appendChild(act);
            scrollBottom();
          }

          busy = false;
          sendBtn.disabled = !input.value.trim();
        }

        nextLine();
      }, 280);
    }

    function buildAdvisorReply(rawQ) {
      const qn = norm(rawQ);
      if (/^(xin chao|chao|hello|hi|hey|alo)\b/.test(qn)) {
        return {
          lines: [
            "Chào bạn! 👋 Rất vui được đồng hành cùng bạn trên <b>TinHocPortal</b>.",
            "Bạn có thể hỏi tôi bất kỳ thao tác nào về <b>Word</b>, <b>Excel</b>, <b>PowerPoint</b> hoặc <b>An toàn thông tin</b>.",
            "Ví dụ: <i>\"Cách chèn bảng trong Word\"</i>, <i>\"Tính tổng AutoSum\"</i>, hoặc nhờ tôi tóm tắt bài đang học."
          ]
        };
      }
      if (/(cam on|thank|camon|tks)/.test(qn)) {
        return {
          lines: [
            "Không có gì đâu! 😊 Chúc bạn luyện tập thật tốt.",
            "Nếu cần hỏi thêm phím tắt hay bước làm bài, cứ nhắn cho tôi nhé."
          ]
        };
      }
      if (/(ban la ai|lam duoc gi|giup gi|chuc nang)/.test(qn)) {
        return {
          lines: [
            "Tôi là <b>Trợ lý AI học tập TinHocPortal</b>.",
            "Tôi có thể giúp bạn 3 việc chính:",
            "1. Hướng dẫn từng bước thao tác & phím tắt <b>Word / Excel / PowerPoint</b>.",
            "2. <b>Tóm tắt nhanh</b> bài giảng hoặc bài thực hành bạn đang mở.",
            "3. <b>Phân tích điểm yếu</b> qua điểm trắc nghiệm và bài nộp của bạn."
          ]
        };
      }

      const res = matchAdvisor(rawQ, "all");
      const lines = [
        `<b>${esc(res.title)}</b> <span class="chip chip-violet" style="font-size:.7rem">${esc(res.sw)}</span>`,
        ...res.steps.map((s, i) => `${i + 1}. ${esc(s)}`)
      ];
      if (res.hotkey) lines.push(`⌨️ <b>Phím tắt:</b> <span class="kbd">${esc(res.hotkey)}</span>`);
      lines.push(`💡 <b>Giải thích:</b> ${esc(res.explain)}`);

      return {
        lines,
        meta: {
          savePayload: {
            kind: "AI Chat",
            title: res.title,
            content: res.steps.map((s, i) => `${i + 1}. ${s}`).join("\n"),
            explain: res.explain
          },
          actionHref: res.practiceId ? `${ROOT}pages/student-practice-do.html?practice=${res.practiceId}` : null,
          actionLabel: "Mở bài thực hành"
        }
      };
    }

    function sendUserMessage(rawText) {
      const text = rawText.trim();
      if (!text || busy) return;
      input.value = "";
      input.style.height = "auto";
      appendUserBubble(text);

      const qn = norm(text);
      if (qn.includes("tom tat")) {
        runSpecialCommand("sum", null);
        return;
      }
      if (qn.includes("diem yeu") || qn.includes("phan tich")) {
        runSpecialCommand("weak", null);
        return;
      }
      const reply = buildAdvisorReply(text);
      streamAIResponse(reply.lines, reply.meta);
    }

    function runSpecialCommand(cmd, label) {
      if (busy) return;
      if (label) appendUserBubble(label);
      const db = API.snapshot();

      if (cmd === "sum") {
        const pid = THP.qs("practice");
        const lid = THP.qs("lesson");
        const p = pid ? db.practices.find((x) => x.id === pid) : null;
        const l = lid ? db.lessons.find((x) => x.id === lid) : null;
        if (p) {
          streamAIResponse([
            `<b>Tóm tắt bài thực hành: ${esc(p.title)}</b>`,
            ...p.steps.map((s, i) => `Bước ${i + 1}: ${esc(s.instruction)}`),
            `💡 <b>Mục tiêu:</b> ${esc(p.description)}`
          ], {
            savePayload: {
              kind: "AI-2 Practice Summarizer",
              title: `Tóm tắt: ${p.title}`,
              content: p.steps.map((s, i) => `${i + 1}. ${s.instruction}`).join("\n"),
              explain: p.description
            }
          });
        } else if (l) {
          streamAIResponse([
            `<b>Tóm tắt bài giảng: ${esc(l.title)}</b>`,
            ...l.sections.map((s) => `• <b>${esc(s.h)}:</b> ${esc(s.p.slice(0, 110))}…`),
            `💡 <b>Tổng kết:</b> ${esc(l.summary)}`
          ], {
            savePayload: {
              kind: "AI-2 Lesson Summarizer",
              title: `Tóm tắt: ${l.title}`,
              content: l.sections.map((s, i) => `${i + 1}. ${s.h}: ${s.p.slice(0, 110)}…`).join("\n"),
              explain: l.summary
            }
          });
        } else {
          const sample = db.practices[0];
          streamAIResponse([
            `Bạn chưa mở bài giảng/thực hành cụ thể, tôi tóm tắt nhanh bài mở đầu: <b>${esc(sample.title)}</b>`,
            ...sample.steps.map((s, i) => `Bước ${i + 1}: ${esc(s.instruction)}`)
          ], {
            actionHref: `${ROOT}pages/student-practice-do.html?practice=${sample.id}`,
            actionLabel: "Làm bài này"
          });
        }
        return;
      }

      if (cmd === "weak") {
        const me = THP.user();
        if (!me) {
          streamAIResponse([
            `Hãy <a href="${ROOT}pages/login.html"><b>đăng nhập tài khoản</b></a> để tôi phân tích điểm trắc nghiệm và bài thực hành của riêng bạn nhé!`
          ]);
          return;
        }
        const myAttempts = db.quizAttempts.filter((a) => a.userId === me.id);
        const mySubs = db.submissions.filter((s) => s.studentId === me.id);
        const myProg = new Set(db.progress.filter((p) => p.userId === me.id && p.done).map((p) => p.lessonId));
        const findings = [];
        let href = `${ROOT}pages/student-practice-do.html`, actionLabel = "Luyện tập ngay";
        db.quizzes.forEach((q) => {
          const best = myAttempts.filter((a) => a.quizId === q.id).sort((a, b) => b.score - a.score)[0];
          if (!best || best.score < 8) {
            findings.push(best ? `Quiz "${q.title}": mới đạt ${best.score}/10 (nên ôn lại để đạt >= 8).` : `Chưa làm quiz "${q.title}".`);
            href = `${ROOT}pages/student-quiz.html?quiz=${q.id}`; actionLabel = "Làm quiz";
          }
        });
        mySubs.filter((s) => s.status === "rejected").forEach((s) => {
          const pr = db.practices.find((x) => x.id === s.practiceId);
          findings.push(`Bài thực hành "${pr?.title || "?"}" bị từ chối — cần làm lại.`);
          if (pr) { href = `${ROOT}pages/student-practice-do.html?practice=${pr.id}`; actionLabel = "Làm lại bài"; }
        });
        if (!findings.length) findings.push("Kết quả các bài kiểm tra đều >= 8/10 và không có bài thực hành lỗi!");

        streamAIResponse([
          `<b>Phân tích lộ trình cho ${esc(me.name)}</b>`,
          ...findings.map((f, i) => `${i + 1}. ${esc(f)}`),
          `📊 <i>Dựa trên ${myAttempts.length} lượt quiz, ${mySubs.length} bài nộp và ${myProg.size}/${db.lessons.length} bài giảng đã học.</i>`
        ], {
          savePayload: {
            kind: "AI-3 Weakness Detector",
            title: `Phân tích cho ${me.name}`,
            content: findings.map((f, i) => `${i + 1}. ${f}`).join("\n"),
            explain: `Dựa trên ${myAttempts.length} lượt quiz, ${mySubs.length} bài nộp và ${myProg.size}/${db.lessons.length} bài giảng đã học.`
          },
          actionHref: href,
          actionLabel
        });
      }
    }

    function toggleNotes(show) {
      notesPane.style.display = show ? "block" : "none";
      thread.style.display = show ? "none" : "flex";
      form.style.display = show ? "none" : "block";
      if (show) renderSavedNotes(notesList, THP.user()?.id || "guest");
    }

    const toggle = (open) => {
      const next = open ?? !panel.classList.contains("open");
      panel.classList.toggle("open", next);
      fab.setAttribute("aria-expanded", String(next));
      if (next) setTimeout(() => input.focus(), 60);
    };
    fab.addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
    panel.querySelector("#thp-ai-close").addEventListener("click", () => toggle(false));
    panel.querySelector("#thp-ai-new").addEventListener("click", () => { toggleNotes(false); showWelcome(); });
    panel.querySelector("#thp-ai-notes-btn").addEventListener("click", () => toggleNotes(notesPane.style.display === "none"));
    panel.querySelector("#thp-ai-back-chat").addEventListener("click", () => toggleNotes(false));
    panel.addEventListener("click", (e) => e.stopPropagation());
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") toggle(false); });

    input.addEventListener("input", () => {
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight, 96) + "px";
      sendBtn.disabled = busy || !input.value.trim();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendUserMessage(input.value);
      }
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      sendUserMessage(input.value);
    });

    showWelcome();
  }

  window.THP_AI = { mountPracticeAI, mountWeaknessAI, mountFloatingAI };
})();
