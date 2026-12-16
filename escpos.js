/*
 * ESC/POS receipt builder for 80mm thermal printers.
 *
 * Why a bitmap: a thermal printer's built-in character set has no Arabic, so a
 * text command would print garbage. The receipt is drawn once on a canvas and
 * sent as a GS v 0 raster, which is what Arabic receipt printing does in
 * practice. The pixels the canvas draws are the pixels the printer burns.
 *
 * Shared by the Windows app and the web console: it takes a canvas (or any
 * ImageData-like source) and returns the exact bytes for the printer port.
 */
(function () {
  var WIDTH_DOTS = 576; // 80mm head at 203dpi

  function canvasToEscpos(canvas) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    var img = ctx.getImageData(0, 0, w, h).data;
    var widthBytes = Math.ceil(w / 8);
    var out = [];

    // ESC @ (init), ESC a 1 (center), GS v 0 0 (raster)
    out.push(0x1b, 0x40, 0x1b, 0x61, 0x01);
    out.push(0x1d, 0x76, 0x30, 0x00, widthBytes & 0xff, (widthBytes >> 8) & 0xff, h & 0xff, (h >> 8) & 0xff);

    for (var y = 0; y < h; y++) {
      for (var xb = 0; xb < widthBytes; xb++) {
        var byte = 0;
        for (var bit = 0; bit < 8; bit++) {
          var x = xb * 8 + bit;
          if (x >= w) continue;
          var i = (y * w + x) * 4;
          var r = img[i], g = img[i + 1], b = img[i + 2], a = img[i + 3];
          var luma = 0.299 * r + 0.587 * g + 0.114 * b;
          if (a > 40 && luma < 128) byte |= 0x80 >> bit;
        }
        out.push(byte);
      }
    }
    out.push(0x1b, 0x64, 0x03);          // feed 3 lines
    out.push(0x1d, 0x56, 0x42, 0x00);    // partial cut
    return new Uint8Array(out);
  }

  // Draws the same receipt layout the A5 template uses, at printer resolution.
  function drawReceipt(ctx, spec) {
    var y = 12, M = 16, W = WIDTH_DOTS;
    // Arabic needs the canvas to lay the text out right-to-left; without this the
    // currency and numbers come out mirrored on the printed paper.
    try { ctx.direction = 'rtl'; } catch (e) {}
    function line(txt, font, align, gap) {
      ctx.font = font;
      ctx.textAlign = align || 'right';
      ctx.fillStyle = '#000';
      var x = align === 'center' ? W / 2 : (align === 'left' ? M : W - M);
      ctx.fillText(txt, x, y + 26);
      y += gap || 34;
    }
    function rule(width) {
      ctx.fillRect(M, y, W - 2 * M, width || 1);
      y += 10;
    }
    line(spec.facility || 'Tatweer Gym', 'bold 30px sans-serif', 'center', 42);
    line(spec.type || '', '24px sans-serif', 'center', 38);
    rule(2);
    line('رقم: ' + (spec.code || '—'), '22px sans-serif', 'left');
    line('التاريخ: ' + (spec.date || ''), '22px sans-serif', 'left');
    if (spec.subject) line(spec.subject, '22px sans-serif', 'left');
    rule(1);
    (spec.lines || []).forEach(function (l) {
      ctx.font = '22px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#000';
      ctx.fillText(l.label, M, y + 24);
      ctx.textAlign = 'right';
      ctx.fillText(l.value, W - M, y + 24);
      y += 32;
    });
    rule(2);
    line('الإجمالي  ' + Number(spec.amount || 0).toLocaleString('en-US') + ' ج.م', 'bold 30px sans-serif', 'center', 44);
    if (spec.method) line('طريقة الدفع: ' + spec.method, '22px sans-serif', 'left');
    if (spec.qrPayload) line('QR: ' + spec.qrPayload, '18px sans-serif', 'center', 28);
    line(spec.footer || 'Tatweer SAS', '18px sans-serif', 'center', 28);
    return y;
  }

  // Convenience: build a canvas, draw the receipt, return the bytes.
  function buildReceiptBytes(spec) {
    var probe = document.createElement('canvas');
    probe.width = WIDTH_DOTS; probe.height = 1400;
    var pctx = probe.getContext('2d');
    pctx.fillStyle = '#fff'; pctx.fillRect(0, 0, probe.width, probe.height);
    pctx.fillStyle = '#000';
    var height = drawReceipt(pctx, spec) + 16;
    var canvas = document.createElement('canvas');
    canvas.width = WIDTH_DOTS; canvas.height = height;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawReceipt(ctx, spec);
    return { canvas: canvas, bytes: canvasToEscpos(canvas) };
  }

  window.EscPos = { buildReceiptBytes: buildReceiptBytes, canvasToEscpos: canvasToEscpos, WIDTH_DOTS: WIDTH_DOTS };
})();
