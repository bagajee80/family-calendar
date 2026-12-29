// Firebase 콘솔 > 프로젝트 설정 > 내 앱 에서 나온 값. 공개되어도 되는 값이며, 일정은 firestore.rules 가 지킨다.
export const firebaseConfig = {
  apiKey: "AIzaSyC9tQ6Sn3WwdU9OAE23TkrX6clnemVSpO8",
  authDomain: "family-calendar-536d4.firebaseapp.com",
  projectId: "family-calendar-536d4",
  appId: "1:890579101705:web:4aab0a0840f0e84b90f0d8"
};
// 가족이 함께 쓰는 로그인 계정. 화면에서는 비밀번호만 묻는다. firestore.rules 의 주소와 같아야 한다.
// Firebase 비밀번호는 6자 이상이어야 해서, 숫자 4자리 앞에 이 글자를 붙여 보낸다.
// Firebase 콘솔에 넣는 비밀번호 = 이 글자 + 숫자 4자리 (예: family-0000)
export const PIN_PREFIX = "family-";
export const FAMILY_EMAIL = "family@family-calendar.invalid";
