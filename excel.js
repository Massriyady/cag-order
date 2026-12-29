/*
 * CAG Order — ekspor Excel (.xlsx) memakai ExcelJS.
 * - exportOrder : 5 sheet (QUOTATION, INVOICE, DO, BAST, KUITANSI) mengikuti template CAG,
 *                 dengan rumus hidup untuk jumlah, DPP nilai lain, PPN, dan total
 * - exportRekap : rekap semua order
 */
(function () {
  'use strict';
  var CAG = (window.CAG = window.CAG || {});
  var loading = null;

  var FONT = 'Arial';
  var BLUE = 'FF0B6AA2';
  var NAVY = 'FF173067';
  var ZEBRA = 'FFEAF4FB';
  var WHITE = 'FFFFFFFF';
  var BLACK = 'FF000000';
  var LINE = { style: 'thin', color: { argb: 'FF9CC3DA' } };
  var FMT_RP = '"Rp" * #,##0;-"Rp" * #,##0;"Rp" * 0';
  var COLS = [5, 22, 34, 8, 10, 17, 19];
  var SHEET = { quote: '1 QUOTATION', invoice: '2 INVOICE', do: '3 DO', bast: '4 BAST', kuitansi: '5 KUITANSI' };
  var TITLE = { quote: 'QUOTATION', invoice: 'INVOICE', do: 'DELIVERY ORDER', bast: 'BERITA ACARA SERAH TERIMA' };

  function load() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = CAG.config.EXCELJS_URL;
      s.async = true;
      s.onload = function () {
        if (window.ExcelJS) resolve(window.ExcelJS);
        else reject(new Error('Pustaka Excel tidak termuat.'));
      };
      s.onerror = function () {
        loading = null;
        s.remove();
        reject(new Error('Gagal memuat pustaka Excel. Sambungkan internet sekali, setelah itu bisa dipakai offline.'));
      };
      document.head.appendChild(s);
    });
    return loading;
  }

  // ---------- bantuan gaya ----------
  function box(side) {
    return { top: side, left: side, bottom: side, right: side };
  }
  function styleCell(c, st) {
    st = st || {};
    c.font = { name: FONT, size: st.size || 10, bold: !!st.bold, italic: !!st.italic, color: { argb: st.color || BLACK } };
    c.alignment = { horizontal: st.h || undefined, vertical: st.v || 'middle', wrapText: !!st.wrap };
    if (st.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.fill } };
    if (st.fmt) c.numFmt = st.fmt;
    if (st.border) c.border = st.border;
  }
  /* isi & gaya satu sel ("B7") atau gabungan sel ("B7:C7") */
  function put(ws, range, value, st) {
    var p = range.split(':');
    var a = ws.getCell(p[0]);
    if (p[1]) {
      var b = ws.getCell(p[1]);
      for (var r = a.row; r <= b.row; r++) for (var c = a.col; c <= b.col; c++) styleCell(ws.getCell(r, c), st);
    } else styleCell(a, st);
    a.value = value == null ? '' : value;
    if (p[1]) ws.mergeCells(range);
    return a;
  }
  function height(ws, r, h) {
    ws.getRow(r).height = h;
  }
  function lineCount(s, perLine) {
    return String(s || '')
      .split(/\n/)
      .reduce(function (n, line) {
        return n + Math.max(1, Math.ceil(line.length / perLine));
      }, 0);
  }
  function outline(ws, r1, c1, r2, c2, left) {
    for (var r = r1; r <= r2; r++) {
      for (var c = c1; c <= c2; c++) {
        var b = {};
        if (r === r1) b.top = LINE;
        if (r === r2) b.bottom = LINE;
        if (c === c1) b.left = { style: 'thick', color: { argb: left } };
        if (c === c2) b.right = LINE;
        ws.getCell(r, c).border = b;
      }
    }
  }
  function xlDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  }

  /* logo (data URL png/jpeg) + ukurannya */
  async function logoImage(settings) {
    var src = settings.company.letterhead || CAG.config.DEFAULT_LETTERHEAD;
    if (!/^data:/.test(src)) {
      var res = await fetch(src);
      if (!res.ok) throw new Error('Logo tidak ditemukan');
      src = await CAG.util.readFileAs(await res.blob(), 'dataurl');
    }
    var img = await new Promise(function (resolve, reject) {
      var im = new Image();
      im.onload = function () {
        resolve(im);
      };
      im.onerror = function () {
        reject(new Error('Logo tidak bisa dibaca'));
      };
      im.src = src;
    });
    var ext = /^data:image\/(png|jpe?g)/i.exec(src);
    if (!ext) {
      var cv = document.createElement('canvas');
      cv.width = img.naturalWidth;
      cv.height = img.naturalHeight;
      cv.getContext('2d').drawImage(img, 0, 0);
      src = cv.toDataURL('image/png');
      ext = [null, 'png'];
    }
    return { dataUrl: src, extension: /jp/i.test(ext[1]) ? 'jpeg' : 'png', width: img.naturalWidth, height: img.naturalHeight };
  }

  /* sheet baru + kop surat; mengembalikan { ws, r } dengan r = baris kosong pertama */
  function newSheet(wb, type, ctx, img) {
    var ws = wb.addWorksheet(SHEET[type], { views: [{ showGridLines: false }] });
    ws.columns = COLS.map(function (w) {
      return { width: w };
    });
    height(ws, 1, 18);
    height(ws, 2, 26);
    height(ws, 3, 28);
    height(ws, 4, 18);
    put(ws, 'C2:G2', String(ctx.company.name || '').toUpperCase(), { size: 17, bold: true, h: 'center' });
    put(ws, 'C3:G3', CAG.util.splitLines(ctx.company.address).join('\n'), { size: 8, h: 'center', v: 'top', wrap: true, color: 'FF6F8FB5' });
    for (var c = 1; c <= 7; c++) ws.getCell(4, c).border = { bottom: { style: 'thick', color: { argb: 'FF2B2B2B' } } };
    if (img) {
      var h = 104;
      var w = Math.min(150, (h * img.width) / img.height);
      h = (w * img.height) / img.width;
      ws.addImage(wb.addImage({ base64: img.dataUrl, extension: img.extension }), { tl: { col: 0.4, row: 0.2 }, ext: { width: Math.round(w), height: Math.round(h) }, editAs: 'oneCell' });
    }
    return { ws: ws, r: 5 };
  }
  function printSetup(ws, lastRow) {
    Object.assign(ws.pageSetup, { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true });
    ws.pageSetup.margins = { left: 0.55, right: 0.55, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 };
    ws.pageSetup.printArea = 'A1:G' + lastRow;
  }

  // ---------- sheet QUOTATION / INVOICE / DO / BAST ----------
  function buildGridSheet(wb, type, ctx, img) {
    var u = CAG.util;
    var T = ctx.texts;
    var D = CAG.docs;
    var sh = newSheet(wb, type, ctx, img);
    var ws = sh.ws;
    var r = sh.r;
    var row = function (text, st, h) {
      put(ws, 'A' + r + ':G' + r, text, st);
      height(ws, r, h || 14);
      r++;
    };
    var gap = function (h) {
      height(ws, r, h);
      r++;
    };
    gap(8);
    row(TITLE[type].split('').join(' '), { size: 15, bold: true, h: 'center', color: NAVY }, 24);
    gap(5);

    // blok info
    var lab = { bold: true, color: BLUE, fill: ZEBRA, h: 'left' };
    var val = { color: NAVY, fill: ZEBRA, h: 'left', wrap: true };
    D.infoRows(type, ctx).forEach(function (x) {
      put(ws, 'A' + r + ':B' + r, x[0], lab);
      put(ws, 'C' + r, ': ' + (x[1] || ''), val);
      put(ws, 'D' + r + ':E' + r, x[2] || '', Object.assign({}, lab, { size: 9 }));
      put(ws, 'F' + r + ':G' + r, x[2] ? ': ' + (x[3] || '') : '', val);
      height(ws, r, Math.max(16, lineCount(x[3], 36) * 14));
      r++;
    });
    gap(7);

    if (type === 'bast') {
      var parts = D.bastIntro(ctx);
      var len = parts.reduce(function (n, p) {
        return n + p[0].length;
      }, 0);
      put(ws, 'A' + r + ':G' + r, { richText: parts.map(function (p) { return { text: p[0], font: { name: FONT, size: 10, bold: !!p[1] } }; }) }, { wrap: true, h: 'left' });
      ws.getCell('A' + r).font = undefined;
      height(ws, r, Math.ceil(len / 105) * 14 + 4);
      r++;
      gap(5);
    } else {
      if (ctx.project) {
        put(ws, 'A' + r + ':G' + r, { richText: [{ text: 'Project: ', font: { name: FONT, size: 10, bold: true } }, { text: ctx.project, font: { name: FONT, size: 10 } }] }, { h: 'left', wrap: true });
        height(ws, r, lineCount(ctx.project, 105) * 14 + 2);
        r++;
      }
      row({ quote: T.quoteIntro, invoice: T.invoiceIntro, do: T.doIntro }[type], { bold: true, color: BLUE, h: 'left' }, 18);
    }

    // tabel barang
    var priced = type === 'quote' || type === 'invoice';
    var list = priced ? ctx.items : ctx.shipItems;
    var cols = priced ? ['A#', 'B#', 'C#', 'D#', 'E#', 'F#', 'G#'] : ['A#:B#', 'C#', 'D#:E#', 'F#', 'G#'];
    var at = function (k) {
      return cols[k].replace(/#/g, r);
    };
    D.HEADS[type].forEach(function (t, k) {
      put(ws, at(k), t, { bold: true, h: 'center', color: WHITE, fill: BLUE, border: box(LINE) });
    });
    height(ws, r, 19);
    r++;
    var first = r;
    list.forEach(function (it, i) {
      var st = function (x) {
        return Object.assign({ wrap: true, fill: i % 2 ? ZEBRA : WHITE, border: box(LINE) }, x);
      };
      var ctr = st({ h: 'center' });
      var left = st({ h: 'left' });
      var qty = u.parseNum(it.qty);
      var qf = Number.isInteger(qty) ? '#,##0' : '#,##0.###';
      if (priced) {
        put(ws, at(0), i + 1, ctr);
        put(ws, at(1), it.name, left);
        put(ws, at(2), it.desc, left);
        put(ws, at(3), qty, st({ h: 'center', fmt: qf }));
        put(ws, at(4), it.unit, ctr);
        var price = u.parsePrice(it.price);
        put(ws, at(5), price, st({ h: 'right', wrap: false, fmt: Number.isInteger(price) ? '#,##0' : '#,##0.00' }));
        put(ws, at(6), { formula: 'ROUND(D' + r + '*F' + r + ',0)', result: u.lineTotal(it) }, st({ h: 'right', wrap: false, fmt: '#,##0' }));
      } else {
        put(ws, at(0), it.name, left);
        put(ws, at(1), it.desc, left);
        put(ws, at(2), qty, st({ h: 'center', fmt: it.unit ? qf + ' "' + String(it.unit).replace(/["\\]/g, '') + '"' : qf }));
        put(ws, at(3), D.deliveredText(it.delivered, type), ctr);
        put(ws, at(4), type === 'bast' ? it.condition : '', ctr);
      }
      height(ws, r, Math.max(lineCount(it.name, priced ? 22 : 27), lineCount(it.desc, 34)) * 13 + 5);
      r++;
    });
    var last = r - 1;
    gap(12);

    if (priced) summaryBlock();
    else if (type === 'do') doBlock();
    else bastBlock();

    // penutup
    var kind = { quote: 'quotation', invoice: 'invoice', do: 'delivery order' }[type];
    row(type === 'bast' ? T.thanksId : T.thanksEn, { bold: true, h: 'center', color: BLUE }, 18);
    if (ctx.company.phone)
      row(
        type === 'bast'
          ? 'Jika Anda memiliki pertanyaan terkait BAST ini, silakan menghubungi kami di ' + ctx.company.phone + '.'
          : 'If you have any questions regarding this ' + kind + ', please feel free to contact us at ' + ctx.company.phone + '.',
        { size: 8, h: 'center' }
      );
    if (ctx.company.email) row('E-mail: ' + ctx.company.email, { size: 8, bold: true, h: 'center' });
    printSetup(ws, r - 1);

    function summaryBlock() {
      var t = ctx.totals;
      put(ws, 'A' + r + ':C' + r, 'NOTE:', { bold: true, color: BLUE });
      r++;
      var s = r;
      var sums = D.sumRows(t);
      // nomor baris tiap angka
      var cell = { sub: 'G' + s, disc: 'G' + (s + 1), dpp: t.nilaiLain ? 'G' + (s + 2) : '', ppn: 'G' + (s + sums.length - 2) };
      var net = '(' + cell.sub + '-' + cell.disc + ')';
      var f = [list.length ? 'SUM(G' + first + ':G' + last + ')' : '0', 'ROUND(' + cell.sub + '*' + t.discPct + '/100,0)'];
      if (t.nilaiLain) f.push('ROUND(' + net + '*11/12,0)');
      f.push('ROUND(' + (t.nilaiLain ? cell.dpp : net) + '*' + t.ppnPct + '/100,0)');
      f.push(cell.sub + '-' + cell.disc + '+' + cell.ppn);
      sums.forEach(function (x, i) {
        var tot = x[2] === 'tot';
        var st = { bold: x[2] !== '', color: tot ? WHITE : BLACK, fill: tot ? BLUE : undefined };
        put(ws, 'D' + (s + i) + ':F' + (s + i), x[0], Object.assign({ h: 'left' }, st));
        put(ws, 'G' + (s + i), { formula: f[i], result: x[1] }, Object.assign({ fmt: FMT_RP }, st));
        height(ws, s + i, 17);
      });
      var n = sums.length;
      if (type === 'quote') {
        var notes = ctx.quote.notes;
        n = Math.max(n, notes.length);
        for (var i = 0; i < n; i++) {
          put(ws, 'A' + (s + i) + ':C' + (s + i), notes[i] || '', { size: 9, h: 'left', wrap: true });
          height(ws, s + i, Math.max(17, lineCount(notes[i], 66) * 13 + 3));
        }
      } else {
        var c = ctx.company;
        put(ws, 'A' + s + ':C' + (s + 1), 'Payment should be transferred to the account of ' + String(c.bankHolder || '').toUpperCase() + '.', { size: 9, bold: true, h: 'center', wrap: true });
        put(ws, 'A' + (s + 2) + ':C' + (s + 2), (String(c.bankName || '') + ' ' + String(c.bankAccount || '')).trim(), { size: 11, bold: true, h: 'center' });
        put(ws, 'A' + (s + 3) + ':C' + (s + n - 1), T.invoiceNote || '', { size: 9, h: 'center', wrap: true });
      }
      outline(ws, s, 1, s + n - 1, 3, 'FFE13FC8');
      r = s + n;
      gap(8);
      if (type === 'quote') {
        u.splitLines(T.quoteFooter).forEach(function (l) {
          row(l, { size: 8, h: 'center' }, 12);
        });
        if (T.quoteAgree) row(T.quoteAgree, { size: 9, h: 'center' }, 18);
        put(ws, 'E' + r + ':G' + r, 'Customer Signature:', { size: 9, h: 'center' });
        r++;
        gap(40);
        put(ws, 'E' + r + ':G' + r, '..................................................', { size: 9, h: 'center' });
        r++;
        put(ws, 'E' + r + ':G' + r, ctx.contact, { size: 9, h: 'center' });
        r++;
      } else {
        row('Terbilang: ' + u.rupiahSentence(t.total), { size: 9, italic: true, h: 'left', wrap: true }, 15);
        put(ws, 'E' + r + ':G' + r, ctx.meterai ? '[ Meterai Rp10.000 ]' : '', { size: 8, h: 'center', color: 'FF8A8A8A' });
        height(ws, r, 52);
        r++;
        put(ws, 'E' + r + ':G' + r, String(ctx.company.directorName || '').toUpperCase(), { bold: true, h: 'center' });
        r++;
        put(ws, 'E' + r + ':G' + r, String(ctx.company.directorTitle || '').toUpperCase(), { bold: true, h: 'center' });
        r++;
      }
      gap(8);
    }

    function doBlock() {
      var d = ctx.do;
      put(ws, 'A' + r + ':C' + r, 'INFORMATION:', { bold: true, color: BLUE });
      r++;
      var s = r;
      D.doInfo(d).forEach(function (x, i) {
        put(ws, 'A' + (s + i) + ':C' + (s + i), { richText: [{ text: x[0] + ' : ', font: { name: FONT, size: 10, bold: true } }, { text: String(x[1] || ''), font: { name: FONT, size: 10 } }] }, { h: 'left' });
        height(ws, s + i, 19);
      });
      outline(ws, s, 1, s + 4, 3, BLUE);
      put(ws, 'D' + s + ':G' + s, 'Kindly sign and affix the company stamp.', { size: 8, h: 'center' });
      [['D', 'E', 'SENDER', d.senderName], ['F', 'G', 'RECIPIENT', d.recipientName]].forEach(function (x) {
        put(ws, x[0] + (s + 1) + ':' + x[1] + (s + 1), x[2], { bold: true, h: 'center' });
        put(ws, x[0] + (s + 4) + ':' + x[1] + (s + 4), '..............................', { h: 'center', v: 'bottom' });
        put(ws, x[0] + (s + 5) + ':' + x[1] + (s + 5), x[3], { size: 9, h: 'center', v: 'top', wrap: true });
      });
      height(ws, s + 5, 28);
      r = s + 6;
      gap(6);
    }

    function bastBlock() {
      var b = ctx.bast;
      var pair = function (a, z, st, h) {
        put(ws, 'A' + r + ':C' + r, a, st);
        put(ws, 'D' + r + ':G' + r, z, st);
        height(ws, r, h || 14);
        r++;
      };
      pair('PIHAK I', 'PIHAK II', { bold: true, h: 'center' });
      pair(ctx.company.name, ctx.customer, { size: 9, h: 'center' });
      gap(50);
      pair('........................................', '........................................', { h: 'center' });
      pair(b.pihak1, b.pihak2, { bold: true, h: 'center' });
      pair(b.pihak1Title, '', { h: 'center' });
      gap(5);
      if (T.bastNote) row(T.bastNote, { size: 8, h: 'left' });
      gap(5);
    }
  }

  // ---------- sheet KUITANSI ----------
  function buildKuitansiSheet(wb, ctx, img) {
    var u = CAG.util;
    var k = ctx.kuitansi;
    var c = ctx.company;
    var sh = newSheet(wb, 'kuitansi', ctx, img);
    var ws = sh.ws;
    var GREY = { style: 'thin', color: { argb: 'FF555555' } };
    height(ws, 5, 8);
    put(ws, 'A6:C6', { richText: [{ text: 'NO. ', font: { name: FONT, size: 11 } }, { text: k.no || '', font: { name: FONT, size: 11, bold: true } }] }, { h: 'left' });
    put(ws, 'A7:G7', 'K U I T A N S I', { size: 15, bold: true, h: 'center', color: BLUE });
    height(ws, 7, 26);
    height(ws, 8, 10);
    var lines = k.lines.join('\n');
    [
      ['Telah terima dari', k.receivedFrom, { bold: true, border: { bottom: GREY } }],
      ['Uang sejumlah', u.rupiahWords(k.amount), { bold: true, italic: true, fill: ZEBRA }],
      ['Untuk pembayaran', lines, { border: { bottom: GREY } }]
    ].forEach(function (x, i) {
      var r = 9 + i;
      put(ws, 'A' + r + ':B' + r, x[0], { size: 11, h: 'left', v: 'top' });
      put(ws, 'C' + r + ':G' + r, x[1], Object.assign({ size: 11, h: 'left', wrap: true }, x[2]));
      height(ws, r, lineCount(x[1], 80) * 15 + 6);
    });
    height(ws, 12, 22);
    put(ws, 'E13:G13', c.city + ', ' + u.fmtDateID(k.date), { size: 11, h: 'right' });
    put(ws, 'E14:G14', k.meterai ? '[ Meterai Rp10.000 ]' : '', { size: 8, h: 'center', color: 'FF8A8A8A' });
    height(ws, 14, 24);
    put(ws, 'A15:C15', k.amount, { size: 16, bold: true, h: 'left', color: BLUE, fmt: '"Rp   "#,##0' });
    height(ws, 15, 30);
    put(ws, 'E16:G16', '( ' + (c.directorName || '') + ' )', { bold: true, h: 'center' });
    put(ws, 'E17:G17', u.titleCase(c.directorTitle), { h: 'center' });
    printSetup(ws, 18);
  }

  // ---------- API ekspor ----------
  function toBlob(buf) {
    return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  async function exportOrder(order, settings, types) {
    var ExcelJS = await load();
    var ctx = CAG.docs.buildCtx(order, settings);
    var img = null;
    try {
      img = await logoImage(settings);
    } catch (e) {
      console.warn('[CAG] logo tidak dimasukkan ke Excel:', e);
    }
    var wb = new ExcelJS.Workbook();
    wb.creator = settings.company.name || 'CAG Order';
    wb.created = new Date();
    wb.calcProperties.fullCalcOnLoad = true;
    (types || ['quote', 'invoice', 'do', 'bast', 'kuitansi']).forEach(function (t) {
      if (t === 'kuitansi') buildKuitansiSheet(wb, ctx, img);
      else buildGridSheet(wb, t, ctx, img);
    });
    return toBlob(await wb.xlsx.writeBuffer());
  }

  async function exportRekap(orders, settings) {
    var ExcelJS = await load();
    var u = CAG.util;
    var wb = new ExcelJS.Workbook();
    wb.creator = settings.company.name || 'CAG Order';
    wb.created = new Date();
    var ws = wb.addWorksheet('Rekap Order', { views: [{ state: 'frozen', ySplit: 1 }] });
    // [judul, lebar, nilai, jenis]; jenis: d = tanggal, n = uang (dijumlahkan)
    var has = function (o, t) {
      return !!(o[t] && o[t].no);
    };
    var defs = [
      ['No', 6, function (o, t, i) { return i + 1; }],
      ['Project', 48, function (o) { return o.project || ''; }],
      ['Pelanggan', 28, function (o) { return o.customer.name || ''; }],
      ['Kontak', 34, function (o) { return o.customer.contact || ''; }],
      ['No Quotation', 23, function (o) { return o.quote.no || ''; }],
      ['Tgl Quotation', 14, function (o) { return has(o, 'quote') ? xlDate(o.quote.date) : null; }, 'd'],
      ['No Invoice', 23, function (o) { return o.invoice.no || ''; }],
      ['Tgl Invoice', 14, function (o) { return has(o, 'invoice') ? xlDate(o.invoice.date) : null; }, 'd'],
      ['Jatuh Tempo', 14, function (o) { return has(o, 'invoice') ? xlDate(u.dueDate(o)) : null; }, 'd'],
      ['No DO', 22, function (o) { return o.do.no || ''; }],
      ['No BAST', 23, function (o) { return o.bast.no || ''; }],
      ['No Kuitansi', 12, function (o) { return o.kuitansi.no || ''; }],
      ['Tgl Kuitansi', 14, function (o) { return has(o, 'kuitansi') ? xlDate(o.kuitansi.date) : null; }, 'd'],
      ['Subtotal', 16, function (o, t) { return t.subtotal; }, 'n'],
      ['Diskon', 14, function (o, t) { return t.discount; }, 'n'],
      ['DPP', 16, function (o, t) { return t.dpp; }, 'n'],
      ['PPN', 15, function (o, t) { return t.ppn; }, 'n'],
      ['Total', 17, function (o, t) { return t.total; }, 'n'],
      ['Diterima', 17, function (o, t) { return has(o, 'kuitansi') ? (o.kuitansi.amount !== '' && o.kuitansi.amount != null ? u.parseMoney(o.kuitansi.amount) : t.total) : null; }, 'n'],
      ['Modal', 16, function (o, t) { return t.hasCost ? t.cost : null; }, 'n'],
      ['Laba', 16, function (o, t) { return t.hasCost ? t.profit : null; }, 'n'],
      ['Status', 13, function (o) { return CAG.config.STATUS[u.orderStatus(o)].label; }]
    ];
    ws.columns = defs.map(function (d) {
      return { header: d[0], width: d[1] };
    });
    orders.forEach(function (o, i) {
      var t = u.calcTotals(o);
      ws.addRow(defs.map(function (d) { return d[2](o, t, i); }));
    });
    var n = orders.length;
    height(ws, 1, 22);
    defs.forEach(function (d, k) {
      styleCell(ws.getCell(1, k + 1), { bold: true, color: WHITE, fill: BLUE, h: 'center', border: box(LINE) });
      for (var r = 2; r <= n + 1; r++) styleCell(ws.getCell(r, k + 1), { border: box(LINE), fmt: d[3] === 'd' ? 'dd/mm/yyyy' : d[3] === 'n' ? '#,##0' : undefined });
      var cell = ws.getCell(n + 2, k + 1);
      if (d[3] === 'n') {
        var L = ws.getColumn(k + 1).letter;
        var sum = 0;
        for (var q = 2; q <= n + 1; q++) sum += Number(ws.getCell(q, k + 1).value) || 0;
        // hasil ikut disimpan supaya angka tampil juga di Protected View
        cell.value = { formula: 'SUM(' + L + '2:' + L + (n + 1) + ')', result: sum };
      } else if (k === 1) cell.value = 'TOTAL';
      styleCell(cell, { bold: true, fmt: '#,##0' });
    });
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: defs.length } };
    return toBlob(await wb.xlsx.writeBuffer());
  }

  CAG.excel = { load: load, exportOrder: exportOrder, exportRekap: exportRekap };
})();
