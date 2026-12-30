// 로그인, 캘린더 목록, 저장(Firebase). 달력 화면은 index.html 에 있다.
//   doors/{열쇠}            열쇠 = SHA-256(링크:비밀번호). 맞는 열쇠를 알아야 캘린더를 찾는다
//   cals/{id}               이름. 아래에 events, members, devices(들어온 기기), private(관리자만)
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, signInAnonymously, signInWithPopup, GoogleAuthProvider, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, deleteDoc, writeBatch, onSnapshot, disableNetwork, enableNetwork } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { firebaseConfig } from "./config.js";

const app = initializeApp(firebaseConfig);
const fs = getFirestore(app);
const $ = (id) => document.getElementById(id);
const box = $("gbox");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const link = /^#[A-Za-z0-9]{10}$/.test(location.hash) ? location.hash.slice(1) : "";
// 휴대폰의 getAuth 는 Google 로그인 창을 준비할 때까지 멈춰 있다. 링크로 연 달력에는 필요 없으므로 뺀다.
const auth = link ? initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] }) : getAuth(app);
const urlOf = (l) => location.origin + "/#" + l;
const isGoogle = () => !!auth.currentUser && !auth.currentUser.isAnonymous;

/* ---- 이 기기에서 연 캘린더 ---- */
const mine = () => { try { return JSON.parse(localStorage.getItem("fc-cals")) || []; } catch { return []; } };
const keep = (list) => { try { localStorage.setItem("fc-cals", JSON.stringify(list)); } catch {} };
const remember = (x) => keep([x, ...mine().filter((y) => y.l !== x.l)]);
const forget = (l) => keep(mine().filter((y) => y.l !== l));

/* ---- 작은 도구 ---- */
const ABC = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const rand = (n) => { let s = ""; while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < 224 && s.length < n) s += ABC[b % 56]; return s; };
const keyOf = async (l, pin) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(l + ":" + pin)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const why = (e) => ({
  "auth/network-request-failed": "인터넷 연결을 확인해 주세요.",
  "auth/popup-blocked": "로그인 창이 막혔습니다. Safari나 Chrome에서 이 주소를 열어 주세요.",
  "auth/popup-closed-by-user": "로그인 창이 닫혔습니다. 다시 눌러 주세요.",
  "auth/cancelled-popup-request": "로그인 창이 닫혔습니다. 다시 눌러 주세요.",
  "auth/too-many-requests": "너무 많이 시도했습니다. 몇 분 뒤 다시 해 주세요.",
  "unavailable": "인터넷 연결을 확인해 주세요.",
}[e?.code] || "하지 못했습니다. 잠시 뒤 다시 해 주세요.");
const say = (s) => { const p = box.querySelector(".err"); if (p) p.textContent = s; };
const digits = (el) => { el.oninput = () => { el.value = el.value.replace(/\D/g, "").slice(0, 4); }; };
const go = (l) => { if (location.hash === "#" + l) location.reload(); else location.hash = l; };
const show = (html) => { $("gate").hidden = false; box.innerHTML = html; };
addEventListener("hashchange", () => location.reload());
$("homebtn").onclick = () => { history.pushState(null, "", "/"); location.reload(); };

/* ---- 달력 열기 ---- */
const timed = (write) => {
  if (!navigator.onLine) return Promise.reject({ code: "unavailable" });
  let t;
  return Promise.race([write(), new Promise((_, no) => { t = setTimeout(() => no({ code: "unavailable" }), 10000); })])
    .finally(() => clearTimeout(t));
};
const snap = (d) => ({ id: d.id, exists: d.exists(), data: () => d.data(), metadata: d.metadata });
const live = { includeMetadataChanges: true };
const dbFor = (c) => {
  const at = (p) => (p === "meta/main" ? "cals/" + c : "cals/" + c + "/" + p);
  return {
    doc: (p) => {
      const ref = doc(fs, at(p));
      return {
        set: (x) => timed(() => setDoc(ref, x, { merge: p === "meta/main" })),
        delete: () => timed(() => deleteDoc(ref)),
        onSnapshot: (ok, no) => onSnapshot(ref, live, (d) => ok(snap(d)), no),
      };
    },
    collection: (p) => ({
      onSnapshot: (ok, no) => onSnapshot(collection(fs, at(p)), live, (q) => ok({ docs: q.docs.map(snap), metadata: q.metadata }), no),
    }),
  };
};
const downloads = {
  save: async ({ filename, data }) => {
    const url = URL.createObjectURL(new Blob([data], { type: "text/calendar;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  },
};
// 멈춘 연결을 끊고 다시 잇는다
let busy = false;
const retry = async () => { if (busy) return; busy = true; try { await disableNetwork(fs); await enableNetwork(fs); } catch {} busy = false; };
function open(c) {
  remember({ l: link, c, n: mine().find((x) => x.l === link)?.n || "" });
  $("gate").hidden = true;
  window.cloudReady({
    db: dbFor(c), downloads, owner: isGoogle(), retry,
    named: (n) => { if (mine().find((x) => x.l === link)?.n !== n) remember({ l: link, c, n }); },
    lost: () => { document.querySelectorAll("dialog[open]").forEach((x) => x.close()); askPin("비밀번호가 바뀌었거나 닫힌 캘린더입니다."); },
    leave: async () => {
      if (!isGoogle()) await deleteDoc(doc(fs, "cals/" + c + "/devices/" + auth.currentUser.uid)).catch(() => {});
      forget(link); location.replace("/");
    },
  });
}

/* ---- 비밀번호 화면 ---- */
let used = false;
function askPin(msg = "") {
  const known = mine().find((x) => x.l === link);
  show(`<form id="pform"><h1>${esc(known?.n || "캘린더")}</h1><label for="gpw">비밀번호 숫자 4자리</label><input id="gpw" class="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off"><button id="gok">열기</button><p class="err" role="alert">${esc(msg)}</p></form>`);
  const pw = $("gpw"), ok = $("gok");
  pw.oninput = () => { pw.value = pw.value.replace(/\D/g, ""); if (pw.value.length === 4) $("pform").requestSubmit(); };
  $("pform").onsubmit = async (e) => {
    e.preventDefault();
    if (ok.disabled) return;
    if (pw.value.length !== 4) return say("숫자 4자리를 넣어 주세요.");
    ok.disabled = true; say("");
    try {
      if (!auth.currentUser) await signInAnonymously(auth);
      const key = await keyOf(link, pw.value), door = await getDoc(doc(fs, "doors/" + key));
      if (!door.exists()) { say("비밀번호가 맞지 않습니다."); pw.value = ""; pw.focus(); }
      else {
        const c = door.data().cal;
        await setDoc(doc(fs, `cals/${c}/devices/${auth.currentUser.uid}`), { door: key, at: Date.now() });
        if (used) { remember({ l: link, c, n: known?.n || "" }); return location.reload(); }
        used = true; open(c); return;
      }
    } catch (x) { say(why(x)); pw.value = ""; }
    ok.disabled = false;
  };
}

/* ---- 첫 화면 ---- */
function home(msg = "") {
  const list = mine();
  show(`<h1>우리<br>캘린더</h1>${list.map((x, i) => `<div class="card"><strong>${esc(x.n || "캘린더")}</strong><div class="acts"><button class="main" data-open="${i}">열기</button></div></div>`).join("") || "<p>받은 링크를 누르면 캘린더가 열립니다.</p>"}
    <button class="sub" id="admin" style="margin-top:28px">관리자: 캘린더 만들기·관리</button><p class="err" role="alert">${esc(msg)}</p>`);
  box.querySelectorAll("[data-open]").forEach((b) => { b.onclick = () => go(list[b.dataset.open].l); });
  $("admin").onclick = async () => {
    say("");
    try { await signInWithPopup(auth, new GoogleAuthProvider()); show("<p>여는 중입니다.</p>"); await manage(); }
    catch (e) { say(why(e)); }
  };
}

async function manage(msg = "") {
  let cals;
  try {
    const q = await getDocs(collection(fs, "cals"));
    cals = await Promise.all(q.docs.map(async (d) => ({ c: d.id, ...d.data(), ...((await getDoc(doc(fs, `cals/${d.id}/private/info`))).data() || {}) })));
  } catch (e) {
    if (e?.code !== "permission-denied") return home(why(e));
    const who = auth.currentUser?.email || "";
    await signOut(auth);
    return home(`${who} 계정은 관리자가 아닙니다. 관리자 Google 계정으로 로그인해 주세요.`);
  }
  cals.sort((a, b) => a.at - b.at);
  show(`<h1>내 캘린더</h1>${cals.map((x, i) => `<div class="card" data-i="${i}"><strong>${esc(x.name)}</strong><p>${esc(urlOf(x.link))}</p><p>비밀번호 ${esc(x.pin)}</p><div class="acts"><button class="main" data-a="open">열기</button><button data-a="share">링크 보내기</button><button data-a="edit">이름·비밀번호</button><button class="del" data-a="del">삭제</button></div></div>`).join("") || "<p>아직 만든 캘린더가 없습니다. 아래에서 만들어 보세요.</p>"}
    <p class="err" role="alert">${esc(msg)}</p>
    <form id="nform"><h2>새 캘린더</h2><label for="nn">이름</label><input id="nn" maxlength="20" placeholder="예: 팀 캘린더" autocomplete="off"><label for="np">비밀번호 숫자 4자리</label><input id="np" class="pin" inputmode="numeric" maxlength="4" autocomplete="off"><button id="nok">만들기</button></form>
    <button class="sub" id="out" style="margin-top:28px">관리자 로그아웃</button>`);
  digits($("np"));
  $("out").onclick = async () => { await signOut(auth); home(); };
  $("nform").onsubmit = async (e) => {
    e.preventDefault();
    const name = $("nn").value.trim(), pin = $("np").value;
    if (!name) return say("이름을 적어 주세요."), $("nn").focus();
    if (pin.length !== 4) return say("비밀번호는 숫자 4자리로 정해 주세요."), $("np").focus();
    $("nok").disabled = true;
    try {
      const l = rand(10), c = rand(20), key = await keyOf(l, pin), b = writeBatch(fs);
      b.set(doc(fs, "cals/" + c), { name, at: Date.now() });
      b.set(doc(fs, `cals/${c}/private/info`), { link: l, pin, door: key });
      b.set(doc(fs, "doors/" + key), { cal: c });
      await timed(() => b.commit());
      remember({ l, c, n: name });
      await manage(`'${name}'을(를) 만들었습니다. 링크를 보내고 비밀번호를 알려 주세요.`);
      scrollTo(0, 0); $("gate").scrollTo(0, 0);
    } catch (x) { say(why(x)); $("nok").disabled = false; }
  };
  box.querySelectorAll("[data-a]").forEach((b) => {
    const card = b.closest(".card"), x = cals[card.dataset.i];
    b.onclick = () => ({
      open: () => { remember({ l: x.link, c: x.c, n: x.name }); go(x.link); },
      share: async () => {
        const text = `${x.name}\n${urlOf(x.link)}`;
        try { if (navigator.share && matchMedia("(pointer:coarse)").matches) return await navigator.share({ text }); } catch (e) { if (e.name === "AbortError") return; }
        try { await navigator.clipboard.writeText(text); say("링크를 복사했습니다. 비밀번호는 따로 알려 주세요."); }
        catch { say("링크를 길게 눌러 복사해 주세요."); }
      },
      edit: () => edit(x, card),
      del: async () => {
        if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "일정까지 모두 삭제"; return; }
        b.disabled = true;
        try { await wipe(x); forget(x.link); await manage(`'${x.name}'을(를) 삭제했습니다.`); } catch (e) { say(why(e)); b.disabled = false; }
      },
    })[b.dataset.a]();
  });
}

function edit(x, card) {
  card.innerHTML = `<form><label for="xn" style="margin-top:0">이름</label><input id="xn" maxlength="20" autocomplete="off"><label for="xp">비밀번호 숫자 4자리</label><input id="xp" class="pin" inputmode="numeric" maxlength="4" autocomplete="off"><p>비밀번호를 바꾸면 들어와 있던 사람도 모두 새 비밀번호를 넣어야 합니다.</p><div class="acts"><button type="button" id="xc">취소</button><button class="main" id="xs">저장</button></div></form>`;
  $("xn").value = x.name; $("xp").value = x.pin; digits($("xp"));
  $("xc").onclick = () => manage();
  card.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    const name = $("xn").value.trim(), pin = $("xp").value;
    if (!name || pin.length !== 4) return say("이름과 숫자 4자리 비밀번호를 모두 적어 주세요.");
    $("xs").disabled = true;
    try {
      const b = writeBatch(fs);
      b.set(doc(fs, "cals/" + x.c), { name }, { merge: true });
      if (pin !== x.pin) {
        const key = await keyOf(x.link, pin);
        b.delete(doc(fs, "doors/" + x.door));
        b.set(doc(fs, "doors/" + key), { cal: x.c });
        b.set(doc(fs, `cals/${x.c}/private/info`), { link: x.link, pin, door: key });
      }
      await timed(() => b.commit());
      await manage("바꿨습니다.");
    } catch (err) { say(why(err)); $("xs").disabled = false; }
  };
}

// 문을 먼저 없애 아무도 못 들어오게 한 뒤 내용을 지운다. 중간에 끊기면 목록에 남아 다시 지울 수 있다.
async function wipe(x) {
  await deleteDoc(doc(fs, "doors/" + x.door));
  for (const p of ["events", "members", "devices"]) {
    const refs = (await getDocs(collection(fs, `cals/${x.c}/${p}`))).docs.map((d) => d.ref);
    while (refs.length) { const b = writeBatch(fs); refs.splice(0, 400).forEach((r) => b.delete(r)); await b.commit(); }
  }
  const b = writeBatch(fs);
  b.delete(doc(fs, `cals/${x.c}/private/info`)); b.delete(doc(fs, "cals/" + x.c));
  await b.commit();
}

/* ---- 시작 ---- */
const first = await new Promise((r) => { const off = onAuthStateChanged(auth, (u) => { off(); r(u); }); });
if (!link) { if (first && !first.isAnonymous) manage(); else home(); }
else {
  const known = mine().find((x) => x.l === link);
  if (!known || !first) askPin();
  else { used = true; open(known.c); }
}
