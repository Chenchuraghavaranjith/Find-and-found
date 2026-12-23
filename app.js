// =============== Setup ===============
let items = loadItems();
let isAdmin = sessionStorage.getItem("slf_admin") === "1";
const revealed = new Set();          // item ids whose contact is unlocked
let pendingImage = "";               // compressed photo for the form
const ADMIN_PASSWORD = "admin123";   // demo password

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function timeAgo(ts) {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return m + " min ago";
  const h = Math.floor(m / 60);
  if (h < 24) return h + " hr ago";
  const d = Math.floor(h / 24);
  return d + (d === 1 ? " day ago" : " days ago");
}

function toast(msg, error = false) {
  const t = document.createElement("div");
  t.className = "toast" + (error ? " error" : "");
  t.textContent = msg;
  $("#toastWrap").appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// =============== Navigation ===============
function showView(name) {
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
  $$(".nav-link").forEach((a) => a.classList.toggle("active", a.dataset.view === name));
  if (name === "home") renderHome();
  if (name === "browse") renderBrowse();
  if (name === "dashboard") renderDashboard();
  $("#navLinks").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-view]");
  if (!el) return;
  e.preventDefault();
  if (el.dataset.preset) {
    $(el.dataset.preset === "found" ? "#typeFound" : "#typeLost").checked = true;
    toggleTypeFields();
  }
  showView(el.dataset.view);
});

$("#menuBtn").addEventListener("click", () => $("#navLinks").classList.toggle("open"));

// =============== Dark mode ===============
function applyTheme(dark) {
  document.body.classList.toggle("dark", dark);
  $("#themeBtn").textContent = dark ? "☀️" : "🌙";
}
applyTheme(localStorage.getItem("slf_dark") === "1");
$("#themeBtn").addEventListener("click", () => {
  const dark = !document.body.classList.contains("dark");
  localStorage.setItem("slf_dark", dark ? "1" : "0");
  applyTheme(dark);
});

// =============== Card rendering ===============
function cardHTML(it) {
  const img = it.image
    ? `<img src="${it.image}" alt="${esc(it.title)}">`
    : (CATEGORIES[it.category] || "📦");
  return `
    <div class="item-card" data-open="${it.id}">
      <span class="badge ${it.type}">${it.type}</span>
      ${it.status === "resolved" ? '<span class="badge resolved">✔ Resolved</span>' : ""}
      <div class="item-img">${img}</div>
      <div class="item-body">
        <h3>${esc(it.title)}</h3>
        <div class="meta">📍 ${esc(it.location)} • 📅 ${esc(it.date)}</div>
        <div class="desc-short">${esc(it.description)}</div>
        <div class="meta" style="margin-top:8px">${CATEGORIES[it.category] || ""} ${esc(it.category)} • ${timeAgo(it.createdAt)}</div>
      </div>
    </div>`;
}

document.addEventListener("click", (e) => {
  const card = e.target.closest("[data-open]");
  if (card) openDetail(card.dataset.open);
});

// =============== Home ===============
function animateNumber(el, to) {
  let n = 0;
  const step = Math.max(1, Math.ceil(to / 30));
  const t = setInterval(() => {
    n += step;
    if (n >= to) { n = to; clearInterval(t); }
    el.textContent = n;
  }, 25);
}

function renderHome() {
  animateNumber($("#hs-total"), items.length);
  animateNumber($("#hs-active"), items.filter((i) => i.status === "active").length);
  animateNumber($("#hs-resolved"), items.filter((i) => i.status === "resolved").length);
  const latest = [...items].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
  $("#homeLatest").innerHTML = latest.map(cardHTML).join("") ||
    '<div class="empty">No reports yet. Be the first!</div>';
}

// =============== Browse + filters ===============
function fillCategorySelects() {
  const opts = Object.keys(CATEGORIES).map((c) => `<option value="${c}">${CATEGORIES[c]} ${c}</option>`).join("");
  $("#fCategory").innerHTML = '<option value="all">All categories</option>' + opts;
  $("#category").innerHTML = opts;
}

function renderBrowse() {
  const q = $("#searchInput").value.trim().toLowerCase();
  const type = $("#fType").value;
  const cat = $("#fCategory").value;
  const status = $("#fStatus").value;
  const sort = $("#fSort").value;

  let list = items.filter((i) => {
    if (type !== "all" && i.type !== type) return false;
    if (cat !== "all" && i.category !== cat) return false;
    if (status !== "all" && i.status !== status) return false;
    if (q) {
      const hay = (i.title + " " + i.description + " " + i.location + " " + i.category).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  list.sort((a, b) => sort === "new" ? b.createdAt - a.createdAt : a.createdAt - b.createdAt);

  $("#resultCount").textContent = `Showing ${list.length} item${list.length === 1 ? "" : "s"}`;
  $("#browseGrid").innerHTML = list.length
    ? list.map(cardHTML).join("")
    : '<div class="empty">😕 No items found. Try changing the filters.</div>';
}

["#searchInput", "#fType", "#fCategory", "#fStatus", "#fSort"].forEach((id) => {
  $(id).addEventListener("input", renderBrowse);
});

// =============== Smart matching ===============
const STOP = new Set(["the","a","an","and","or","with","in","on","at","of","to","is","was","near","my","found","lost","has","have","some","for","from","it","this","that"]);

function words(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

function matchScore(a, b) {
  if (a.type === b.type) return 0;                       // must be lost vs found
  let score = 0;
  if (a.category === b.category) score += 40;
  const wa = words(a.title + " " + a.description);
  const wb = words(b.title + " " + b.description);
  const common = wa.filter((w) => wb.includes(w)).length;
  score += Math.min(common * 10, 35);
  const la = words(a.location), lb = words(b.location);
  if (la.some((w) => lb.includes(w))) score += 15;
  const diff = Math.abs(new Date(a.date) - new Date(b.date)) / 86400000;
  if (diff <= 3) score += 10;
  return Math.min(score, 100);
}

function findMatches(it) {
  return items
    .filter((o) => o.id !== it.id && o.status === "active")
    .map((o) => ({ item: o, score: matchScore(it, o) }))
    .filter((m) => m.score >= 55)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
}

// =============== Detail modal ===============
function openModal(html) {
  $("#modalBody").innerHTML = html;
  $("#modal").classList.add("open");
}
function closeModal() { $("#modal").classList.remove("open"); }
$("#modalClose").addEventListener("click", closeModal);
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

function contactHTML(it) {
  const c = it.contact;
  let digits = String(c.phone).replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits;
  return `
    <div class="contact-box">
      <b>✅ Contact details</b><br>
      👤 ${esc(c.name)}<br>
      📞 ${esc(c.phone)}${c.email ? "<br>✉️ " + esc(c.email) : ""}
      <div style="margin-top:10px">
        <a href="tel:${esc(c.phone)}">📞 Call</a>
        <a href="https://wa.me/${digits}" target="_blank" rel="noopener">💬 WhatsApp</a>
        ${c.email ? `<a href="mailto:${esc(c.email)}">✉️ Email</a>` : ""}
      </div>
    </div>`;
}

function openDetail(id) {
  const it = items.find((i) => i.id === id);
  if (!it) return;

  const img = it.image
    ? `<img class="detail-img" src="${it.image}" alt="">`
    : `<div class="detail-emoji">${CATEGORIES[it.category] || "📦"}</div>`;

  // action area
  let action = "";
  if (it.status === "resolved") {
    action = `<div class="resolved-banner">✔ This item has been returned / resolved.</div>`;
  } else if (isAdmin || revealed.has(it.id)) {
    action = contactHTML(it);
  } else if (it.type === "found") {
    action = `
      <div class="action-box">
        <h4>🔐 Is this your item? Prove it!</h4>
        <p class="meta">Answer the finder's secret question to unlock contact details.</p>
        <p style="margin-top:8px"><b>Q: ${esc(it.question)}</b></p>
        <div class="action-row">
          <input type="text" id="claimAnswer" placeholder="Your answer" />
          <button class="btn btn-found btn-small" data-action="claim" data-id="${it.id}">Verify & Claim</button>
        </div>
      </div>`;
  } else {
    action = `
      <div class="action-box">
        <h4>🙋 Did you find this item?</h4>
        <p class="meta">Tap below to see the owner's contact details.</p>
        <div class="action-row">
          <button class="btn btn-primary btn-small" data-action="reveal" data-id="${it.id}">I found it – Show contact</button>
        </div>
      </div>`;
  }

  // owner controls
  let owner = "";
  if (it.status === "active") {
    owner = `
      <div class="action-box">
        <h4>⚙️ Owner / Poster controls</h4>
        <div class="action-row">
          ${isAdmin ? "" : '<input type="password" id="ownerPin" maxlength="4" placeholder="Your 4-digit PIN" inputmode="numeric" />'}
          <button class="btn btn-primary btn-small" data-action="resolve" data-id="${it.id}">✔ Mark as resolved</button>
          <button class="btn btn-danger btn-small" data-action="delete" data-id="${it.id}">🗑 Delete</button>
        </div>
      </div>`;
  } else if (isAdmin) {
    owner = `
      <div class="action-box">
        <div class="action-row">
          <button class="btn btn-danger btn-small" data-action="delete" data-id="${it.id}">🗑 Delete (Admin)</button>
        </div>
      </div>`;
  }

  // smart matches
  let matchesHTML = "";
  if (it.status === "active") {
    const ms = findMatches(it);
    if (ms.length) {
      matchesHTML = `<div class="action-box"><h4>🤖 Smart matches – possible ${it.type === "lost" ? "found" : "lost"} items</h4>` +
        ms.map((m) => `
          <div class="match-item" data-open="${m.item.id}">
            <span>${CATEGORIES[m.item.category] || ""} <b>${esc(m.item.title)}</b><br><small class="meta">📍 ${esc(m.item.location)} • ${esc(m.item.date)}</small></span>
            <span class="score">${m.score}% match</span>
          </div>`).join("") + `</div>`;
    }
  }

  openModal(`
    ${img}
    <span class="badge ${it.type}" style="position:static;display:inline-block">${it.type}</span>
    <h2 style="margin:8px 0 6px">${esc(it.title)}</h2>
    <p>${esc(it.description)}</p>
    <div class="detail-grid">
      <div><small>Category</small>${CATEGORIES[it.category] || ""} ${esc(it.category)}</div>
      <div><small>Place</small>📍 ${esc(it.location)}</div>
      <div><small>Date</small>📅 ${esc(it.date)}</div>
      <div><small>Posted</small>🕒 ${timeAgo(it.createdAt)}</div>
      ${it.reward ? `<div><small>Reward offered</small>🎁 ${esc(it.reward)}</div>` : ""}
      <div><small>Posted by</small>👤 ${esc(it.contact.name)}</div>
    </div>
    ${action}
    ${matchesHTML}
    ${owner}
  `);
}

// modal actions
$("#modalBody").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const id = btn.dataset.id;
  const it = items.find((i) => i.id === id);
  const act = btn.dataset.action;

  if (act === "claim") {
    const ans = $("#claimAnswer").value.trim().toLowerCase();
    if (!ans) return toast("Please type an answer", true);
    if (ans === String(it.answer).trim().toLowerCase()) {
      revealed.add(id);
      toast("✅ Verified! Contact unlocked");
      openDetail(id);
    } else {
      toast("❌ Wrong answer. Try again.", true);
    }
  }

  if (act === "reveal") {
    revealed.add(id);
    openDetail(id);
  }

  if (act === "resolve" || act === "delete") {
    if (!isAdmin) {
      const pin = $("#ownerPin").value.trim();
      if (pin !== it.pin) return toast("❌ Wrong PIN", true);
    }
    if (act === "resolve") {
      it.status = "resolved";
      toast("🎉 Marked as resolved. Great job!");
      saveItems(items);
      openDetail(id);
    } else {
      if (!confirm("Delete this report permanently?")) return;
      items = items.filter((i) => i.id !== id);
      saveItems(items);
      closeModal();
      toast("🗑 Report deleted");
    }
    refreshCurrentView();
  }
});

function refreshCurrentView() {
  const active = document.querySelector(".view.active").id.replace("view-", "");
  showView(active);
}

// =============== Report form ===============
function toggleTypeFields() {
  const found = $("#typeFound").checked;
  $("#foundBox").hidden = !found;
  $("#lostBox").hidden = found;
}
$$('input[name="type"]').forEach((r) => r.addEventListener("change", toggleTypeFields));

$("#date").max = new Date().toISOString().slice(0, 10);
$("#date").value = new Date().toISOString().slice(0, 10);

// compress image before saving (keeps localStorage small)// ===== Photo: camera + gallery =====
function clearPhoto() {
  pendingImage = "";
  $("#imgPreview").hidden = true;
  $("#removePhoto").hidden = true;
  $("#imageCamera").value = "";
  $("#imageGallery").value = "";
}

// compress image before saving (keeps localStorage small)
function handlePhoto(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) { toast("Please select an image file", true); return; }
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const max = 500;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      pendingImage = canvas.toDataURL("image/jpeg", 0.7);
      $("#imgPreview").src = pendingImage;
      $("#imgPreview").hidden = false;
      $("#removePhoto").hidden = false;
      toast("📸 Photo added");
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

$("#camBtn").addEventListener("click", () => $("#imageCamera").click());
$("#galBtn").addEventListener("click", () => $("#imageGallery").click());
$("#imageCamera").addEventListener("change", (e) => handlePhoto(e.target.files[0]));
$("#imageGallery").addEventListener("change", (e) => handlePhoto(e.target.files[0]));
$("#removePhoto").addEventListener("click", clearPhoto);
   $("#camBtn").addEventListener("click", () => $("#imageCamera").click());
$("#galBtn").addEventListener("click", () => $("#imageGallery").click());
$("#imageCamera").addEventListener("change", (e) => handlePhoto(e.target.files[0]));
$("#imageGallery").addEventListener("change", (e) => handlePhoto(e.target.files[0]));
$("#removePhoto").addEventListener("click", clearPhoto);


$("#reportForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const type = $("#typeFound").checked ? "found" : "lost";
  const data = {
    title: $("#title").value.trim(),
    category: $("#category").value,
    description: $("#description").value.trim(),
    location: $("#location").value.trim(),
    date: $("#date").value,
    name: $("#cName").value.trim(),
    phone: $("#cPhone").value.trim(),
    email: $("#cEmail").value.trim(),
    pin: $("#pin").value.trim(),
    question: $("#vQuestion").value.trim(),
    answer: $("#vAnswer").value.trim(),
    reward: $("#reward").value.trim()
  };

  const err = $("#formError");
  err.textContent = "";
  if (!data.title || !data.description || !data.location || !data.date || !data.name)
    return (err.textContent = "⚠ Please fill all the required (*) fields.");
  if (!/^\d{10}$/.test(data.phone))
    return (err.textContent = "⚠ Phone number must be exactly 10 digits.");
  if (data.email && !/^\S+@\S+\.\S+$/.test(data.email))
    return (err.textContent = "⚠ Please enter a valid email.");
  if (!/^\d{4}$/.test(data.pin))
    return (err.textContent = "⚠ PIN must be exactly 4 digits.");
  if (type === "found" && (!data.question || !data.answer))
    return (err.textContent = "⚠ Please add a secret question and its answer.");

  const newItem = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type,
    title: data.title,
    category: data.category,
    description: data.description,
    location: data.location,
    date: data.date,
    image: pendingImage,
    reward: type === "lost" ? data.reward : "",
    contact: { name: data.name, phone: data.phone, email: data.email },
    pin: data.pin,
    question: type === "found" ? data.question : "",
    answer: type === "found" ? data.answer : "",
    status: "active",
    createdAt: Date.now()
  };

  items.unshift(newItem);
  if (!saveItems(items)) {
    items.shift();
    return (err.textContent = "⚠ Storage is full. Try a smaller photo or delete old reports.");
  }

  $("#reportForm").reset();
  $("#date").value = new Date().toISOString().slice(0, 10);
  clearPhoto();
  toggleTypeFields();

  toast("🚀 Report submitted successfully!");
  showView("browse");
  openDetail(newItem.id);   // shows smart matches right away
  if (findMatches(newItem).length) toast("🤖 We found possible matches for you!");
});

// =============== Dashboard ===============
function barsHTML(counts) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = Math.max(1, ...entries.map((e) => e[1]));
  if (!entries.length) return '<p class="meta">No data yet.</p>';
  return entries.map(([k, v]) => `
    <div class="bar-row">
      <span class="lbl">${esc(k)}</span>
      <div class="bar-track"><div class="bar-fill" data-w="${(v / max) * 100}"></div></div>
      <span class="num">${v}</span>
    </div>`).join("");
}

function renderDashboard() {
  const total = items.length;
  const lost = items.filter((i) => i.type === "lost").length;
  const found = items.filter((i) => i.type === "found").length;
  const resolved = items.filter((i) => i.status === "resolved").length;
  const rate = total ? Math.round((resolved / total) * 100) : 0;

  $("#dashCards").innerHTML = `
    <div class="dash-card"><b>${total}</b><span>Total reports</span></div>
    <div class="dash-card c-lost"><b>${lost}</b><span>Lost items</span></div>
    <div class="dash-card c-found"><b>${found}</b><span>Found items</span></div>
    <div class="dash-card c-rate"><b>${rate}%</b><span>Recovery rate</span></div>`;

  const catCounts = {}, placeCounts = {};
  items.forEach((i) => {
    catCounts[i.category] = (catCounts[i.category] || 0) + 1;
    const p = i.location.trim().toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
    placeCounts[p] = (placeCounts[p] || 0) + 1;
  });
  $("#catBars").innerHTML = barsHTML(catCounts);
  $("#placeBars").innerHTML = barsHTML(placeCounts);
  setTimeout(() => $$(".bar-fill").forEach((b) => (b.style.width = b.dataset.w + "%")), 50);

  const recent = [...items].sort((a, b) => b.createdAt - a.createdAt).slice(0, 6);
  $("#activityList").innerHTML = recent.map((i) => `
    <li data-open="${i.id}">
      <span>${i.type === "lost" ? "😟" : "😊"}</span>
      <span><b>${esc(i.title)}</b> ${i.type === "lost" ? "reported lost" : "reported found"} at ${esc(i.location)}
      <small class="meta">• ${timeAgo(i.createdAt)}${i.status === "resolved" ? " • ✔ resolved" : ""}</small></span>
    </li>`).join("") || '<li class="meta">No activity yet.</li>';

  $("#resetBtn").hidden = !isAdmin;
}

// CSV export
$("#exportBtn").addEventListener("click", () => {
  const head = ["Type", "Title", "Category", "Location", "Date", "Status", "Posted by", "Phone"];
  const rows = items.map((i) =>
    [i.type, i.title, i.category, i.location, i.date, i.status, i.contact.name, i.contact.phone]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
  const blob = new Blob([[head.join(","), ...rows].join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "lost-and-found-report.csv";
  a.click();
  toast("⬇ CSV downloaded");
});

// =============== Admin ===============
function updateAdminBtn() {
  $("#adminBtn").textContent = isAdmin ? "🔓 Admin (Logout)" : "🔐 Admin";
}
updateAdminBtn();

$("#adminBtn").addEventListener("click", () => {
  if (isAdmin) {
    isAdmin = false;
    sessionStorage.removeItem("slf_admin");
    updateAdminBtn();
    toast("Logged out of admin");
    refreshCurrentView();
    return;
  }
  openModal(`
    <h2>🔐 Admin Login</h2>
    <p class="meta">Admin can view all contacts and delete any report. (Demo password: <b>admin123</b>)</p>
    <div class="action-row">
      <input type="password" id="adminPass" placeholder="Password" />
      <button class="btn btn-primary btn-small" data-admin="login">Login</button>
    </div>`);
});

$("#modalBody").addEventListener("click", (e) => {
  if (e.target.dataset.admin !== "login") return;
  if ($("#adminPass").value === ADMIN_PASSWORD) {
    isAdmin = true;
    sessionStorage.setItem("slf_admin", "1");
    updateAdminBtn();
    closeModal();
    toast("✅ Welcome, Admin!");
    refreshCurrentView();
  } else {
    toast("❌ Wrong password", true);
  }
});

$("#resetBtn").addEventListener("click", () => {
  if (!confirm("Reset everything back to demo data?")) return;
  items = getSampleItems();
  saveItems(items);
  toast("♻ Demo data restored");
  renderDashboard();
});

// =============== Start ===============
fillCategorySelects();
toggleTypeFields();
renderHome();