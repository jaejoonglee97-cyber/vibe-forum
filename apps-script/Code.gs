/**
 * BEYOND 2027 · 사회복지현장 바이브코딩 포럼 참가 신청 — 구글 시트 저장용 Apps Script
 *
 * 쓰는 법 (자세한 순서는 README.md)
 *  1. 기관 Google 계정으로 새 스프레드시트를 만듭니다.
 *  2. [확장 프로그램] > [Apps Script]를 열고 이 파일 내용을 통째로 붙여 넣습니다.
 *  3. 아래 CONFIG를 확인하고, 함수 목록에서 setupSheet를 한 번 실행합니다(권한 승인).
 *  4. [배포] > [새 배포] > 웹 앱: 실행 사용자 '나', 액세스 권한 '모든 사용자'.
 *  5. 받은 /exec 주소를 assets/app.js의 GAS_URL에 넣습니다.
 *
 * 코드를 고친 뒤에는 [배포] > [배포 관리] > 연필 아이콘 > 버전 '새 버전'으로 다시 배포해야
 * 바뀐 코드가 적용됩니다(주소는 그대로 유지됩니다).
 *
 * 보안 메모
 *  - 신청자 정보는 이 시트에만 저장되고, 웹 페이지(doGet)에는 남은 자리 수만 돌려줍니다.
 *  - 시트 ID나 비밀번호가 코드에 들어가지 않습니다(시트에 붙은 스크립트이기 때문).
 *  - 시트 공유는 담당자만으로 제한하고, '링크가 있는 모든 사용자' 공유는 켜지 마세요.
 */

var CONFIG = {
  SHEET_NAME: '신청자',
  OPEN: '',                                  // 비우면 지금부터 접수. 예: '2026-12-22T09:00:00+09:00'
  CLOSE: '2027-01-05T23:59:59+09:00',        // 신청 마감 (assets/app.js와 같게)
  CAPACITY: 0,                               // 현장 참석 정원. 0이면 제한 없음
  ID_PREFIX: 'B27-',
  SEND_MAIL: true,                           // 접수 확인 메일 발송 여부
  SENDER_NAME: '서울특별시사회복지사협회',
  YOUTUBE_URL: '',                           // 방송 링크가 확정되면 넣으면 확인 메일에 들어갑니다
  CONTACT: ''                                // 문의처. 넣으면 확인 메일 하단에 들어갑니다
};

var EVENT = {
  title: '열매똑똑 Smart Work 사회복지현장 바이브코딩 포럼 BEYOND 2027',
  when: '2027. 1. 6.(수) 14:00~17:00',
  place: '서울특별시사회복지사협회 205호 교육장',
  stream: '유튜브 ‘서울사회복지사’'
};

var LABEL = { offline: '현장 참석', online: '온라인 시청' };

var DATA_OPTIONS = [
  '이용자 기본정보·접수 기록', '상담·사례관리 기록', '프로그램 참여·출석 기록',
  '만족도·성과 설문', '후원·자원봉사 기록', '아직 체계적으로 쌓는 데이터가 없음'
];
var BLOCK_OPTIONS = [
  '무엇을 쌓아야 할지 기준이 없다', '입력이 또 하나의 행정 업무가 된다', '엑셀·시스템마다 데이터가 흩어져 있다',
  '쌓아도 분석·활용하는 방법을 모르겠다', '개인정보·동의 처리가 걱정된다', 'AI에 넣어도 되는지 판단이 어렵다'
];
var BLOCK_MAX = 2;
var TARGETS = ['', '유나리 교수', '김종원 대표', '황흥기 대표'];

var HEADERS = [
  '접수번호', '접수일시', '성함', '연락처', '소속 기관', '직위', '이메일', '참석 방법',
  '쌓고 있는 데이터', '막히는 지점', '질문 대상', '사전 질문', '개인정보 동의', '확인 메일'
];
var COL = {};
HEADERS.forEach(function (h, i) { COL[h] = i + 1; });

/* ───────── 웹 요청 ───────── */

// 페이지가 열릴 때 신청 상태와 남은 자리만 알려 줍니다. 신청자 정보는 내보내지 않습니다.
function doGet() {
  return json_({ ok: true, state: state_(), offline: offline_(sheet_()) });
}

function doPost(e) {
  var d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, message: '요청 형식이 올바르지 않습니다.' });
  }

  // 자동 입력 방지 칸이 채워져 있으면 저장하지 않고 조용히 끝냅니다.
  if (d.website) return json_({ ok: true, id: '-', mailed: false });

  var st = state_();
  if (st !== 'open') {
    return json_({
      ok: false, state: st,
      message: st === 'before' ? '아직 신청 기간이 아닙니다.' : '신청이 마감되었습니다.'
    });
  }

  var v = clean_(d);
  var bad = validate_(v);
  if (bad) return json_(bad);

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
  } catch (err) {
    return json_({ ok: false, message: '신청이 몰리고 있습니다. 잠시 후 다시 제출해 주세요.' });
  }

  var sh, row, id;
  try {
    sh = sheet_();
    var rows = sh.getLastRow() > 1
      ? sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS.length).getValues()
      : [];

    var phoneDigits = v.phone.replace(/\D/g, '');
    var email = v.email.toLowerCase();
    var maxNo = 0, offlineCount = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (String(r[COL['연락처'] - 1]).replace(/\D/g, '') === phoneDigits) {
        return json_({ ok: false, field: 'phone', message: '이미 이 연락처로 신청되어 있습니다. 변경이 필요하면 협회로 문의해 주세요.' });
      }
      if (String(r[COL['이메일'] - 1]).trim().toLowerCase() === email) {
        return json_({ ok: false, field: 'email', message: '이미 이 이메일로 신청되어 있습니다. 변경이 필요하면 협회로 문의해 주세요.' });
      }
      var idText = String(r[0]);
      if (idText.indexOf(CONFIG.ID_PREFIX) === 0) {
        var no = parseInt(idText.slice(CONFIG.ID_PREFIX.length), 10);
        if (no > maxNo) maxNo = no;
      }
      if (r[COL['참석 방법'] - 1] === LABEL.offline) offlineCount++;
    }

    if (v.attend === 'offline' && CONFIG.CAPACITY > 0 && offlineCount >= CONFIG.CAPACITY) {
      return json_({
        ok: false, field: 'attend', state: 'open',
        offline: { capacity: CONFIG.CAPACITY, remaining: 0, full: true },
        message: '현장 참석이 방금 마감되었습니다. 온라인 시청으로 신청해 주세요.'
      });
    }

    id = CONFIG.ID_PREFIX + ('000' + (maxNo + 1)).slice(-4);
    row = sh.getLastRow() + 1;
    var values = [
      id,
      Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss'),
      v.name, v.phone, v.org, v.position, v.email, LABEL[v.attend],
      v.data.join(', '), v.block.join(', '), v.target, v.question,
      '동의', CONFIG.SEND_MAIL ? '발송 중' : '미발송'
    ].map(safe_);
    sh.getRange(row, 1, 1, HEADERS.length).setNumberFormat('@').setValues([values]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  var mailed = false;
  if (CONFIG.SEND_MAIL) {
    mailed = sendMail_(v, id);
    sh.getRange(row, COL['확인 메일']).setValue(mailed ? '발송' : '실패');
  }

  return json_({ ok: true, id: id, mailed: mailed });
}

/* ───────── 시트 준비 (처음 한 번 실행) ───────── */

function setupSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(CONFIG.SHEET_NAME) || ss.insertSheet(CONFIG.SHEET_NAME);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
    .setFontWeight('bold').setBackground('#e8f3f2').setFontColor('#143537');
  sh.setFrozenRows(1);
  var widths = [90, 150, 80, 120, 180, 90, 200, 90, 260, 260, 100, 360, 90, 80];
  widths.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.getRange(2, 1, sh.getMaxRows() - 1, HEADERS.length).setNumberFormat('@');
  sh.getRange(1, COL['사전 질문'], sh.getMaxRows(), 1).setWrap(true);
  return sh;
}

/* ───────── 내부 함수 ───────── */

function sheet_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  return sh || setupSheet();
}

function state_() {
  var now = new Date();
  if (CONFIG.OPEN && now < new Date(CONFIG.OPEN)) return 'before';
  return now > new Date(CONFIG.CLOSE) ? 'closed' : 'open';
}

function offline_(sh) {
  if (!(CONFIG.CAPACITY > 0)) return { capacity: 0 };
  var n = 0;
  if (sh.getLastRow() > 1) {
    sh.getRange(2, COL['참석 방법'], sh.getLastRow() - 1, 1).getValues()
      .forEach(function (r) { if (r[0] === LABEL.offline) n++; });
  }
  var remaining = Math.max(0, CONFIG.CAPACITY - n);
  return { capacity: CONFIG.CAPACITY, remaining: remaining, full: remaining === 0 };
}

function str_(x, max) {
  return String(x == null ? '' : x).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

function pick_(arr, allowed, max) {
  if (!Array.isArray(arr)) return [];
  var out = [];
  arr.forEach(function (x) {
    x = String(x);
    if (allowed.indexOf(x) > -1 && out.indexOf(x) === -1) out.push(x);
  });
  return out.slice(0, max);
}

function clean_(d) {
  var data = pick_(d.data, DATA_OPTIONS, DATA_OPTIONS.length);
  if (data.indexOf(DATA_OPTIONS[DATA_OPTIONS.length - 1]) > -1) data = [DATA_OPTIONS[DATA_OPTIONS.length - 1]];
  return {
    name: str_(d.name, 30),
    phone: str_(d.phone, 13),
    org: str_(d.org, 60),
    position: str_(d.position, 30),
    email: str_(d.email, 100),
    attend: d.attend === 'offline' || d.attend === 'online' ? d.attend : '',
    data: data,
    block: pick_(d.block, BLOCK_OPTIONS, BLOCK_MAX),
    target: TARGETS.indexOf(d.target) > -1 ? d.target : '',
    question: str_(d.question, 1000),
    consent: d.consent === true
  };
}

function validate_(v) {
  if (!v.name) return { ok: false, field: 'name', message: '성함을 입력해 주세요.' };
  if (!/^01[016789]\d{7,8}$/.test(v.phone.replace(/\D/g, ''))) return { ok: false, field: 'phone', message: '휴대전화 번호를 010-0000-0000 형식으로 입력해 주세요.' };
  if (!v.org) return { ok: false, field: 'org', message: '소속 기관을 입력해 주세요.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return { ok: false, field: 'email', message: '이메일 주소를 다시 확인해 주세요.' };
  if (!v.attend) return { ok: false, field: 'attend', message: '현장 참석과 온라인 시청 중 하나를 선택해 주세요.' };
  if (!v.consent) return { ok: false, field: 'consent', message: '개인정보 수집·이용에 동의해야 신청할 수 있습니다.' };
  return null;
}

// =, +, -, @ 로 시작하는 값이 수식으로 실행되지 않게 막습니다.
function safe_(x) {
  x = String(x);
  return /^[=+\-@\t\r]/.test(x) ? "'" + x : x;
}

function esc_(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function sendMail_(v, id) {
  try {
    var where = v.attend === 'offline'
      ? EVENT.place
      : EVENT.stream + (CONFIG.YOUTUBE_URL ? ' (<a href="' + esc_(CONFIG.YOUTUBE_URL) + '">바로가기</a>)' : ' · 링크는 행사 전에 다시 안내드립니다');
    var row = function (k, val) {
      return '<tr><td style="padding:8px 12px 8px 0;color:#0f7c77;font-weight:bold;white-space:nowrap;vertical-align:top">' + k +
        '</td><td style="padding:8px 0;color:#143537">' + val + '</td></tr>';
    };
    var html =
      '<div style="font-family:\'Apple SD Gothic Neo\',\'Malgun Gothic\',sans-serif;max-width:560px;margin:0 auto;border:6px solid #3d5557;padding:28px">' +
      '<div style="width:24px;height:4px;background:#c25a4c;margin-bottom:14px"></div>' +
      '<p style="margin:0;color:#0f7c77;font-weight:bold">열매똑똑 Smart Work 사회복지현장 바이브코딩 포럼</p>' +
      '<p style="margin:4px 0 18px;font-size:28px;font-weight:900;color:#143537">BEYOND <span style="color:#0f7c77">2027</span></p>' +
      '<p style="margin:0 0 16px;color:#143537">' + esc_(v.name) + '님, 참가 신청이 접수되었습니다.</p>' +
      '<table style="border-collapse:collapse;border-top:2px solid #7a2f27;width:100%;font-size:15px">' +
      row('접수번호', '<b>' + esc_(id) + '</b>') +
      row('참석 방법', LABEL[v.attend]) +
      row('일시', EVENT.when) +
      row(v.attend === 'offline' ? '장소' : '시청', where) +
      '</table>' +
      '<p style="margin:18px 0 0;color:#5b6869;font-size:14px">당일 질의응답 시간에 사전 질문에 답변드립니다.</p>' +
      (CONFIG.CONTACT ? '<p style="margin:8px 0 0;color:#5b6869;font-size:14px">' + esc_(CONFIG.CONTACT) + '</p>' : '') +
      '<p style="margin:20px 0 0;color:#8a9596;font-size:12px">직접 신청하지 않으셨다면 이 메일은 무시하셔도 됩니다.</p>' +
      '</div>';

    MailApp.sendEmail({
      to: v.email,
      subject: '[BEYOND 2027] 참가 신청이 접수되었습니다 (' + id + ')',
      htmlBody: html,
      name: CONFIG.SENDER_NAME
    });
    return true;
  } catch (err) {
    console.error('메일 발송 실패: ' + err);
    return false;
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
