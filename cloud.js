// 로그인과 저장(Firebase). 화면은 index.html 에 있다.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { firebaseConfig, FAMILY_EMAIL, PIN_PREFIX } from "./config.js";

const $ = (id) => document.getElementById(id);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const fs = getFirestore(app);

// 연결이 없으면 저장 버튼이 멈춰 있지 않도록 10초 뒤 실패로 알린다.
const timed = (write) => {
  if (!navigator.onLine) return Promise.reject({ code: "unavailable" });
  let t;
  return Promise.race([write(), new Promise((_, no) => { t = setTimeout(() => no({ code: "unavailable" }), 10000); })])
    .finally(() => clearTimeout(t));
};
const snap = (d) => ({ id: d.id, exists: d.exists(), data: () => d.data(), metadata: d.metadata });
const live = { includeMetadataChanges: true };

const db = {
  doc: (path) => {
    const ref = doc(fs, path);
    return {
      set: (x) => timed(() => setDoc(ref, x)),
      delete: () => timed(() => deleteDoc(ref)),
      onSnapshot: (ok, no) => onSnapshot(ref, live, (d) => ok(snap(d)), no),
    };
  },
  collection: (path) => ({
    onSnapshot: (ok, no) => onSnapshot(collection(fs, path), live, (q) => ok({ docs: q.docs.map(snap), metadata: q.metadata }), no),
  }),
};

const downloads = {
  save: async ({ filename, data }) => {
    const url = URL.createObjectURL(new Blob([data], { type: "text/calendar;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  },
};

let opened = false;
onAuthStateChanged(auth, (user) => {
  if (user) {
    opened = true;
    $("gate").hidden = true;
    window.cloudReady({ db, downloads, logout: () => signOut(auth) });
  } else if (opened) {
    location.reload(); // 화면에 남은 일정을 지운다
  } else {
    $("gwait").hidden = true; $("gin").hidden = false;
  }
});

const WHY = {
  "auth/invalid-credential": "비밀번호가 맞지 않습니다.",
  "auth/wrong-password": "비밀번호가 맞지 않습니다.",
  "auth/user-not-found": "비밀번호가 맞지 않습니다.",
  "auth/too-many-requests": "여러 번 틀렸습니다. 몇 분 뒤 다시 해 주세요.",
  "auth/network-request-failed": "인터넷 연결을 확인해 주세요.",
};
$("gform").onsubmit = async (e) => {
  e.preventDefault();
  if ($("gok").disabled) return;
  $("gok").disabled = true; $("gerr").textContent = "";
  try { await signInWithEmailAndPassword(auth, FAMILY_EMAIL, PIN_PREFIX + $("gpw").value); $("gpw").value = ""; }
  catch (x) { $("gerr").textContent = WHY[x.code] || "로그인하지 못했습니다. 잠시 뒤 다시 해 주세요."; $("gpw").value = ""; $("gpw").focus(); }
  $("gok").disabled = false;
};
// 4자리를 다 누르면 바로 들어간다.
$("gpw").oninput = () => {
  $("gpw").value = $("gpw").value.replace(/\D/g, "");
  if ($("gpw").value.length === 4) $("gform").requestSubmit();
};
