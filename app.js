/* =========================================================
   집점검 — 부동산·자취 계약 1분 점검 계산기
   100% 클라이언트 사이드. 입력값은 어디에도 전송·저장되지 않습니다.
   ========================================================= */
(function () {
  'use strict';

  /* ---------- 2026-12-16 기준 법정·공시 수치 ---------- */
  // 한국은행 기준금리: 2026.11.26 금융통화위원회에서 연 3.25%로 인상
  var BOK_BASE_RATE = 3.25;
  // 주택임대차보호법 시행령 제9조: 제1호 연 10%, 제2호 가산 이율 연 2%p
  var STATUTORY_ADD = 2.0;
  var STATUTORY_CAP = Math.min(10, BOK_BASE_RATE + STATUTORY_ADD); // 5.25(%)

  // 공인중개사법 시행규칙 별표 1 — 주택 임대차(전세·월세) 상한요율
  // 한쪽 당사자로부터 받을 수 있는 상한. 한도액은 없으면 null.
  var FEE_BRACKETS = [
    { min: 0,           max: 50000000,    rate: 0.5, cap: 200000, label: '5천만원 미만' },
    { min: 50000000,    max: 100000000,   rate: 0.4, cap: 300000, label: '5천만원 이상 1억원 미만' },
    { min: 100000000,   max: 600000000,   rate: 0.3, cap: null,   label: '1억원 이상 6억원 미만' },
    { min: 600000000,   max: 1200000000,  rate: 0.4, cap: null,   label: '6억원 이상 12억원 미만' },
    { min: 1200000000,  max: 1500000000,  rate: 0.5, cap: null,   label: '12억원 이상 15억원 미만' },
    { min: 1500000000,  max: Infinity,    rate: 0.6, cap: null,   label: '15억원 이상' }
  ];

  var MAN = 10000;

  /* ---------- 유틸 ---------- */
  function el(id) { return document.getElementById(id); }

  function toNum(v) {
    if (v === null || v === undefined) { return NaN; }
    var s = String(v).trim().replace(/,/g, '');
    if (s === '') { return NaN; }
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function manToWon(m) { return Math.round(m * MAN); }

  function fmtWon(w) {
    var n = Math.round(w);
    return n.toLocaleString('ko-KR') + '원';
  }

  function fmtMan(w) {
    var m = w / MAN;
    return m.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '만원';
  }

  function fmtNum(n) { return Math.round(n).toLocaleString('ko-KR'); }

  function errorBox(msg) {
    return '<div class="error-box" role="alert">' + msg + '</div>';
  }

  /* =========================================================
     1. 전월세 전환율 & 적정 월세 계산기
     ========================================================= */
  function renderConversion() {
    var out = el('conv-result');
    if (!out) { return; }

    var beforeM = toNum(el('conv-before').value);
    var afterM = toNum(el('conv-after').value);
    var rentM = toNum(el('conv-rent').value);

    if (isNaN(afterM)) { afterM = 0; }
    if (isNaN(rentM)) { rentM = 0; }

    if (isNaN(beforeM) || beforeM <= 0) {
      out.innerHTML = errorBox('기존 보증금(전세금)을 0보다 큰 금액으로 입력해 주세요.');
      return;
    }
    if (afterM < 0 || rentM < 0) {
      out.innerHTML = errorBox('금액은 0 이상으로 입력해 주세요.');
      return;
    }
    if (afterM >= beforeM) {
      out.innerHTML = errorBox('월세 전환 후 보증금은 기존 보증금보다 작아야 합니다. (월세로 전환되는 보증금 = 기존 보증금 − 전환 후 보증금)');
      return;
    }

    var transferWon = manToWon(beforeM - afterM);
    var rentWon = manToWon(rentM);
    var rate = (rentWon * 12 / transferWon) * 100;
    var capMonthlyWon = transferWon * (STATUTORY_CAP / 100) / 12;
    var over = rate > STATUTORY_CAP + 1e-7;
    var excessWon = rentWon - capMonthlyWon;
    var roomWon = capMonthlyWon - rentWon;

    var badge = over
      ? '<span class="badge badge-bad">법정 상한 초과</span>'
      : '<span class="badge badge-ok">법정 상한 이내</span>';

    var verdict;
    if (over) {
      verdict = '<div class="verdict verdict-bad">제안받은 월세가 법정 상한보다 <strong>월 ' + fmtWon(excessWon) + '</strong> 많습니다. ' +
        '전환율이 법정 상한(연 ' + STATUTORY_CAP.toFixed(2) + '%)보다 ' + (rate - STATUTORY_CAP).toFixed(2) + '%p 높습니다. ' +
        '월세를 ' + fmtWon(capMonthlyWon) + ' 이하로 낮추거나 보증금을 조정해 협의해 보세요.</div>';
    } else if (rentWon === 0) {
      verdict = '<div class="verdict verdict-ok">제안받은 월세가 0원이면 전환율은 0%로 법정 상한 이내입니다. ' +
        '이 조건에서 법정 상한까지 받을 수 있는 월세는 <strong>' + fmtWon(capMonthlyWon) + '</strong>입니다.</div>';
    } else {
      verdict = '<div class="verdict verdict-ok">법정 상한 이내입니다. 법정 상한(연 ' + STATUTORY_CAP.toFixed(2) + '%)보다 ' +
        (STATUTORY_CAP - rate).toFixed(2) + '%p 낮고, 법정 상한 월세 ' + fmtWon(capMonthlyWon) + '보다 <strong>월 ' +
        fmtWon(roomWon) + '</strong> 여유가 있습니다.</div>';
    }

    var rows = '';
    rows += '<div><dt>월세로 전환되는 보증금</dt><dd>' + fmtWon(transferWon) + '<span class="sub">' + fmtMan(transferWon) + '</span></dd></div>';
    rows += '<div><dt>계산된 전환율</dt><dd>연 ' + rate.toFixed(2) + '%</dd></div>';
    rows += '<div><dt>법정 상한 전환율</dt><dd>연 ' + STATUTORY_CAP.toFixed(2) + '%<span class="sub">기준금리 ' +
      BOK_BASE_RATE.toFixed(2) + '% + ' + STATUTORY_ADD.toFixed(0) + '%p (2026.11.26~)</span></dd></div>';
    rows += '<div><dt>법정 상한 월세</dt><dd>' + fmtWon(capMonthlyWon) + '<span class="sub">전환 대상 보증금 × ' +
      STATUTORY_CAP.toFixed(2) + '% ÷ 12</span></dd></div>';
    if (over) {
      rows += '<div><dt>상한 초과 월세</dt><dd class="neg">' + fmtWon(excessWon) + ' / 월<span class="sub">연 ' +
        fmtWon(excessWon * 12) + '</span></dd></div>';
    } else {
      rows += '<div><dt>상한 대비 여유</dt><dd class="pos">' + fmtWon(roomWon) + ' / 월<span class="sub">연 ' +
        fmtWon(roomWon * 12) + '</span></dd></div>';
    }

    out.innerHTML =
      '<div class="result-head"><span class="result-label">계산된 전월세 전환율</span>' + badge + '</div>' +
      '<p class="result-hero ' + (over ? 'is-bad' : 'is-ok') + '">' + rate.toFixed(2) + '<small>%</small></p>' +
      '<p class="result-sub">전세 ' + fmtMan(manToWon(beforeM)) + ' → 보증금 ' + fmtMan(manToWon(afterM)) + ' · 월세 ' +
        fmtMan(rentWon) + '</p>' +
      verdict +
      '<dl class="result-list">' + rows + '</dl>' +
      '<p class="hint">공식: 전환율(%) = 월세 × 12 ÷ (기존 보증금 − 전환 후 보증금) × 100</p>';
  }

  /* =========================================================
     2. 임대차 중개보수(복비) 상한 계산기
     ========================================================= */
  function findBracket(amountWon) {
    for (var i = 0; i < FEE_BRACKETS.length; i++) {
      var b = FEE_BRACKETS[i];
      if (amountWon >= b.min && amountWon < b.max) { return b; }
    }
    return FEE_BRACKETS[FEE_BRACKETS.length - 1];
  }

  function renderFee() {
    var out = el('fee-result');
    if (!out) { return; }

    var typeEl = document.querySelector('input[name="fee-type"]:checked');
    var type = typeEl ? typeEl.value : 'jeonse';
    var depM = toNum(el('fee-deposit').value);
    var rentM = toNum(el('fee-rent').value);
    if (isNaN(rentM)) { rentM = 0; }

    if (isNaN(depM) || depM < 0) {
      out.innerHTML = errorBox('보증금을 0 이상의 금액으로 입력해 주세요.');
      return;
    }
    if (rentM < 0) {
      out.innerHTML = errorBox('월세는 0 이상으로 입력해 주세요.');
      return;
    }
    if (type === 'jeonse' && depM <= 0) {
      out.innerHTML = errorBox('전세금(보증금)을 0보다 큰 금액으로 입력해 주세요.');
      return;
    }
    if (type === 'wolse' && depM === 0 && rentM === 0) {
      out.innerHTML = errorBox('보증금과 월세 중 하나 이상을 입력해 주세요.');
      return;
    }

    var depWon = manToWon(depM);
    var rentWon = manToWon(rentM);
    var amountWon;
    var conversionNote;

    if (type === 'jeonse') {
      amountWon = depWon;
      conversionNote = '전세: 거래금액 = 전세금(' + fmtWon(depWon) + ')';
    } else {
      var first = depWon + rentWon * 100;
      if (first < 50000000) {
        amountWon = depWon + rentWon * 70;
        conversionNote = '보증금 + 월세×100 = ' + fmtWon(first) + ' → 5천만원 미만이므로 보증금 + 월세×70 = ' + fmtWon(amountWon) + '로 재계산';
      } else {
        amountWon = first;
        conversionNote = '보증금 + 월세×100 = ' + fmtWon(depWon) + ' + ' + fmtWon(rentWon) + '×100 = ' + fmtWon(amountWon);
      }
    }

    if (amountWon <= 0) {
      out.innerHTML = errorBox('환산 거래금액이 0원입니다. 금액을 다시 확인해 주세요.');
      return;
    }

    var br = findBracket(amountWon);
    var rateFee = amountWon * br.rate / 100;
    var capped = br.cap !== null && rateFee > br.cap;
    var maxFee = br.cap !== null ? Math.min(rateFee, br.cap) : rateFee;
    maxFee = Math.round(maxFee);
    var vat = Math.round(maxFee * 0.1);
    var total = maxFee + vat;

    // 협의 요율(선택)
    var neg = toNum(el('fee-negotiated').value);
    var hasNeg = !isNaN(neg) && neg > 0;
    var negHtml = '';
    if (hasNeg) {
      if (neg > br.rate + 1e-9) {
        negHtml = '<div class="verdict verdict-warn">입력한 협의 요율 ' + neg + '%는 이 구간의 상한요율 ' + br.rate.toFixed(1) +
          '%를 넘습니다. 상한을 넘는 요율은 효력이 없으므로, 상한 이내(최대 ' + fmtWon(maxFee) + ')에서 다시 협의하세요.</div>';
      } else {
        var negFee = Math.min(Math.round(amountWon * neg / 100), maxFee);
        var negVat = Math.round(negFee * 0.1);
        negHtml = '<div class="result-section-title">협의 요율 ' + neg + '% 적용 시</div>' +
          '<dl class="result-list">' +
          '<div><dt>협의 보수 (공급가액)</dt><dd>' + fmtWon(negFee) + '</dd></div>' +
          '<div><dt>부가세 10% 포함</dt><dd>' + fmtWon(negFee + negVat) + '</dd></div>' +
          '</dl>' +
          '<p class="hint">법정 상한(' + fmtWon(maxFee) + ')보다 ' + fmtWon(Math.max(0, maxFee - negFee)) +
          ' 낮게 협의한 금액입니다.</p>';
      }
    }

    var badgeText = br.rate.toFixed(1) + '% · ' + (capped ? '한도액 적용' : '상한요율');
    var badgeClass = capped ? 'badge badge-warn' : 'badge badge-neutral';

    var verdict = '<div class="verdict verdict-ok">임대인·임차인 각각 이 금액까지 중개사에게 지급할 수 있습니다. ' +
      '실제 보수는 이 상한 이내에서 중개사와 협의해 정하세요.' +
      (capped ? ' 요율로 계산한 금액(' + fmtWon(rateFee) + ')이 한도액(' + fmtWon(br.cap) + ')을 넘어 한도액을 적용했습니다.' : '') +
      '</div>';

    var rows = '';
    rows += '<div><dt>거래 유형</dt><dd>' + (type === 'jeonse' ? '전세' : '월세') + '</dd></div>';
    rows += '<div><dt>환산 거래금액</dt><dd>' + fmtWon(amountWon) + '<span class="sub">' + fmtMan(amountWon) + '</span></dd></div>';
    rows += '<div><dt>적용 구간</dt><dd>' + br.label + '</dd></div>';
    rows += '<div><dt>상한요율</dt><dd>' + br.rate.toFixed(1) + '%</dd></div>';
    rows += '<div><dt>요율 계산액</dt><dd>' + fmtWon(rateFee) + '</dd></div>';
    rows += '<div><dt>한도액</dt><dd>' + (br.cap !== null ? fmtWon(br.cap) : '없음') + '</dd></div>';
    rows += '<div><dt>최대 중개보수 (공급가액)</dt><dd>' + fmtWon(maxFee) + '</dd></div>';
    rows += '<div><dt>부가가치세 (10%, 별도)</dt><dd>' + fmtWon(vat) + '</dd></div>';
    rows += '<div><dt>부가세 포함 총액</dt><dd>' + fmtWon(total) + '</dd></div>';

    out.innerHTML =
      '<div class="result-head"><span class="result-label">최대 중개보수 (한쪽 당사자 기준)</span><span class="' + badgeClass + '">' + badgeText + '</span></div>' +
      '<p class="result-hero is-ok">' + fmtNum(maxFee) + '<small>원</small></p>' +
      '<p class="result-sub">부가세 10% 별도 · 부가세 포함 시 ' + fmtWon(total) + '</p>' +
      verdict +
      '<dl class="result-list">' + rows + '</dl>' +
      '<p class="hint">' + conversionNote + '</p>' +
      '<p class="hint">최대 중개보수 = min(거래금액 × 상한요율, 한도액) · 공인중개사법 시행규칙 별표 1(주택 임대차)</p>' +
      negHtml;
  }

  /* =========================================================
     3. 전세대출 이자 vs 월세 비교기
     ========================================================= */
  function renderCompare() {
    var out = el('cmp-result');
    if (!out) { return; }

    var jeonseM = toNum(el('cmp-jeonse').value);
    var ratio = toNum(el('cmp-ratio').value);
    var loanRate = toNum(el('cmp-loanrate').value);
    var wDepM = toNum(el('cmp-wolse-deposit').value);
    var wRentM = toNum(el('cmp-wolse-rent').value);

    if (isNaN(wDepM)) { wDepM = 0; }
    if (isNaN(wRentM)) { wRentM = 0; }

    if (isNaN(jeonseM) || jeonseM <= 0) {
      out.innerHTML = errorBox('전세보증금을 0보다 큰 금액으로 입력해 주세요.');
      return;
    }
    if (isNaN(ratio) || ratio < 0 || ratio > 100) {
      out.innerHTML = errorBox('대출 비율은 0~100% 사이로 입력해 주세요.');
      return;
    }
    if (isNaN(loanRate) || loanRate < 0) {
      out.innerHTML = errorBox('대출금리는 0 이상으로 입력해 주세요.');
      return;
    }
    if (wDepM < 0 || wRentM < 0) {
      out.innerHTML = errorBox('월세 보증금과 월세는 0 이상으로 입력해 주세요.');
      return;
    }

    var jeonseW = manToWon(jeonseM);
    var loanW = Math.round(jeonseW * ratio / 100);
    var ownW = jeonseW - loanW;
    var interestW = loanW * (loanRate / 100) / 12;
    var wDepW = manToWon(wDepM);
    var wRentW = manToWon(wRentM);
    var diff = wRentW - interestW; // > 0: 전세가 저렴(월세가 비쌈), < 0: 월세가 저렴
    var absDiff = Math.abs(diff);
    var jeonseCheaper = diff > 0;
    var nearlyEqual = absDiff < 1;

    var verdictClass = nearlyEqual ? 'verdict-neutral' : (jeonseCheaper ? 'verdict-ok' : 'verdict-neutral');
    var verdictText;
    if (nearlyEqual) {
      verdictText = '월 주거비가 사실상 같습니다. 보증금 묶임·반환 위험·관리비까지 함께 비교해 보세요.';
    } else if (jeonseCheaper) {
      verdictText = '월 주거비만 보면 <strong>전세가 월 ' + fmtWon(absDiff) + '(연 ' + fmtWon(absDiff * 12) + ') 저렴</strong>합니다. ' +
        '다만 전세는 자기자금이 더 묶이고 보증금 반환 위험이 있습니다.';
    } else {
      verdictText = '월 주거비만 보면 <strong>월세가 월 ' + fmtWon(absDiff) + '(연 ' + fmtWon(absDiff * 12) + ') 저렴</strong>합니다. ' +
        '보증금 반환·대출 만기 부담도 함께 줄어드는 선택입니다.';
    }

    var extraCash = ownW - wDepW; // 전세에 추가로 묶이는 자기자금
    var beYield = null;
    if (extraCash > 0) {
      beYield = (wRentW - interestW) * 12 / extraCash * 100;
    }
    var breakEvenJeonseW = null;
    if (ratio > 0 && loanRate > 0) {
      breakEvenJeonseW = wRentW * 12 / ((ratio / 100) * (loanRate / 100));
    }

    var cashValue;
    if (extraCash > 0) {
      cashValue = fmtWon(extraCash);
    } else if (extraCash === 0) {
      cashValue = '없음 (동일)';
    } else {
      cashValue = '없음 (월세 보증금이 ' + fmtWon(-extraCash) + ' 더 큼)';
    }

    /* ---- 손익분기 ---- */
    var beRows = '';
    beRows += '<div><dt>손익분기 월세</dt><dd>월 ' + fmtWon(interestW) +
      '<span class="sub">이보다 월세가 비싸면 전세대출 이자가 더 낮습니다</span></dd></div>';

    if (breakEvenJeonseW !== null) {
      beRows += '<div><dt>손익분기 전세보증금</dt><dd>' + fmtWon(breakEvenJeonseW) +
        '<span class="sub">대출비율 ' + ratio + '%, 금리 ' + loanRate + '%가 같을 때, 전세보증금이 이 금액 이하이면 전세 이자가 현재 월세(월 ' +
        fmtWon(wRentW) + ') 이하입니다</span></dd></div>';
    } else {
      beRows += '<div><dt>손익분기 전세보증금</dt><dd>계산 불가' +
        '<span class="sub">대출 비율 또는 대출금리가 0이면 전세대출 이자가 0원입니다</span></dd></div>';
    }

    if (extraCash > 0) {
      if (beYield !== null && beYield > 0) {
        beRows += '<div><dt>추가 자금 손익분기 수익률</dt><dd>연 ' + beYield.toFixed(2) + '%' +
          '<span class="sub">전세로 추가로 묶이는 ' + fmtWon(extraCash) + '이(가) 연 ' + beYield.toFixed(2) +
          '% 이상의 수익을 낼 수 있다면 월세가 유리하고, 그보다 낮으면 전세가 유리합니다</span></dd></div>';
      } else {
        beRows += '<div><dt>추가 자금 손익분기 수익률</dt><dd class="pos">이미 월세가 유리' +
          '<span class="sub">월세가 월 주거비에서 이미 저렴하므로, 추가로 묶이는 ' + fmtWon(extraCash) +
          '의 수익률을 0%로 두어도 월세가 유리합니다</span></dd></div>';
      }
    } else if (extraCash === 0) {
      beRows += '<div><dt>추가 자금 손익분기 수익률</dt><dd>해당 없음' +
        '<span class="sub">전세와 월세의 자기자금 부담이 같아 월 주거비가 낮은 쪽이 유리합니다</span></dd></div>';
    } else {
      beRows += '<div><dt>추가 자금 손익분기 수익률</dt><dd class="pos">해당 없음' +
        '<span class="sub">전세 자기자금이 월세 보증금보다 ' + fmtWon(-extraCash) + ' 적어 현금 묶임에서도 불리하지 않습니다</span></dd></div>';
    }

    var jeonseCardClass = 'mini-card' + (jeonseCheaper && !nearlyEqual ? ' is-highlight' : '');
    var wolseCardClass = 'mini-card' + (!jeonseCheaper && !nearlyEqual ? ' is-highlight' : '');

    var rows = '';
    rows += '<div><dt>전세대출 금액</dt><dd>' + fmtWon(loanW) + '<span class="sub">전세보증금의 ' + ratio + '%</span></dd></div>';
    rows += '<div><dt>전세 자기자금 (보증금 − 대출)</dt><dd>' + fmtWon(ownW) + '</dd></div>';
    rows += '<div><dt>전세대출 월 이자</dt><dd>' + fmtWon(interestW) + '<span class="sub">연 ' + loanRate + '% · 만기 일시상환 가정</span></dd></div>';
    rows += '<div><dt>월세</dt><dd>' + fmtWon(wRentW) + ' / 월</dd></div>';
    rows += '<div><dt>월 주거비 차이</dt><dd class="' + (jeonseCheaper ? 'pos' : '') + '">' + (nearlyEqual ? '0원' : fmtWon(absDiff)) +
      '<span class="sub">' + (nearlyEqual ? '사실상 동일' : (jeonseCheaper ? '전세가 저렴' : '월세가 저렴')) + '</span></dd></div>';
    rows += '<div><dt>2년(24개월) 단순 합계</dt><dd>차이 ' + fmtWon(absDiff * 24) +
      '<span class="sub">전세 이자 ' + fmtWon(interestW * 24) + ' vs 월세 ' + fmtWon(wRentW * 24) + '</span></dd></div>';
    rows += '<div><dt>전세에 추가로 묶이는 현금</dt><dd>' + cashValue +
      '<span class="sub">전세 자기자금 ' + fmtWon(ownW) + ' vs 월세 보증금 ' + fmtWon(wDepW) + '</span></dd></div>';

    out.innerHTML =
      '<div class="result-head"><span class="result-label">월 주거비 비교</span><span class="badge badge-neutral">만기 일시상환 기준</span></div>' +
      '<div class="mini-grid">' +
        '<div class="' + jeonseCardClass + '"><p class="mini-label">전세 (대출 이자)</p><p class="mini-value">' +
          fmtWon(interestW) + '<small> /월</small></p><p class="mini-sub">대출 ' +
          fmtMan(loanW) + ' · 자기자금 ' + fmtMan(ownW) + '</p></div>' +
        '<div class="' + wolseCardClass + '"><p class="mini-label">월세</p><p class="mini-value">' +
          fmtWon(wRentW) + '<small> /월</small></p><p class="mini-sub">보증금 ' +
          fmtMan(wDepW) + '</p></div>' +
      '</div>' +
      '<div class="verdict ' + verdictClass + '">' + verdictText + '</div>' +
      '<dl class="result-list">' + rows + '</dl>' +
      '<div class="result-section-title">손익분기 안내</div>' +
      '<dl class="result-list">' + beRows + '</dl>' +
      '<ul class="note-list">' +
        '<li>보증금 반환 위험(전세보증보험 가입 여부), 대출 만기·금리 변동은 계산에 포함되지 않습니다.</li>' +
        '<li>전세대출 보증료(연 0.05~0.3% 수준), 관리비, 세제 혜택(월세세액공제·전세대출 이자 소득공제 등)은 별도로 확인하세요.</li>' +
        '<li>실제 전세대출 금리는 은행·보증기관·신용도·우대 조건에 따라 달라집니다(2026년 12월 은행권 평균 연 4%대).</li>' +
      '</ul>' +
      '<p class="hint">공식: 전세대출 월 이자 = 전세보증금 × 대출비율 × 대출금리 ÷ 12</p>';
  }

  /* =========================================================
     탭 전환
     ========================================================= */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('[role="tabpanel"]'));

  function activateTab(name, shouldFocus) {
    var exists = tabs.some(function (t) { return t.getAttribute('data-tab') === name; });
    if (!exists) { return; }
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (on && shouldFocus) { t.focus(); }
    });
    panels.forEach(function (p) {
      if (p.id === 'panel-' + name) { p.removeAttribute('hidden'); }
      else { p.setAttribute('hidden', ''); }
    });
  }

  tabs.forEach(function (t, idx) {
    t.addEventListener('click', function () {
      activateTab(t.getAttribute('data-tab'), false);
    });
    t.addEventListener('keydown', function (e) {
      var key = e.key;
      var next = null;
      if (key === 'ArrowRight') { next = tabs[(idx + 1) % tabs.length]; }
      else if (key === 'ArrowLeft') { next = tabs[(idx - 1 + tabs.length) % tabs.length]; }
      else if (key === 'Home') { next = tabs[0]; }
      else if (key === 'End') { next = tabs[tabs.length - 1]; }
      if (next) {
        e.preventDefault();
        activateTab(next.getAttribute('data-tab'), true);
      }
    });
  });

  Array.prototype.slice.call(document.querySelectorAll('[data-goto-tab]')).forEach(function (link) {
    link.addEventListener('click', function (e) {
      var name = link.getAttribute('data-goto-tab');
      activateTab(name, false);
      var calc = el('calc');
      if (calc) {
        e.preventDefault();
        calc.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  /* =========================================================
     입력 이벤트 연결
     ========================================================= */
  function onInput(idList, handler) {
    idList.forEach(function (id) {
      var node = el(id);
      if (!node) { return; }
      node.addEventListener('input', handler);
      node.addEventListener('change', handler);
    });
  }

  onInput(['conv-before', 'conv-after', 'conv-rent'], renderConversion);

  function syncFeeType() {
    var typeEl = document.querySelector('input[name="fee-type"]:checked');
    var type = typeEl ? typeEl.value : 'jeonse';
    var rentField = el('fee-rent-field');
    var depLabel = el('fee-deposit-label');
    if (rentField) { rentField.hidden = (type !== 'wolse'); }
    if (depLabel) { depLabel.textContent = (type === 'wolse') ? '보증금' : '전세금 (보증금)'; }
    renderFee();
  }
  Array.prototype.slice.call(document.querySelectorAll('input[name="fee-type"]')).forEach(function (r) {
    r.addEventListener('change', syncFeeType);
  });
  onInput(['fee-deposit', 'fee-rent', 'fee-negotiated'], renderFee);

  onInput(['cmp-jeonse', 'cmp-ratio', 'cmp-loanrate', 'cmp-wolse-deposit', 'cmp-wolse-rent'], renderCompare);

  // 폼 제출로 페이지가 새로고침되지 않도록
  ['conv-form', 'fee-form', 'cmp-form'].forEach(function (id) {
    var f = el(id);
    if (f) {
      f.addEventListener('submit', function (e) { e.preventDefault(); });
    }
  });

  /* ---------- 초기 렌더 ---------- */
  syncFeeType();
  renderConversion();
  renderCompare();
})();
