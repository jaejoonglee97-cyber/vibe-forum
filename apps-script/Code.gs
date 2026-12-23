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
  CAPACITY: 45,                              // 현장 참석 정원. 0이면 제한 없음
  ID_PREFIX: 'B27-',
  SEND_MAIL: true,                           // 접수 확인 메일 발송 여부
  SENDER_NAME: '서울특별시사회복지사협회',
  TEST_TO: ''                                // testMail을 받을 주소. 비우면 시트 소유자에게 보냅니다
};

var EVENT = {
  title: '열매똑똑 Smart Work 사회복지현장 바이브코딩 포럼 BEYOND 2027',
  when: '2027. 1. 6.(수) 14:00~17:00',
  place: '서울특별시사회복지사협회 205호 교육장',
  stream: '유튜브 ‘서울사회복지사’ 채널'
};

var LABEL = { offline: '현장 참석', online: '온라인 시청' };

var TARGETS = ['', '유나리 교수', '김종원 대표', '황흥기 대표'];

// 시트의 열은 위치가 아니라 머리글 이름으로 찾습니다. 순서를 바꾸거나 다른 열을 지워도 되지만,
// 아래 이름은 바꾸지 마세요(없으면 맨 끝에 새로 만듭니다).
var HEADERS = [
  '접수번호', '접수일시', '성함', '연락처', '소속 기관', '이메일', '참석 방법',
  '질문 대상', '사전 질문', '개인정보 동의', '사진 활용 동의', '확인 메일'
];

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

  var sh, col, row, id;
  try {
    sh = sheet_();
    col = cols_(sh);
    var width = sh.getLastColumn();
    var rows = sh.getLastRow() > 1
      ? sh.getRange(2, 1, sh.getLastRow() - 1, width).getValues()
      : [];

    var phoneDigits = v.phone.replace(/\D/g, '');
    var email = v.email.toLowerCase();
    var maxNo = 0, offlineCount = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (String(r[col['연락처'] - 1]).replace(/\D/g, '') === phoneDigits) {
        return json_({ ok: false, field: 'phone', message: '이미 이 연락처로 신청되어 있습니다. 변경이 필요하면 협회로 문의해 주세요.' });
      }
      if (String(r[col['이메일'] - 1]).trim().toLowerCase() === email) {
        return json_({ ok: false, field: 'email', message: '이미 이 이메일로 신청되어 있습니다. 변경이 필요하면 협회로 문의해 주세요.' });
      }
      var idText = String(r[col['접수번호'] - 1]);
      if (idText.indexOf(CONFIG.ID_PREFIX) === 0) {
        var no = parseInt(idText.slice(CONFIG.ID_PREFIX.length), 10);
        if (no > maxNo) maxNo = no;
      }
      if (r[col['참석 방법'] - 1] === LABEL.offline) offlineCount++;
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
    var values = {
      '접수번호': id,
      '접수일시': Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss'),
      '성함': v.name,
      '연락처': v.phone,
      '소속 기관': v.org,
      '이메일': v.email,
      '참석 방법': LABEL[v.attend],
      '질문 대상': v.target,
      '사전 질문': v.question,
      '개인정보 동의': '동의',
      '사진 활용 동의': v.photo,
      '확인 메일': CONFIG.SEND_MAIL ? '발송 중' : '미발송'
    };
    var line = [];
    for (var k = 0; k < width; k++) line.push('');
    HEADERS.forEach(function (h) { line[col[h] - 1] = safe_(values[h]); });
    sh.getRange(row, 1, 1, width).setNumberFormat('@').setValues([line]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  var mailed = false;
  if (CONFIG.SEND_MAIL) {
    mailed = sendMail_(v, id);
    sh.getRange(row, col['확인 메일']).setValue(mailed ? '발송' : '실패');
  }

  return json_({ ok: true, id: id, mailed: mailed });
}

/* ───────── 시트 준비 (처음 한 번 실행) ───────── */

function setupSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(CONFIG.SHEET_NAME) || ss.insertSheet(CONFIG.SHEET_NAME);
  var col = cols_(sh);
  sh.setFrozenRows(1);
  var widths = {
    '접수번호': 90, '접수일시': 150, '성함': 80, '연락처': 120, '소속 기관': 180, '이메일': 200, '참석 방법': 90,
    '질문 대상': 100, '사전 질문': 360, '개인정보 동의': 100, '사진 활용 동의': 110, '확인 메일': 80
  };
  HEADERS.forEach(function (h) { sh.setColumnWidth(col[h], widths[h]); });
  sh.getRange(2, 1, sh.getMaxRows() - 1, sh.getLastColumn()).setNumberFormat('@');
  sh.getRange(1, col['사전 질문'], sh.getMaxRows(), 1).setWrap(true);
  return sh;
}

/* ───────── 내부 함수 ───────── */

function sheet_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME) || setupSheet();
}

// 머리글 이름 → 열 번호. 필요한 열이 없으면 맨 끝에 머리글을 만듭니다.
function cols_(sh) {
  var last = sh.getLastColumn();
  var col = {};
  if (last > 0) {
    sh.getRange(1, 1, 1, last).getValues()[0].forEach(function (h, i) {
      h = String(h).trim();
      if (h && !col[h]) col[h] = i + 1;
    });
  }
  HEADERS.forEach(function (h) {
    if (col[h]) return;
    last++;
    if (sh.getMaxColumns() < last) sh.insertColumnsAfter(sh.getMaxColumns(), 1);
    sh.getRange(1, last).setValue(h).setFontWeight('bold').setBackground('#e8f3f2').setFontColor('#143537');
    col[h] = last;
  });
  return col;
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
    sh.getRange(2, cols_(sh)['참석 방법'], sh.getLastRow() - 1, 1).getValues()
      .forEach(function (r) { if (r[0] === LABEL.offline) n++; });
  }
  var remaining = Math.max(0, CONFIG.CAPACITY - n);
  return { capacity: CONFIG.CAPACITY, remaining: remaining, full: remaining === 0 };
}

function str_(x, max) {
  return String(x == null ? '' : x).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

function clean_(d) {
  return {
    name: str_(d.name, 30),
    phone: str_(d.phone, 13),
    org: str_(d.org, 60),
    email: str_(d.email, 100),
    attend: d.attend === 'offline' || d.attend === 'online' ? d.attend : '',
    target: TARGETS.indexOf(d.target) > -1 ? d.target : '',
    question: str_(d.question, 1000),
    consent: d.consent === true,
    photo: d.photo === true ? '동의' : d.photo === false ? '동의 안 함' : ''   // 빈칸 = 묻기 전에 신청한 사람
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

/* ───────── 확인 메일 ─────────
   Outlook은 Word 엔진으로 메일을 그려서 div 테두리·글꼴 상속이 깨집니다.
   그래서 틀은 표(table)와 bgcolor로만 만들고, 글꼴은 칸마다 직접 지정합니다. */

var FONT = "font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;word-break:keep-all;";

function p_(style, text) {
  return '<p style="margin:0;' + FONT + style + '">' + text + '</p>';
}

/* 메일 안의 한 구역. top·bottom = 위아래 여백 */
function block_(top, bottom, inner) {
  return '<tr><td bgcolor="#ffffff" style="background:#ffffff;padding:' + top + 'px 32px ' + bottom + 'px 32px;' + FONT + '">' + inner + '</td></tr>';
}

function infoRow_(k, val, last) {
  var line = last ? '' : 'border-bottom:1px solid #dfe5e5;';
  return '<tr>' +
    '<td width="96" valign="top" style="width:96px;padding:12px 0;' + line + FONT + 'font-size:15px;line-height:1.6;font-weight:bold;color:#0f7c77">' + k + '</td>' +
    '<td valign="top" style="padding:12px 0;' + line + FONT + 'font-size:15px;line-height:1.6;color:#143537">' + val + '</td>' +
    '</tr>';
}

function greeting_(v) {
  return v.attend === 'offline'
    ? '1월 6일 205호 교육장에서 뵙겠습니다.'
    : '온라인 링크는 포럼 15분 전 문자로 보내드립니다.';
}

function mailHtml_(v, id) {
  var offline = v.attend === 'offline';

  var body =
    block_(32, 0,
      '<table role="presentation" border="0" cellspacing="0" cellpadding="0"><tr><td width="28" height="4" bgcolor="#c25a4c" style="width:28px;height:4px;background:#c25a4c;font-size:1px;line-height:4px">&nbsp;</td></tr></table>' +
      p_('margin:14px 0 0 0;font-size:14px;line-height:1.6;font-weight:bold;color:#0f7c77', '열매똑똑 Smart Work 사회복지현장 바이브코딩 포럼') +
      p_('font-size:32px;line-height:1.4;font-weight:bold;color:#143537', 'BEYOND <span style="color:#0f7c77">2027</span>') +
      p_('font-size:15px;line-height:1.6;color:#5b6869', '만드는 시대를 넘어, 연결하는 시대로!')) +

    block_(30, 0,
      p_('font-size:20px;line-height:1.5;font-weight:bold;color:#143537', esc_(v.name) + '님, 참가 신청이 접수되었습니다.') +
      p_('margin:4px 0 0 0;font-size:15px;line-height:1.6;color:#5b6869', greeting_(v))) +

    block_(20, 24,
      '<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;border-top:2px solid #7a2f27">' +
      infoRow_('접수번호', '<b>' + esc_(id) + '</b>') +
      infoRow_('참석 방법', LABEL[v.attend]) +
      infoRow_('일시', EVENT.when) +
      infoRow_(offline ? '장소' : '시청', offline ? EVENT.place : EVENT.stream, true) +
      '</table>');

  // 바깥 표의 배경색과 안쪽 여백 6px이 포스터의 청록 액자가 됩니다
  return '<table role="presentation" align="center" width="600" border="0" cellspacing="0" cellpadding="6" bgcolor="#3d5557" style="width:600px;max-width:100%;background:#3d5557"><tr><td style="padding:6px">' +
    '<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%">' + body + '</table></td></tr></table>';
}

/* HTML을 못 읽는 메일 앱을 위한 글자만 있는 본문 */
function mailText_(v, id) {
  var offline = v.attend === 'offline';
  return [
    EVENT.title,
    '',
    v.name + '님, 참가 신청이 접수되었습니다.',
    greeting_(v),
    '',
    '접수번호: ' + id,
    '참석 방법: ' + LABEL[v.attend],
    '일시: ' + EVENT.when,
    offline ? '장소: ' + EVENT.place : '시청: ' + EVENT.stream
  ].join('\n');
}

/* MailApp은 구글 공용 서버 이름으로 나가서 받는 쪽이 협회 메일인지 확인하지 못하고 정크로 보내기 쉽습니다.
   GmailApp은 이 계정의 Gmail에서 직접 보내고, 보낸편지함에도 남습니다. */
function sendMail_(v, id) {
  try {
    GmailApp.sendEmail(
      v.email,
      '[BEYOND 2027] 참가 신청이 접수되었습니다 (' + id + ')',
      mailText_(v, id),
      { htmlBody: mailHtml_(v, id), name: CONFIG.SENDER_NAME }
    );
    return true;
  } catch (err) {
    console.error('메일 발송 실패: ' + err);
    return false;
  }
}

/* 메일 모양 확인용: 편집기에서 실행하면 현장·온라인 메일을 한 통씩 보냅니다.
   받는 곳은 CONFIG.TEST_TO, 비어 있으면 시트 소유자입니다. 시트에는 아무것도 저장하지 않습니다. */
function testMail() {
  var to = CONFIG.TEST_TO;
  if (!to) {
    var owner = SpreadsheetApp.getActiveSpreadsheet().getOwner();
    if (!owner) throw new Error('공유 드라이브의 시트는 소유자가 없습니다. CONFIG의 TEST_TO에 받을 주소를 넣어 주세요.');
    to = owner.getEmail();
  }
  ['offline', 'online'].forEach(function (attend) {
    var ok = sendMail_({ name: '홍길동', email: to, attend: attend, question: '시험 질문' }, CONFIG.ID_PREFIX + '시험');
    if (!ok) throw new Error('시험 메일을 보내지 못했습니다. 실행 로그를 확인해 주세요.');
  });
  console.log(to + ' 주소로 2통을 보냈습니다. 받은편지함에 없으면 정크(스팸) 메일함을 확인하세요.');
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
