/*
 * CAG Order — tampilan dokumen (HTML siap cetak; ukuran kertas & skala diatur app.js).
 * Tata letak mengikuti template CAG_006: Quotation, Invoice, Delivery Order, BAST, Kuitansi.
 */
(function () {
  'use strict';
  var CAG = (window.CAG = window.CAG || {});

  // Lebar kolom dalam pt, diukur dari template (total 510 pt = lebar isi A4).
  var COLS_MONEY = [25, 105, 150, 32.5, 42.5, 75.5, 79.5]; // No, Item, Description, Qty, Unit, Price, Line Total
  var COLS_SHIP = [115, 165, 65, 85, 80]; // Item, Description, Qty, terkirim, cek
  var HEADS = {
    quote: ['No', 'Item', 'Description', 'Qty', 'Unit', 'Price (Rp)', 'Line Total (Rp)'],
    invoice: ['No', 'Item', 'Description', 'Qty', 'Unit', 'Price (Rp)', 'Line Total (Rp)'],
    do: ['Item', 'Description', 'Qty', 'Goods delivered?', 'Please Check'],
    bast: ['Item', 'Deskripsi', 'Qty', 'Barang terkirim?', 'Kondisi barang?']
  };
  var DELIVERED_ID = { yes: 'Ya', no: 'Tidak', partial: 'Sebagian' };

  function U() {
    return CAG.util;
  }
  function e(s) {
    return CAG.util.esc(s);
  }
  function up(s) {
    return String(s || '').toUpperCase();
  }
  function colgroup(cols) {
    var sum = cols.reduce(function (a, b) {
      return a + b;
    }, 0);
    return (
      '<colgroup>' +
      cols
        .map(function (c) {
          return '<col style="width:' + ((c / sum) * 100).toFixed(3) + '%">';
        })
        .join('') +
      '</colgroup>'
    );
  }
  function deliveredText(v, type) {
    var s = String(v || '').trim();
    return type === 'bast' ? DELIVERED_ID[s.toLowerCase()] || s : s;
  }

  /* Semua nilai turunan untuk satu order (dipakai juga oleh ekspor Excel). */
  function buildCtx(order, settings) {
    var u = U();
    var today = u.todayISO();
    var q = order.quote || {};
    var inv = order.invoice || {};
    var dlv = order.do || {};
    var b = order.bast || {};
    var k = order.kuitansi || {};
    var cust = order.customer || {};
    var pic = order.pic || {};
    var c = settings.company;
    var totals = u.calcTotals(order);
    var items = u.activeItems(order);
    var quoteDate = q.date || today;
    var invDate = inv.date || today;
    var doDate = dlv.date || inv.date || today;
    var bastDate = b.date || dlv.date || inv.date || today;
    var amount = k.amount !== '' && k.amount != null ? u.parseMoney(k.amount) : totals.total;
    var min = u.parseMoney(settings.defaults.meteraiMin);
    var autoFrom = [cust.contact, cust.name].filter(Boolean).join(' dari ');
    var driver = dlv.driverName || pic.name || '';
    return {
      order: order,
      settings: settings,
      company: c,
      texts: settings.texts,
      totals: totals,
      items: items,
      shipItems: items.filter(function (it) {
        return it.ship !== false;
      }),
      project: order.project || '',
      customer: cust.name || '',
      contact: cust.contact || '',
      customerCode: cust.code || '',
      picName: pic.name || '',
      picPhone: pic.phone || '',
      meteraiMin: min,
      meterai: min > 0 && totals.total > min,
      quote: { no: q.no || '', date: quoteDate, valid: u.addDays(quoteDate, q.validDays), notes: u.splitLines(q.notes) },
      invoice: { no: inv.no || '', date: invDate, valid: u.addDays(invDate, inv.dueDays) },
      do: {
        no: dlv.no || '',
        date: doDate,
        poNumber: dlv.poNumber || '',
        shippedBy: dlv.shippedBy || '',
        driverName: driver,
        policeNumber: dlv.policeNumber || '-',
        driverContact: dlv.driverContact || pic.phone || '',
        senderName: dlv.senderName || driver,
        recipientName: dlv.recipientName || cust.contact || ''
      },
      bast: {
        no: b.no || '',
        date: bastDate,
        picName: b.picName || pic.name || '',
        picPhone: b.picPhone || pic.phone || '',
        pihak1: b.pihak1 || c.directorName || '',
        pihak1Title: b.pihak1 && b.pihak1 !== c.directorName ? '' : u.titleCase(c.directorTitle),
        pihak2: b.pihak2 || cust.contact || ''
      },
      kuitansi: {
        no: k.no || '',
        date: k.date || today,
        autoFrom: autoFrom,
        receivedFrom: k.receivedFrom || autoFrom,
        amount: amount,
        meterai: min > 0 && amount > min,
        lines: u.splitLines(k.forPayment || u.autoForPayment(order))
      }
    };
  }

  /* Baris blok info [label, nilai, label kanan, nilai kanan]; dipakai layar dan Excel. */
  function infoRows(type, ctx) {
    var u = U();
    var id = u.fmtDateID;
    if (type === 'quote')
      return [
        ['DATE', id(ctx.quote.date), 'CUSTOMER', ctx.customer],
        ['QUOTE NO', ctx.quote.no, 'CONTACT CUSTOMER', ctx.contact],
        ['VALID UNTIL', id(ctx.quote.valid), 'CUSTOMER ID', ctx.customerCode],
        ['PIC', up(ctx.picName)],
        ['PIC CONTACT NO', ctx.picPhone]
      ];
    if (type === 'invoice')
      return [
        ['DATE', id(ctx.invoice.date), 'CUSTOMER', ctx.customer],
        ['INVOICE NO', ctx.invoice.no, 'CONTACT CUSTOMER', ctx.contact],
        ['VALID UNTIL', id(ctx.invoice.valid), 'QUOTE REF.', ctx.quote.no],
        ['PIC', up(ctx.picName), 'CUSTOMER ID', ctx.customerCode],
        ['PIC CONTACT NO', ctx.picPhone]
      ];
    if (type === 'do')
      return [
        ['DATE', id(ctx.do.date), 'CUSTOMER', ctx.customer],
        ['DELIVERY ORDER NO', ctx.do.no, 'CONTACT CUSTOMER', ctx.contact],
        ['PIC', up(ctx.picName), 'INVOICE REF.', ctx.invoice.no],
        ['PIC CONTACT NO', ctx.picPhone]
      ];
    return [
      ['TANGGAL', id(ctx.bast.date), 'PELANGGAN', ctx.customer],
      ['NO BAST', ctx.bast.no, 'KONTAK PELANGGAN', ctx.contact],
      ['PIC', up(ctx.bast.picName), 'NO. DO', ctx.do.no],
      ['KONTAK PIC', ctx.bast.picPhone]
    ];
  }

  // ---------- potongan tampilan ----------
  function page(cls, inner) {
    return '<div class="doc-page ' + cls + '">' + inner + '</div>';
  }
  function letterhead(ctx) {
    var c = ctx.company;
    var addr = U()
      .splitLines(c.address)
      .map(function (l) {
        return '<div>' + e(l) + '</div>';
      })
      .join('');
    return (
      '<div class="d-kop"><img src="' + e(c.letterhead || CAG.config.DEFAULT_LETTERHEAD) + '" alt="">' +
      '<div class="k-txt"><div class="k-name">' + e(up(c.name)) + '</div><div class="k-addr">' + addr + '</div></div></div>'
    );
  }
  function title(text) {
    return '<div class="d-title">' + e(text) + '</div>';
  }
  function info(type, ctx) {
    var cell = function (label, value) {
      if (!label) return '<th></th><td></td>';
      return '<th>' + e(label) + '</th><td><div class="i-v"><span>:</span><span>' + e(value || '') + '</span></div></td>';
    };
    return (
      '<table class="d-info">' + colgroup([101, 129, 105, 175]) + '<tbody>' +
      infoRows(type, ctx)
        .map(function (r) {
          return '<tr>' + cell(r[0], r[1]) + cell(r[2], r[3]) + '</tr>';
        })
        .join('') +
      '</tbody></table>'
    );
  }
  function project(ctx) {
    return ctx.project ? '<div class="d-project"><b>Project:</b> ' + e(ctx.project) + '</div>' : '';
  }
  function intro(text) {
    return '<div class="d-intro">' + e(text) + '</div>';
  }
  function td(cls, html) {
    return '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + html + '</td>';
  }
  /* Satuan panjang (mis. "eksemplar") melebarkan kolom Unit, diambil dari kolom Description. */
  function moneyCols(list) {
    var len = list.reduce(function (m, it) {
      return String(it.unit || '').split(/\s+/).reduce(function (a, s) { return Math.max(a, s.length); }, m);
    }, 0);
    var add = Math.min(30, Math.max(0, len - 6) * 4.5);
    var c = COLS_MONEY.slice();
    c[2] -= add;
    c[4] += add;
    return c;
  }
  function items(type, ctx) {
    var u = U();
    var isMoney = type === 'quote' || type === 'invoice';
    var list = isMoney ? ctx.items : ctx.shipItems;
    var rows = list.map(function (it, i) {
      var qty = u.fmtQty(u.parseNum(it.qty));
      return (
        '<tr>' +
        (isMoney
          ? td('ctr', String(i + 1)) +
            td('txt', e(it.name)) +
            td('txt', e(it.desc)) +
            td('ctr', e(qty)) +
            td('ctr', e(it.unit)) +
            td('num', e(u.fmtPrice(it.price))) +
            td('num', e(u.fmtNum(u.lineTotal(it))))
          : td('txt', e(it.name)) +
            td('txt', e(it.desc)) +
            td('ctr', e(qty + (it.unit ? ' ' + it.unit : ''))) +
            td('ctr', e(deliveredText(it.delivered, type))) +
            td('ctr', type === 'bast' ? e(it.condition || '') : '')) +
        '</tr>'
      );
    });
    var heads = HEADS[type];
    if (!rows.length) rows.push('<tr><td colspan="' + heads.length + '" class="ctr empty">Belum ada barang</td></tr>');
    return (
      '<table class="d-items">' + colgroup(isMoney ? moneyCols(list) : COLS_SHIP) +
      '<thead><tr>' + heads.map(function (h) { return '<th>' + e(h) + '</th>'; }).join('') + '</tr></thead>' +
      '<tbody>' + rows.join('') + '</tbody></table>'
    );
  }
  /* Baris ringkasan: [label, nilai, gaya]; dipakai layar dan Excel. */
  function sumRows(t) {
    var u = U();
    var rows = [
      ['SUBTOTAL', t.subtotal, 'b'],
      ['DISCOUNT ' + u.fmtPct(t.discPct), t.discount, 'b']
    ];
    if (t.nilaiLain) rows.push(['DPP NILAI LAIN (11/12)', t.dpp, '']);
    rows.push(['PPN ' + u.fmtPct(t.ppnPct), t.ppn, 'b']);
    rows.push(['TOTAL', t.total, 'tot']);
    return rows;
  }
  function summary(noteHtml, ctx) {
    var u = U();
    return (
      '<div class="d-sum"><div class="s-note">NOTE:</div><div class="s-box">' + noteHtml + '</div>' +
      '<table class="s-tot">' + colgroup([120, 13, 20, 87]) + '<tbody>' +
      sumRows(ctx.totals)
        .map(function (r) {
          return '<tr class="' + r[2] + '"><th>' + e(r[0]) + '</th><td>:</td><td>Rp</td><td class="num">' + e(u.fmtNum(r[1])) + '</td></tr>';
        })
        .join('') +
      '</tbody></table></div>'
    );
  }
  function sign(head, name, sub, opts) {
    opts = opts || {};
    return (
      '<div class="sg">' +
      (head ? '<div class="sg-h">' + head + '</div>' : '') +
      '<div class="sg-space">' + (opts.meterai ? '<span class="meterai">[ Meterai Rp10.000 ]</span>' : '') + '</div>' +
      (opts.line === false ? '' : '<div class="dotline"></div>') +
      '<div class="sg-n' + (opts.bold ? ' b' : '') + '">' + (name ? e(name) : '&nbsp;') + '</div>' +
      (sub ? '<div class="sg-s">' + e(sub) + '</div>' : '') +
      '</div>'
    );
  }
  function foot(kind, ctx) {
    var c = ctx.company;
    var idn = kind === 'BAST';
    var ask = idn
      ? 'Jika Anda memiliki pertanyaan terkait BAST ini, silakan menghubungi kami di ' + c.phone + '.'
      : 'If you have any questions regarding this ' + kind + ', please feel free to contact us at ' + c.phone + '.';
    return (
      '<div class="d-foot"><div class="thx">' + e(idn ? ctx.texts.thanksId : ctx.texts.thanksEn) + '</div>' +
      (c.phone ? '<div>' + e(ask) + '</div>' : '') +
      (c.email ? '<div class="b">E-mail: ' + e(c.email) + '</div>' : '') +
      '</div>'
    );
  }

  // ---------- QUOTATION ----------
  function renderQuote(ctx) {
    var u = U();
    var T = ctx.texts;
    var notes = ctx.quote.notes
      .map(function (n) {
        return '<div>' + e(n) + '</div>';
      })
      .join('');
    return page(
      'd-quote',
      letterhead(ctx) + title('QUOTATION') + info('quote', ctx) + project(ctx) + intro(T.quoteIntro) + items('quote', ctx) +
        summary(notes, ctx) +
        '<div class="d-terms">' + u.splitLines(T.quoteFooter).map(function (l) { return '<div>' + e(l) + '</div>'; }).join('') +
        (T.quoteAgree ? '<div class="agree">' + e(T.quoteAgree) + '</div>' : '') + '</div>' +
        '<div class="d-sign right">' + sign('Customer Signature:', ctx.contact) + '</div>' +
        foot('quotation', ctx)
    );
  }

  // ---------- INVOICE ----------
  function renderInvoice(ctx) {
    var u = U();
    var c = ctx.company;
    var T = ctx.texts;
    var bank =
      '<div class="bank"><div class="b">Payment should be transferred to the account of ' + e(up(c.bankHolder)) + '.</div>' +
      '<div class="bank-n">' + e((String(c.bankName || '') + ' ' + String(c.bankAccount || '')).trim()) + '</div>' +
      (T.invoiceNote ? '<div class="bank-s">' + e(T.invoiceNote) + '</div>' : '') + '</div>';
    return page(
      'd-invoice',
      letterhead(ctx) + title('INVOICE') + info('invoice', ctx) + project(ctx) + intro(T.invoiceIntro) + items('invoice', ctx) +
        summary(bank, ctx) +
        '<div class="d-words">Terbilang: ' + e(u.rupiahSentence(ctx.totals.total)) + '</div>' +
        '<div class="d-sign right inv">' + sign('', up(c.directorName), up(c.directorTitle), { bold: true, line: false, meterai: ctx.meterai }) + '</div>' +
        foot('invoice', ctx)
    );
  }

  // ---------- DELIVERY ORDER ----------
  function renderDo(ctx) {
    var d = ctx.do;
    var kv = doInfo(d)
      .map(function (r) {
        return '<div><b>' + r[0] + ' :</b> ' + e(r[1]) + '</div>';
      })
      .join('');
    return page(
      'd-do',
      letterhead(ctx) + title('DELIVERY ORDER') + info('do', ctx) + project(ctx) + intro(ctx.texts.doIntro) + items('do', ctx) +
        '<div class="d-sum do"><div class="s-note">INFORMATION:</div><div class="s-box blue">' + kv + '</div>' +
        '<div class="do-sign"><div class="stamp">Kindly sign and affix the company stamp.</div><div class="d-sign two">' +
        sign('<b>SENDER</b>', d.senderName) + sign('<b>RECIPIENT</b>', d.recipientName) + '</div></div></div>' +
        foot('delivery order', ctx)
    );
  }
  function doInfo(d) {
    return [
      ['PO NUMBER', d.poNumber],
      ['SHIPPED BY', d.shippedBy],
      ['DRIVER NAME', d.driverName],
      ['POLICE NUMBER', d.policeNumber],
      ['DRIVER CONTACT', d.driverContact]
    ];
  }

  // ---------- BAST ----------
  function bastIntro(ctx) {
    // potongan [teks, tebal]
    var parts = [
      ['Pada tanggal '], [U().fmtDateID(ctx.bast.date), 1],
      [' telah diserahterimakan barang/pekerjaan berikut ini dari '], [ctx.company.name, 1],
      [' (Pihak I) kepada '], [ctx.customer || '…', 1], [' (Pihak II)']
    ];
    if (ctx.project) parts.push([' untuk '], [ctx.project, 1]);
    parts.push([':']);
    return parts;
  }
  function renderBast(ctx) {
    var b = ctx.bast;
    var text = bastIntro(ctx)
      .map(function (p) {
        return p[1] ? '<b>' + e(p[0]) + '</b>' : e(p[0]);
      })
      .join('');
    return page(
      'd-bast',
      letterhead(ctx) + title('BERITA ACARA SERAH TERIMA') + info('bast', ctx) +
        '<div class="d-para">' + text + '</div>' + items('bast', ctx) +
        '<div class="d-sign two bast">' +
        sign('<b>PIHAK I</b><span>' + e(ctx.company.name) + '</span>', b.pihak1, b.pihak1Title, { bold: true }) +
        sign('<b>PIHAK II</b><span>' + e(ctx.customer) + '</span>', b.pihak2, '', { bold: true }) + '</div>' +
        (ctx.texts.bastNote ? '<div class="d-note">' + e(ctx.texts.bastNote) + '</div>' : '') +
        foot('BAST', ctx)
    );
  }

  // ---------- KUITANSI ----------
  function renderKuitansi(ctx) {
    var u = U();
    var k = ctx.kuitansi;
    var c = ctx.company;
    var row = function (label, cls, html) {
      return '<div class="kw-row"><div>' + label + '</div><div>:</div><div class="kw-v ' + cls + '">' + html + '</div></div>';
    };
    return page(
      'd-kw',
      letterhead(ctx) +
        '<div class="kw-no">NO. <b>' + e(k.no) + '</b></div><div class="d-title kw">KUITANSI</div>' +
        row('Telah terima dari', 'b', e(k.receivedFrom)) +
        row('Uang sejumlah', 'words', e(u.rupiahWords(k.amount))) +
        row('Untuk pembayaran', 'pay', k.lines.map(function (l) { return '<div>' + e(l) + '</div>'; }).join('') || '&nbsp;') +
        '<div class="kw-date">' + e(c.city) + ', ' + e(u.fmtDateID(k.date)) + '</div>' +
        '<div class="kw-bottom"><div class="kw-amt"><span>Rp</span><span>' + e(u.fmtNum(k.amount)) + '</span></div>' +
        '<div class="kw-sign"><div class="kw-space">' + (k.meterai ? '<span class="meterai">[ Meterai Rp10.000 ]</span>' : '') + '</div>' +
        '<div>( <b>' + e(c.directorName) + '</b> )</div><div>' + e(u.titleCase(c.directorTitle)) + '</div></div></div>'
    );
  }

  var RENDER = { quote: renderQuote, invoice: renderInvoice, do: renderDo, bast: renderBast, kuitansi: renderKuitansi };

  function render(type, order, settings) {
    var ctx = buildCtx(order, settings);
    return (RENDER[type] || renderQuote)(ctx);
  }

  // ---------- ukuran kertas & skala cetak ----------
  var PX_PER_MM = 96 / 25.4;
  var MIN_ZOOM = 0.5; // lebih kecil dari ini tidak terbaca; sisanya lanjut ke halaman berikutnya
  var SAFE_MM = 1.5; // sisa ruang agar pembulatan printer tidak menumpahkan 1 baris ke halaman 2

  function paperOf(key) {
    var list = CAG.config.PAPERS;
    return (
      list.find(function (p) {
        return p.key === key;
      }) || list[0]
    );
  }
  function pageCss(paperKey) {
    var p = paperOf(paperKey);
    return '@media print { @page { size: ' + p.w + 'mm ' + p.h + 'mm; margin: 0; } }';
  }
  /*
   * Sesuaikan tiap .doc-page dengan kertas: lebarnya = lebar kertas; pada mode
   * "page" (muat 1 halaman) diperkecil dengan zoom sampai tingginya muat 1 lembar.
   * Zoom (bukan transform) dipakai supaya pemisah halaman saat cetak tetap benar.
   * Elemen harus sedang tampil dan tidak di dalam transform saat diukur.
   * Hasil per halaman: { z: skala, h: tinggi tampil (px), pages: perkiraan jumlah lembar }.
   */
  function fitPages(els, paperKey, fit) {
    var p = paperOf(paperKey);
    var sheet = p.h * PX_PER_MM;
    var maxH = (p.h - SAFE_MM) * PX_PER_MM;
    return els.map(function (el) {
      el.style.zoom = '';
      el.style.width = p.w + 'mm';
      var h0 = el.getBoundingClientRect().height;
      var z = 1;
      var h = h0;
      if (fit === 'page' && h0 > maxH) {
        z = Math.max(MIN_ZOOM, Math.floor((maxH / h0) * 1000) / 1000);
        el.style.zoom = String(z);
        h = el.getBoundingClientRect().height;
        if (Math.abs(h - h0) < 1) h = h0 * z; // browser lama: ukuran belum ikut zoom
        // teks yang diperkecil bisa sedikit beda pembungkusannya: pastikan benar-benar muat
        for (var i = 0; i < 6 && h > maxH && z > MIN_ZOOM; i++) {
          z = Math.max(MIN_ZOOM, Math.floor(z * 0.985 * 1000) / 1000);
          el.style.zoom = String(z);
          h = el.getBoundingClientRect().height;
        }
      }
      return { z: z, h: h, pages: Math.max(1, Math.ceil((h - 1) / sheet)) };
    });
  }

  var DOC_FILE_TITLE = { quote: 'QUOTATION', invoice: 'INVOICE', do: 'DELIVERY ORDER', bast: 'BAST', kuitansi: 'KUITANSI' };
  function fileBase(type, order) {
    var u = U();
    var cust = (order.customer && order.customer.name) || 'Tanpa nama';
    if (DOC_FILE_TITLE[type]) {
      var no = (order[type] && order[type].no) || 'draf';
      return u.safeFileName(DOC_FILE_TITLE[type] + ' ' + String(no).replace(/\//g, '-') + ' - ' + cust);
    }
    var seq = /\d+/.exec(u.mainNo(order));
    return u.safeFileName('CAG_' + (seq ? seq[0] : 'draf') + '_Dokumen Order - ' + (order.project || cust));
  }

  CAG.docs = {
    HEADS: HEADS,
    PX_PER_MM: PX_PER_MM,
    buildCtx: buildCtx,
    infoRows: infoRows,
    sumRows: sumRows,
    doInfo: doInfo,
    bastIntro: bastIntro,
    deliveredText: deliveredText,
    render: render,
    paperOf: paperOf,
    pageCss: pageCss,
    fitPages: fitPages,
    fileBase: fileBase
  };
})();
