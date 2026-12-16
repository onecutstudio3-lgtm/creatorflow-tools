/* CreatorFlow Tools — Affiliate Commission & Break-Even ROAS Calculator
   Two sides of the same deal, all client-side arithmetic:
   - Affiliate side: commission per sale, earnings per click, break-even CPC and ROAS.
   - Seller side: profit before ads, break-even ROAS, max CPA and target ROAS. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- helpers ---------- */

  // Accepts 97, 1,800, $0.45, 2.9%, 1.5k
  function num(v) {
    if (v === null || v === undefined) return NaN;
    var s = String(v).replace(/[,\s\u00a0$]/g, '').replace(/%$/, '');
    if (!s) return NaN;
    var m = s.match(/^(-?\d*\.?\d+)([kKmM])?$/);
    if (!m) return NaN;
    var n = parseFloat(m[1]);
    if (m[2]) n *= (m[2].toLowerCase() === 'k' ? 1e3 : 1e6);
    return n;
  }

  function group(n, digits) {
    if (!isFinite(n)) return '—';
    var d = typeof digits === 'number' ? digits : 0;
    return Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function money(n) {
    if (!isFinite(n)) return '—';
    var neg = n < -0.0000001;
    var r = Math.round(Math.abs(n) * 100) / 100;
    var s = '$' + group(r, Math.abs(r - Math.round(r)) < 0.005 ? 0 : 2);
    return (neg ? '−' : '') + s;
  }

  // Small dollar values need a third decimal to be useful ($0.524 a click).
  function moneySmall(n) {
    if (!isFinite(n)) return '—';
    if (Math.abs(n) > 0 && Math.abs(n) < 1) {
      var neg = n < 0;
      return (neg ? '−' : '') + '$' + group(Math.round(Math.abs(n) * 1000) / 1000, 3);
    }
    return money(n);
  }

  function times(n) {
    if (!isFinite(n)) return '—';
    return group(n, 2) + '×';
  }

  function pct(n) {
    if (!isFinite(n)) return '—';
    return group(n, Math.abs(n) < 1 ? 2 : 1).replace('-', '−') + '%';
  }

  function int(n) {
    if (!isFinite(n)) return '—';
    return group(Math.round(n), 0);
  }

  function readNum(id, label, errors) {
    var raw = $(id).value.trim();
    if (raw === '') return NaN;
    var n = num(raw);
    if (!isFinite(n)) { errors.push(label + ' is not a number.'); return NaN; }
    return n;
  }

  /* ---------- state ---------- */

  var mode = 'affiliate';
  var commType = 'pct';
  var lastSummary = '';

  var MODE_HINTS = {
    affiliate: 'You promote someone else’s product and earn a commission on each approved sale. Everything stays in your browser.',
    merchant: 'You sell your own product and pay for ads. Costs are taken per order, before ad spend, so the ROAS you get is the ROAS you need.'
  };

  /* ---------- affiliate side ---------- */

  function renderAffiliate() {
    var errors = [];

    var price = readNum('af-price', 'Sale price', errors);
    var approvalRaw = $('af-approval').value.trim();
    var approval = approvalRaw === '' ? 100 : readNum('af-approval', 'Approval rate', errors);
    var cr = readNum('af-cr', 'Conversion rate', errors);
    var cpc = readNum('af-cpc', 'Cost per click', errors);
    var clicks = readNum('af-clicks', 'Clicks per month', errors);
    var goal = readNum('af-goal', 'Income goal', errors);

    if (isFinite(price) && price <= 0) errors.push('Sale price must be greater than 0.');
    if (isFinite(approval) && (approval < 0 || approval > 100)) errors.push('Approval rate must be between 0 and 100%.');
    if (isFinite(cr) && (cr < 0 || cr > 100)) errors.push('Conversion rate must be between 0 and 100%.');
    if (isFinite(cpc) && cpc < 0) errors.push('Cost per click cannot be negative.');
    if (isFinite(clicks) && clicks < 0) errors.push('Clicks cannot be negative.');
    if (isFinite(goal) && goal < 0) errors.push('Income goal cannot be negative.');

    var gross = NaN;
    var commDesc = '';
    if (commType === 'pct') {
      var rate = readNum('af-rate', 'Commission rate', errors);
      if (isFinite(rate) && (rate < 0 || rate > 100)) errors.push('Commission rate must be between 0 and 100%.');
      if (isFinite(price) && price > 0 && isFinite(rate) && rate >= 0 && rate <= 100) {
        gross = price * rate / 100;
        commDesc = group(rate, Math.abs(rate - Math.round(rate)) < 0.005 ? 0 : 1) + '% of ' + money(price);
      }
    } else {
      var flat = readNum('af-flat', 'Flat commission', errors);
      if (isFinite(flat) && flat < 0) errors.push('Flat commission cannot be negative.');
      if (isFinite(flat) && flat >= 0) {
        gross = flat;
        commDesc = 'flat ' + money(flat) + ' commission';
      }
    }

    // Out-of-range entries stay flagged in the notice; blank the results
    // rather than showing a number built on an impossible rate.
    if (errors.length) { price = NaN; gross = NaN; approval = NaN; cr = NaN; cpc = NaN; clicks = NaN; goal = NaN; }

    var exp = (isFinite(gross) && isFinite(approval)) ? gross * approval / 100 : NaN;
    var epc = (isFinite(exp) && isFinite(cr)) ? exp * cr / 100 : NaN; // = break-even CPC
    var beRoas = (isFinite(exp) && exp > 0 && isFinite(price) && price > 0) ? price / exp : NaN;
    var beCr = (isFinite(exp) && exp > 0 && isFinite(cpc)) ? cpc / exp * 100 : NaN;
    var costPerSale = (isFinite(cpc) && isFinite(cr) && cr > 0) ? cpc / (cr / 100) : NaN;
    var profitPerSale = (isFinite(costPerSale) && isFinite(exp)) ? exp - costPerSale : NaN;
    var salesGoal = (isFinite(exp) && exp > 0 && isFinite(goal)) ? Math.ceil(goal / exp) : NaN;
    var clicksGoal = (isFinite(epc) && epc > 0 && isFinite(goal)) ? Math.ceil(goal / epc) : NaN;

    /* hero */
    $('roas-hero-k').textContent = 'Commission per sale';
    if (isFinite(exp)) {
      $('roas-hero-v').textContent = money(exp);
      $('roas-hero-badge').hidden = false;
      $('roas-hero-badge').textContent = approval < 100 ? group(approval, approval % 1 ? 1 : 0) + '% approval' : 'per approved sale';
      var sub = commType === 'pct' ? (commDesc + ' = ' + money(gross)) : (commDesc + ' per sale');
      if (approval < 100) sub += ' · after ' + group(approval, approval % 1 ? 1 : 0) + '% approval = ' + money(exp);
      if (isFinite(epc)) sub += ' · at ' + pct(cr) + ' conversion that is ' + moneySmall(epc) + ' per click';
      $('roas-hero-sub').textContent = sub + '.';
    } else {
      $('roas-hero-v').textContent = '—';
      $('roas-hero-badge').hidden = true;
      $('roas-hero-sub').textContent = 'Enter a sale price and a commission rate (or a flat fee per sale) to see what one sale pays.';
    }

    /* stats */
    $('roas-st1-k').textContent = 'Earnings per click';
    $('roas-st1-v').textContent = moneySmall(epc);
    $('roas-st1-s').textContent = isFinite(epc)
      ? money(exp) + ' × ' + pct(cr) + ' — also your break-even CPC'
      : 'commission × conversion rate';

    $('roas-st2-k').textContent = 'Cost per sale';
    $('roas-st2-v').textContent = money(costPerSale);
    $('roas-st2-s').textContent = isFinite(profitPerSale)
      ? (profitPerSale >= 0
        ? money(profitPerSale) + ' left after the click'
        : money(Math.abs(profitPerSale)) + ' short of the commission')
      : 'cost per click ÷ conversion rate';

    $('roas-st3-k').textContent = 'Break-even ROAS';
    $('roas-st3-v').textContent = times(beRoas);
    $('roas-st3-s').textContent = isFinite(beRoas)
      ? 'on sale value — ads must stay under ' + pct(100 / beRoas) + ' of it'
      : 'order value ÷ commission';

    $('roas-st4-k').textContent = 'Sales for goal';
    $('roas-st4-v').textContent = isFinite(salesGoal) ? int(salesGoal) : '—';
    $('roas-st4-s').textContent = isFinite(salesGoal)
      ? money(goal) + ' goal · ' + (isFinite(clicksGoal) ? int(clicksGoal) : '—') + ' clicks at ' + pct(cr)
      : 'monthly income ÷ commission';

    /* paid traffic scenario */
    var hasScenario = isFinite(clicks) && isFinite(cpc) && isFinite(cr) && isFinite(exp);
    var sales = hasScenario ? clicks * cr / 100 : NaN;
    var commissionTotal = hasScenario ? sales * exp : NaN;
    var adSpend = hasScenario ? clicks * cpc : NaN;
    var netProfit = hasScenario ? commissionTotal - adSpend : NaN;
    var roi = (hasScenario && adSpend > 0) ? netProfit / adSpend * 100 : NaN;
    var roasComm = (hasScenario && adSpend > 0) ? commissionTotal / adSpend : NaN;
    var roasSale = (hasScenario && adSpend > 0 && isFinite(price)) ? sales * price / adSpend : NaN;
    var profitPerClick = hasScenario && clicks > 0 ? netProfit / clicks : NaN;

    $('roas-sec1-title').textContent = 'At your clicks and cost per click';
    $('roas-sec1-col').textContent = 'Per month';

    if (hasScenario) {
      var body = '';
      body += row('Clicks', int(clicks));
      body += row('Sales at ' + pct(cr), group(sales, sales < 100 ? 1 : 0));
      body += row('Commission', money(commissionTotal));
      body += row('Ad spend', money(adSpend));
      body += row('Net profit', '<span class="' + (netProfit >= 0 ? 'roas-pos' : 'roas-neg') + '">' + money(netProfit) + '</span>');
      body += row('Profit per click', moneySmall(profitPerClick));
      body += row('ROI on ad spend', pct(roi));
      body += row('ROAS — commission ÷ ad spend', times(roasComm));
      body += row('ROAS — sale value ÷ ad spend', times(roasSale));
      body += row('Break-even ROAS', times(beRoas));
      $('roas-sec1-body').innerHTML = body;
    } else {
      $('roas-sec1-body').innerHTML = '<tr><td>Enter clicks, conversion rate, commission and cost per click for the monthly picture.</td><td class="num">—</td></tr>';
    }

    /* verdict */
    var verdict = $('roas-verdict');
    if (hasScenario && adSpend > 0 && isFinite(beRoas)) {
      verdict.hidden = false;
      if (netProfit > 0.005) {
        verdict.className = 'notice ok mt-4';
        verdict.textContent = 'Profitable: ' + times(roasSale) + ' on sale value clears the ' + times(beRoas) +
          ' break-even. Net profit ' + money(netProfit) + ' a month on ' + int(clicks) + ' clicks — ' +
          moneySmall(profitPerClick) + ' per click.';
      } else if (netProfit < -0.005) {
        verdict.className = 'notice warn mt-4';
        verdict.textContent = 'Below break-even: ' + times(roasSale) + ' on sale value against a ' + times(beRoas) +
          ' break-even — losing ' + money(Math.abs(netProfit)) + ' a month (' +
          moneySmall(Math.abs(profitPerClick)) + ' per click).';
      } else {
        verdict.className = 'notice info mt-4';
        verdict.textContent = 'Right at break-even: ' + times(roasSale) + ' equals the ' + times(beRoas) + ' break-even ROAS.';
      }
    } else {
      verdict.hidden = true;
    }

    /* volumes */
    $('roas-sec2-title').textContent = 'Commission at different monthly sales';
    $('roas-sec2-head').innerHTML = '<th scope="col">Sales / mo</th><th scope="col">Commission</th><th scope="col">Clicks needed</th>';
    var volumes = [10, 50, 100, 250, 500, 1000];
    var vbody = '';
    volumes.forEach(function (v) {
      var comm = isFinite(exp) ? money(v * exp) : '—';
      var need = (isFinite(cr) && cr > 0) ? int(v / (cr / 100)) : '—';
      vbody += '<tr><td>' + int(v) + '</td><td class="num">' + comm + '</td><td class="num">' + need + '</td></tr>';
    });
    $('roas-sec2-body').innerHTML = vbody;

    /* summary */
    lastSummary = summaryAffiliate({
      price: price, gross: gross, commDesc: commDesc, commType: commType, approval: approval, exp: exp, epc: epc, cr: cr,
      beRoas: beRoas, beCr: beCr, salesGoal: salesGoal, clicksGoal: clicksGoal, goal: goal,
      hasScenario: hasScenario, clicks: clicks, cpc: cpc, sales: sales, commissionTotal: commissionTotal,
      adSpend: adSpend, netProfit: netProfit, roi: roi, roasSale: roasSale, roasComm: roasComm
    });

    showErrors(errors);
  }

  function row(label, valueHtml) {
    return '<tr><td>' + label + '</td><td class="num">' + valueHtml + '</td></tr>';
  }

  function summaryAffiliate(d) {
    var lines = ['Affiliate commission & break-even ROAS'];
    if (isFinite(d.exp)) {
      var l1 = 'Offer: ' + (isFinite(d.price) ? money(d.price) + ' sale' : '—') + ' · ' + d.commDesc + (d.commType === 'pct' ? ' = ' + money(d.gross) : '');
      if (isFinite(d.approval) && d.approval < 100) l1 += ' · ' + group(d.approval, d.approval % 1 ? 1 : 0) + '% approval = ' + money(d.exp);
      lines.push(l1 + ' per approved sale');
      lines.push('EPC / break-even CPC: ' + moneySmall(d.epc) + (isFinite(d.beCr) ? ' · break-even CR ' + pct(d.beCr) : ''));
      lines.push('Break-even ROAS on sale value: ' + times(d.beRoas));
    }
    if (d.hasScenario) {
      lines.push('At ' + int(d.clicks) + ' clicks and ' + money(d.cpc) + ' CPC: ' + group(d.sales, d.sales < 100 ? 1 : 0) +
        ' sales · commission ' + money(d.commissionTotal) + ' − ad spend ' + money(d.adSpend) + ' = ' + money(d.netProfit) +
        ' profit · ' + times(d.roasSale) + ' ROAS on sale value · ' + pct(d.roi) + ' ROI');
    }
    if (isFinite(d.salesGoal)) {
      lines.push('Goal: ' + money(d.goal) + '/mo → ' + int(d.salesGoal) + ' sales' +
        (isFinite(d.clicksGoal) ? ', ' + int(d.clicksGoal) + ' clicks at ' + pct(d.cr) : ''));
    }
    if (lines.length === 1) return 'Fill in the offer to get a report.';
    return lines.join('\n');
  }

  /* ---------- seller side ---------- */

  function renderMerchant() {
    var errors = [];

    var aov = readNum('mr-aov', 'Average order value', errors);
    var cogs = readNum('mr-cogs', 'Product cost', errors);
    var ship = readNum('mr-ship', 'Shipping & fulfillment', errors);
    var feePct = readNum('mr-fee-pct', 'Payment fee %', errors);
    var feeFixed = readNum('mr-fee-fixed', 'Fixed payment fee', errors);
    var comm = readNum('mr-comm', 'Partner commission', errors);
    var cr = readNum('mr-cr', 'Conversion rate', errors);
    var spend = readNum('mr-spend', 'Monthly ad spend', errors);
    var roas = readNum('mr-roas', 'ROAS', errors);
    var target = readNum('mr-target', 'Target margin', errors);

    if (isFinite(aov) && aov <= 0) errors.push('Average order value must be greater than 0.');
    [['Product cost', cogs], ['Shipping & fulfillment', ship], ['Payment fee %', feePct], ['Fixed payment fee', feeFixed],
      ['Partner commission', comm], ['Monthly ad spend', spend], ['ROAS', roas], ['Target margin', target]].forEach(function (p) {
      if (isFinite(p[1]) && p[1] < 0) errors.push(p[0] + ' cannot be negative.');
    });
    if (isFinite(cr) && (cr < 0 || cr > 100)) errors.push('Conversion rate must be between 0 and 100%.');
    if (isFinite(comm) && comm > 100) errors.push('Partner commission must be between 0 and 100%.');
    if (isFinite(feePct) && feePct > 100) errors.push('Payment fee % must be between 0 and 100%.');
    if (isFinite(target) && target > 100) errors.push('Target margin must be between 0 and 100%.');

    if (errors.length) { aov = NaN; }

    var cogsV = isFinite(cogs) ? cogs : 0;
    var shipV = isFinite(ship) ? ship : 0;
    var feePctV = isFinite(feePct) ? feePct : 0;
    var feeFixedV = isFinite(feeFixed) ? feeFixed : 0;
    var commV = isFinite(comm) ? comm : 0;

    var paymentFee = isFinite(aov) ? aov * feePctV / 100 + feeFixedV : NaN;
    var partnerFee = isFinite(aov) ? aov * commV / 100 : NaN;
    var profitBefore = isFinite(aov) ? aov - cogsV - shipV - paymentFee - partnerFee : NaN;
    var margin = (isFinite(profitBefore) && aov > 0) ? profitBefore / aov * 100 : NaN;
    var beRoas = (isFinite(profitBefore) && profitBefore > 0) ? aov / profitBefore : NaN;
    var beCpc = (isFinite(profitBefore) && profitBefore > 0 && isFinite(cr)) ? profitBefore * cr / 100 : NaN;
    var targetRoas = (isFinite(margin) && isFinite(target) && target > 0 && margin > target) ? 100 / (margin - target) : NaN;

    /* hero */
    $('roas-hero-k').textContent = 'Break-even ROAS';
    if (isFinite(beRoas)) {
      $('roas-hero-v').textContent = times(beRoas);
      $('roas-hero-badge').hidden = false;
      $('roas-hero-badge').textContent = pct(margin) + ' margin before ads';
      $('roas-hero-sub').textContent = money(aov) + ' order − ' + money(cogsV) + ' product − ' + money(shipV) +
        ' shipping − ' + money(paymentFee) + ' payment fees' +
        (commV > 0 ? ' − ' + money(partnerFee) + ' commission' : '') +
        ' = ' + money(profitBefore) + ' left before ads. Every $1 of ad spend needs ' + times(beRoas) + ' of sales to break even.';
    } else if (isFinite(profitBefore) && profitBefore <= 0) {
      $('roas-hero-v').textContent = '—';
      $('roas-hero-badge').hidden = true;
      $('roas-hero-sub').textContent = 'Your costs are ' + money(Math.abs(profitBefore)) + ' higher than the order value — there is no margin left for ads to spend.';
    } else {
      $('roas-hero-v').textContent = '—';
      $('roas-hero-badge').hidden = true;
      $('roas-hero-sub').textContent = 'Enter an average order value to see the ROAS your margin requires.';
    }

    /* stats */
    $('roas-st1-k').textContent = 'Profit before ads';
    $('roas-st1-v').textContent = money(profitBefore);
    $('roas-st1-s').textContent = 'per order, after product, shipping & fees';

    $('roas-st2-k').textContent = 'Margin before ads';
    $('roas-st2-v').textContent = pct(margin);
    $('roas-st2-s').textContent = 'profit before ads ÷ order value';

    $('roas-st3-k').textContent = 'Cost per order';
    $('roas-st3-v').textContent = (isFinite(aov) && isFinite(profitBefore)) ? money(aov - profitBefore) : '—';
    $('roas-st3-s').textContent = 'product, shipping, fees & commission';

    $('roas-st4-k').textContent = 'Max cost per click';
    $('roas-st4-v').textContent = moneySmall(beCpc);
    $('roas-st4-s').textContent = isFinite(cr) ? 'at ' + pct(cr) + ' conversion' : 'enter a conversion rate';

    /* target ROAS note */
    var tnote = $('roas-target');
    if (isFinite(target) && target > 0 && isFinite(margin)) {
      tnote.hidden = false;
      if (margin > target) {
        tnote.textContent = 'To keep ' + pct(target) + ' of revenue after ads: target ROAS ' + times(targetRoas) + '.';
      } else {
        tnote.textContent = 'A ' + pct(target) + ' margin after ads is impossible when only ' + pct(margin) + ' is left before ads.';
      }
    } else {
      tnote.hidden = true;
    }

    /* scenario */
    var hasScenario = isFinite(spend) && isFinite(roas) && roas > 0 && isFinite(aov) && aov > 0 && isFinite(profitBefore);
    var revenue = hasScenario ? spend * roas : NaN;
    var orders = hasScenario ? revenue / aov : NaN;
    var nonAdPerOrder = isFinite(aov) && isFinite(profitBefore) ? aov - profitBefore : NaN;
    var totalCosts = hasScenario ? orders * nonAdPerOrder : NaN;
    var netProfit = hasScenario ? revenue - totalCosts - spend : NaN;
    var netMargin = (hasScenario && revenue > 0) ? netProfit / revenue * 100 : NaN;
    var profitPerOrder = hasScenario ? profitBefore - aov / roas : NaN;

    $('roas-sec1-title').textContent = 'At your ROAS and monthly ad spend';
    $('roas-sec1-col').textContent = 'Per month';

    if (hasScenario) {
      var body = '';
      body += row('Ad spend', money(spend));
      body += row('ROAS', times(roas));
      body += row('Revenue', money(revenue));
      body += row('Orders', group(orders, orders < 100 ? 1 : 0));
      body += row('Product, shipping, fees & commission', money(totalCosts));
      body += row('Net profit', '<span class="' + (netProfit >= 0 ? 'roas-pos' : 'roas-neg') + '">' + money(netProfit) + '</span>');
      body += row('Net margin', pct(netMargin));
      body += row('Profit per order', money(profitPerOrder));
      body += row('Break-even ROAS', times(beRoas));
      $('roas-sec1-body').innerHTML = body;
    } else {
      $('roas-sec1-body').innerHTML = '<tr><td>Enter an order value, your monthly ad spend and the ROAS you are getting.</td><td class="num">—</td></tr>';
    }

    /* verdict */
    var verdict = $('roas-verdict');
    if (hasScenario && spend > 0 && isFinite(beRoas)) {
      verdict.hidden = false;
      if (netProfit > 0.005) {
        verdict.className = 'notice ok mt-4';
        verdict.textContent = 'Profitable: ' + times(roas) + ' clears the ' + times(beRoas) + ' break-even. ' +
          money(netProfit) + ' net profit on ' + money(spend) + ' of ad spend (' + pct(netMargin) + ' margin).';
      } else if (netProfit < -0.005) {
        verdict.className = 'notice warn mt-4';
        verdict.textContent = 'Below break-even: ' + times(roas) + ' against a ' + times(beRoas) + ' break-even — losing ' +
          money(Math.abs(netProfit)) + ' a month on ' + money(spend) + ' of ad spend.';
      } else {
        verdict.className = 'notice info mt-4';
        verdict.textContent = 'Right at break-even: ' + times(roas) + ' equals the ' + times(beRoas) + ' break-even ROAS.';
      }
    } else if (isFinite(profitBefore) && profitBefore <= 0) {
      verdict.hidden = false;
      verdict.className = 'notice warn mt-4';
      verdict.textContent = 'No margin to spend: product, shipping, fees and commission already exceed the order value.';
    } else {
      verdict.hidden = true;
    }

    /* what-if table */
    $('roas-sec2-title').textContent = 'Profit per order at different ROAS';
    $('roas-sec2-head').innerHTML = '<th scope="col">ROAS</th><th scope="col">Profit / order</th><th scope="col">Margin</th><th scope="col">Result</th>';
    var list = [1.5, 2, 2.5, 3, 4, 5];
    if (isFinite(roas) && roas > 0 && list.indexOf(roas) === -1) list.push(roas);
    list.sort(function (a, b) { return a - b; });
    var wbody = '';
    list.forEach(function (r) {
      var pp = isFinite(profitBefore) ? profitBefore - aov / r : NaN;
      var mm = (isFinite(pp) && aov > 0) ? pp / aov * 100 : NaN;
      var res = !isFinite(pp) ? '—' : (pp > 0.005 ? '<span class="roas-pos">Profit</span>' : (pp < -0.005 ? '<span class="roas-neg">Loss</span>' : 'Break-even'));
      var cur = isFinite(roas) && Math.abs(r - roas) < 0.0001 ? ' class="is-current"' : '';
      wbody += '<tr' + cur + '><td>' + times(r) + '</td><td class="num">' + money(pp) + '</td><td class="num">' + pct(mm) + '</td><td>' + res + '</td></tr>';
    });
    $('roas-sec2-body').innerHTML = wbody;

    /* summary */
    lastSummary = summaryMerchant({
      aov: aov, cogs: cogsV, ship: shipV, paymentFee: paymentFee, partnerFee: partnerFee, commV: commV,
      profitBefore: profitBefore, margin: margin, beRoas: beRoas, beCpc: beCpc, cr: cr,
      target: target, targetRoas: targetRoas, hasScenario: hasScenario, spend: spend, roas: roas,
      revenue: revenue, orders: orders, netProfit: netProfit, netMargin: netMargin, profitPerOrder: profitPerOrder
    });

    showErrors(errors);
  }

  function summaryMerchant(d) {
    var lines = ['Break-even ROAS (seller side)'];
    if (isFinite(d.profitBefore)) {
      var l1 = 'Order value ' + money(d.aov) + ' · product ' + money(d.cogs) + ' · shipping ' + money(d.ship) +
        ' · payment fees ' + money(d.paymentFee);
      if (d.commV > 0) l1 += ' · partner commission ' + money(d.partnerFee);
      lines.push(l1);
      lines.push('Profit before ads: ' + money(d.profitBefore) + ' (' + pct(d.margin) + ' margin)');
      lines.push('Break-even ROAS ' + times(d.beRoas) + ' · max cost per sale ' + money(d.profitBefore) +
        (isFinite(d.beCpc) ? ' · max cost per click ' + moneySmall(d.beCpc) + ' at ' + pct(d.cr) : ''));
    }
    if (isFinite(d.target) && d.target > 0 && isFinite(d.margin)) {
      lines.push(d.margin > d.target
        ? 'Target ROAS to keep ' + pct(d.target) + ' margin: ' + times(d.targetRoas)
        : 'A ' + pct(d.target) + ' margin after ads is impossible on a ' + pct(d.margin) + ' margin before ads');
    }
    if (d.hasScenario) {
      lines.push('At ' + times(d.roas) + ' ROAS and ' + money(d.spend) + ' spend: revenue ' + money(d.revenue) +
        ' · ' + group(d.orders, d.orders < 100 ? 1 : 0) + ' orders · net profit ' + money(d.netProfit) +
        ' (' + pct(d.netMargin) + ' margin)');
    }
    if (lines.length === 1) return 'Fill in an order value to get a report.';
    return lines.join('\n');
  }

  /* ---------- shared ---------- */

  function showErrors(errors) {
    var box = $('roas-invalid');
    if (errors.length) {
      box.hidden = false;
      box.textContent = errors.join(' ');
    } else {
      box.hidden = true;
      box.textContent = '';
    }
  }

  function render() {
    if (mode === 'affiliate') {
      renderAffiliate();
    } else {
      renderMerchant();
    }
    $('roas-summary').textContent = lastSummary;
  }

  function setCommType(type) {
    commType = type;
    document.querySelectorAll('[data-comm-type]').forEach(function (b) {
      var on = b.getAttribute('data-comm-type') === type;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('af-field-rate').hidden = type !== 'pct';
    $('af-field-flat').hidden = type !== 'flat';
  }

  function setMode(next) {
    mode = next;
    document.querySelectorAll('[data-roas-mode]').forEach(function (b) {
      var on = b.getAttribute('data-roas-mode') === next;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('af-fields').hidden = next !== 'affiliate';
    $('mr-fields').hidden = next !== 'merchant';
    $('roas-backend').textContent = next === 'affiliate' ? 'Affiliate side' : 'Seller side';
    $('roas-mode-hint').textContent = MODE_HINTS[next];
    $('roas-invalid').hidden = true;
    render();
  }

  function loadSample() {
    if (mode === 'affiliate') {
      setCommType('pct');
      $('af-price').value = '97';
      $('af-rate').value = '30';
      $('af-flat').value = '';
      $('af-approval').value = '90';
      $('af-cr').value = '2';
      $('af-cpc').value = '0.45';
      $('af-clicks').value = '10000';
      $('af-goal').value = '1000';
    } else {
      $('mr-aov').value = '65';
      $('mr-cogs').value = '20';
      $('mr-ship').value = '6';
      $('mr-fee-pct').value = '2.9';
      $('mr-fee-fixed').value = '0.30';
      $('mr-comm').value = '0';
      $('mr-cr').value = '2.5';
      $('mr-spend').value = '3000';
      $('mr-roas').value = '3';
      $('mr-target').value = '15';
    }
    render();
  }

  function clearAll() {
    if (mode === 'affiliate') {
      ['af-price', 'af-rate', 'af-flat', 'af-approval', 'af-cr', 'af-cpc', 'af-clicks', 'af-goal'].forEach(function (id) { $(id).value = ''; });
      setCommType('pct');
    } else {
      ['mr-aov', 'mr-cogs', 'mr-ship', 'mr-comm', 'mr-cr', 'mr-spend', 'mr-roas', 'mr-target'].forEach(function (id) { $(id).value = ''; });
      $('mr-fee-pct').value = '2.9';
      $('mr-fee-fixed').value = '0.30';
    }
    $('roas-invalid').hidden = true;
    render();
  }

  /* ---------- wiring ---------- */

  document.addEventListener('DOMContentLoaded', function () {
    setCommType('pct');
    setMode('affiliate');

    document.querySelectorAll('[data-roas-mode]').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-roas-mode')); });
    });
    document.querySelectorAll('[data-comm-type]').forEach(function (b) {
      b.addEventListener('click', function () { setCommType(b.getAttribute('data-comm-type')); render(); });
    });

    ['af-price', 'af-rate', 'af-flat', 'af-approval', 'af-cr', 'af-cpc', 'af-clicks', 'af-goal'].forEach(function (id) {
      $(id).addEventListener('input', render);
    });
    ['mr-aov', 'mr-cogs', 'mr-ship', 'mr-fee-pct', 'mr-fee-fixed', 'mr-comm', 'mr-cr', 'mr-spend', 'mr-roas', 'mr-target'].forEach(function (id) {
      $(id).addEventListener('input', render);
    });

    $('roas-sample').addEventListener('click', loadSample);
    $('roas-clear').addEventListener('click', clearAll);
    $('roas-copy').addEventListener('click', function () {
      window.cfCopy(lastSummary || 'Fill in the offer to get a report.', this, 'Copy summary');
    });
    $('roas-copy-2').addEventListener('click', function () {
      window.cfCopy(lastSummary || 'Fill in the offer to get a report.', this, 'Copy report');
    });
  });
})();
