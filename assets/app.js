/* ───────── 설정 ─────────
   GAS_URL: Apps Script 웹앱을 배포한 뒤 받은 /exec 주소를 붙여 넣으세요.
            비워 두면 미리보기 모드로 동작하며 아무것도 저장하지 않습니다.
   OPEN/CLOSE: 신청 기간. apps-script/Code.gs의 값과 똑같이 맞춰 주세요.
               (실제 접수 가능 여부는 Apps Script가 최종 판단합니다.)
   YOUTUBE_URL: 방송 링크가 확정되면 넣으세요. 비워 두면 채널 이름만 보입니다.
   CONTACT: 문의처(예: '문의 02-000-0000 · 담당 ○○○'). 비워 두면 표시하지 않습니다. */
var CONFIG = {
  GAS_URL: 'https://script.google.com/macros/s/AKfycbwGAjmijIhJRYWEhcirkuO6JhBZrP5QoMQ9J1kf4T5EcqZt5-dnF1ES_yIim0h4dDceAg/exec',
  OPEN: '',                               // 비우면 지금부터 접수
  CLOSE: '2027-01-05T23:59:59+09:00',
  YOUTUBE_URL: '',
  CONTACT: ''
};

var PLACE = { offline: '서울특별시사회복지사협회 205호 교육장', online: '유튜브 ‘서울사회복지사’' };
var LABEL = { offline: '현장 참석', online: '온라인 시청' };

var $ = function (id) { return document.getElementById(id); };
var form = $('form');
var DEMO = !CONFIG.GAS_URL;
var OPEN = CONFIG.OPEN ? new Date(CONFIG.OPEN) : null;
var CLOSE = new Date(CONFIG.CLOSE);

/* 날짜 표기: 1. 5.(화) */
function shortDate(d, withYear) {
  var p = {};
  new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' })
    .formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
  return (withYear ? p.year + '. ' : '') + p.month + '. ' + p.day + '.(' + p.weekday + ')';
}

/* 정보 영역 채우기 */
(function fillInfo() {
  $('i-period').textContent = (OPEN ? shortDate(OPEN, true) + ' ~ ' : '') + shortDate(CLOSE, true) + '까지';
  if (CONFIG.YOUTUBE_URL) {
    var a = document.createElement('a');
    a.href = CONFIG.YOUTUBE_URL;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = '유튜브 ‘서울사회복지사’';
    $('i-stream').textContent = '';
    $('i-stream').appendChild(a);
  }
  if (CONFIG.CONTACT) {
    $('contact').textContent = CONFIG.CONTACT;
    $('contact').hidden = false;
  }
})();

/* 흐르는 선 (포스터 오른쪽 장식) */
(function drawWaves() {
  var svg = $('waves');
  if (!svg) return;
  var NS = 'http://www.w3.org/2000/svg';
  var N = 12;
  var dots = { 1: 0.52, 4: 0.22, 7: 0.47 };   // 선 번호: 원을 놓을 위치(0~1)

  function bez(p0, p1, p2, p3, t) {
    var u = 1 - t;
    return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
  }

  for (var i = 0; i < N; i++) {
    var k = i / (N - 1);
    // 1구간: 아래에서 고리처럼 올라와 오른쪽으로
    var a = [60 + i * 10, 560, 40 + i * 9, 470 - i * 4, 130 + i * 5, 410 - i * 6, 270, 395 - i * 7];
    // 2구간: 오른쪽 위로 휘어 올라가며 퍼짐
    var b = [270, 395 - i * 7, 400 + i * 2, 375 - i * 8, 450 + i * 3 - k * 10, 260 - i * 10, 620, 150 - i * 16];
    var d = 'M' + a[0] + ' ' + a[1] + ' C' + a.slice(2).join(' ') + ' C' + b.slice(2).join(' ');
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);

    if (dots[i] != null) {
      var t = dots[i];
      var seg = i === 4 ? a : b;
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', bez(seg[0], seg[2], seg[4], seg[6], t).toFixed(1));
      c.setAttribute('cy', bez(seg[1], seg[3], seg[5], seg[7], t).toFixed(1));
      c.setAttribute('r', '5');
      svg.appendChild(c);
    }
  }
})();

/* 신청 상태 표시 */
function applyState(state, offline) {
  var pill = $('pill'), notice = $('notice'), btn = $('submit');
  pill.className = 'pill';
  notice.hidden = true;
  btn.disabled = false;

  if (state === 'before') {
    pill.textContent = shortDate(OPEN) + ' 신청 시작';
    pill.classList.add('is-wait');
    notice.textContent = '신청은 ' + shortDate(OPEN, true) + '부터 받습니다.';
    notice.hidden = false;
    btn.disabled = true;
  } else if (state === 'closed') {
    pill.textContent = '신청 마감';
    pill.classList.add('is-closed');
    notice.textContent = '신청이 마감되었습니다. 당일 유튜브 ‘서울사회복지사’에서 시청하실 수 있습니다.';
    notice.hidden = false;
    btn.disabled = true;
  } else {
    pill.textContent = '신청 접수 중 · ' + shortDate(CLOSE) + '까지';
  }

  if (offline && offline.capacity > 0) {
    var radio = $('f-offline');
    if (offline.full) {
      radio.disabled = true;
      radio.checked = false;
      $('offline-note').textContent = '현장 참석은 마감되었습니다. 온라인 시청으로 신청해 주세요.';
    } else {
      radio.disabled = false;
      $('offline-note').textContent = PLACE.offline + ' · 남은 자리 ' + offline.remaining + '석';
    }
  }
}

function clockState() {
  var now = new Date();
  if (OPEN && now < OPEN) return 'before';
  return now > CLOSE ? 'closed' : 'open';
}

if (DEMO) {
  $('demo').hidden = false;
  applyState('open');
} else {
  applyState(clockState());
  fetch(CONFIG.GAS_URL)
    .then(function (r) { return r.json(); })
    .then(function (s) { if (s && s.ok) applyState(s.state, s.offline); })
    .catch(function () {});
}

/* 연락처 자동 하이픈 */
function formatPhone(v) {
  var d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length < 4) return d;
  if (d.length < 8) return d.slice(0, 3) + '-' + d.slice(3);
  if (d.length < 11) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
  return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
}
$('f-phone').addEventListener('input', function (e) { e.target.value = formatPhone(e.target.value); });

/* 질문 글자 수 */
$('f-question').addEventListener('input', function (e) {
  $('q-count').textContent = e.target.value.length + ' / 1000';
});

/* 사전 질문: '없음'은 다른 항목과 함께 고를 수 없고, 막히는 지점은 2개까지 */
var BLOCK_MAX = 2;
function checks(name) { return [].slice.call(form.querySelectorAll('input[name="' + name + '"]')); }
function checkedValues(name) { return checks(name).filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); }

$('g-data').addEventListener('change', function (e) {
  if (!e.target.checked) return;
  var isNone = e.target.hasAttribute('data-none');
  checks('data').forEach(function (c) {
    if (c !== e.target && (isNone || c.hasAttribute('data-none'))) c.checked = false;
  });
});

function limitBlock() {
  var full = checkedValues('block').length >= BLOCK_MAX;
  checks('block').forEach(function (c) { c.disabled = full && !c.checked; });
}
$('g-block').addEventListener('change', limitBlock);

/* 검증 */
function setErr(field, msg) {
  var box = form.querySelector('[data-f="' + field + '"]');
  var err = $('e-' + field);
  if (box) box.classList.toggle('bad', !!msg);
  if (err) err.textContent = msg || '';
}

function collect() {
  var attend = form.querySelector('input[name="attend"]:checked');
  return {
    name: $('f-name').value.trim(),
    phone: $('f-phone').value.trim(),
    org: $('f-org').value.trim(),
    position: $('f-position').value.trim(),
    email: $('f-email').value.trim(),
    attend: attend ? attend.value : '',
    data: checkedValues('data'),
    block: checkedValues('block'),
    target: $('f-target').value,
    question: $('f-question').value.trim(),
    consent: $('f-consent').checked,
    website: $('f-website').value
  };
}

function validate(d) {
  var errs = {};
  if (!d.name) errs.name = '성함을 입력해 주세요.';
  if (!/^01[016789]\d{7,8}$/.test(d.phone.replace(/\D/g, ''))) errs.phone = '휴대전화 번호를 010-0000-0000 형식으로 입력해 주세요.';
  if (!d.org) errs.org = '소속 기관을 입력해 주세요.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errs.email = '이메일 주소를 다시 확인해 주세요.';
  if (!d.attend) errs.attend = '현장 참석과 온라인 시청 중 하나를 선택해 주세요.';
  if (!d.consent) errs.consent = '개인정보 수집·이용에 동의해야 신청할 수 있습니다.';
  return errs;
}

var FIELDS = ['name', 'phone', 'org', 'email', 'attend', 'consent'];
var FOCUS = { name: 'f-name', phone: 'f-phone', org: 'f-org', email: 'f-email', attend: 'f-offline', consent: 'f-consent' };

function focusField(f) {
  var el = $(FOCUS[f]);
  if (f === 'attend' && el.disabled) el = $('f-online');
  el.focus();
}

form.addEventListener('input', function (e) {
  var box = e.target.closest('[data-f]');
  if (box && box.classList.contains('bad')) setErr(box.getAttribute('data-f'), '');
  $('form-err').textContent = '';
});
form.addEventListener('change', function (e) {
  var box = e.target.closest('[data-f]');
  if (box && box.classList.contains('bad')) setErr(box.getAttribute('data-f'), '');
});

function showDone(d, id, mailed) {
  $('r-id').textContent = id;
  $('r-name').textContent = d.name;
  $('r-attend').textContent = LABEL[d.attend];
  $('r-place').textContent = PLACE[d.attend];
  $('done-msg').textContent = DEMO
    ? '미리보기 화면이라 실제로 저장되지는 않았습니다.'
    : (mailed ? '입력하신 이메일로 접수 확인 메일을 보내드렸습니다.' : '접수번호를 확인해 주세요. 당일에 뵙겠습니다.');
  form.hidden = true;
  $('notice').hidden = true;
  $('demo').hidden = true;
  var done = $('done');
  done.hidden = false;
  done.focus();
  done.scrollIntoView({ block: 'center' });
}

form.addEventListener('submit', function (e) {
  e.preventDefault();
  var d = collect();
  var errs = validate(d);
  var first = null;
  FIELDS.forEach(function (f) {
    setErr(f, errs[f]);
    if (errs[f] && !first) first = f;
  });
  if (first) { focusField(first); return; }

  var btn = $('submit');
  btn.disabled = true;
  btn.textContent = '제출하는 중…';
  $('form-err').textContent = '';

  var restore = function () { btn.disabled = false; btn.textContent = '신청서 제출'; };

  if (DEMO) {
    setTimeout(function () { restore(); showDone(d, 'B27-0001'); }, 500);
    return;
  }

  fetch(CONFIG.GAS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // 사전 요청(preflight) 없이 전송
    body: JSON.stringify(d)
  })
    .then(function (r) { return r.json(); })
    .then(function (res) {
      restore();
      if (res.ok) { showDone(d, res.id, res.mailed); return; }
      if (res.state) applyState(res.state, res.offline);
      if (res.field && FOCUS[res.field]) {
        setErr(res.field, res.message);
        focusField(res.field);
      } else {
        $('form-err').textContent = res.message || '신청을 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.';
      }
    })
    .catch(function () {
      restore();
      $('form-err').textContent = '연결이 원활하지 않아 접수하지 못했습니다. 잠시 후 다시 제출해 주세요.';
    });
});
