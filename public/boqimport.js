// Importing a bill of quantities into a quotation, from Excel (.xlsx), CSV or PDF. Everything happens in the browser (no library, no
// upload): the file is read, the table found (header row, sections, item lines, sub-totals), and the lines go into the quotation's own
// columns (section, description, unit, qty, rate) after the user has checked a preview. Pure functions, also run by the tests in Node.
//  - .xlsx: a ZIP of XML parts — read with the browser's DecompressionStream; sheets, shared strings, inline / formula strings;
//  - .csv: quotes, comma / semicolon / tab;
//  - .pdf: the text with its position on the page (content streams, fonts with ToUnicode maps or WinAnsi / Differences encodings,
//    object streams), put back into lines and columns. A scanned PDF (pictures only) has no text to read.
(function (root) {
  'use strict';
  const latin1 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; };
  const bytesOf = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
  async function inflate(u8, raw) {
    const ds = new DecompressionStream(raw ? 'deflate-raw' : 'deflate'), w = ds.writable.getWriter(); w.write(u8).catch(() => {}); w.close().catch(() => {});
    const out = [], rd = ds.readable.getReader(); let n = 0;
    try { for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; } } catch (e) { if (!n) throw e; }   // a truncated stream still gives its text
    const u = new Uint8Array(n); let o = 0; for (const c of out) { u.set(c, o); o += c.length; } return u;
  }
  const utf8 = u8 => new TextDecoder('utf-8').decode(u8);
  const xmlText = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&');

  // ---------- ZIP (central directory) ----------
  async function unzip(buf) {
    const u = new Uint8Array(buf), dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
    let e = -1; for (let i = u.length - 22; i >= Math.max(0, u.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('not a ZIP file');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = new Map();
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = utf8(u.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      files.set(name, async () => { const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = u.subarray(start, start + size);
        return method === 0 ? data : method === 8 ? inflate(data, true) : Promise.reject(new Error('unsupported ZIP compression')); });
    }
    return files;
  }

  // ---------- Excel (.xlsx) → [{ name, rows: [[text]] }] ----------
  const colIndex = ref => { let n = 0; for (const ch of String(ref).replace(/\d+$/, '').toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const tText = x => [...x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => xmlText(m[1])).join('');
  async function readXlsx(buf) {
    const z = await unzip(buf), part = async n => { const f = z.get(n); return f ? utf8(await f()) : null; };
    const wb = await part('xl/workbook.xml'); if (!wb) throw new Error('not an Excel workbook (.xlsx)');
    const rels = (await part('xl/_rels/workbook.xml.rels')) || '', target = {};
    for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = /\bId="([^"]+)"/.exec(m[0]), t = /\bTarget="([^"]+)"/.exec(m[0]); if (id && t) target[id[1]] = t[1].replace(/^\/?xl\//, '').replace(/^\//, ''); }
    const ss = await part('xl/sharedStrings.xml'), strings = ss ? [...ss.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => tText(m[1])) : [];
    const sheets = [];
    for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
      const name = xmlText((/\bname="([^"]*)"/.exec(m[0]) || [])[1] || 'Sheet'), rid = (/\br:id="([^"]+)"/.exec(m[0]) || /\bid="([^"]+)"/.exec(m[0]) || [])[1];
      const xml = await part('xl/' + (target[rid] || '')); if (!xml) continue;
      const rows = [];
      for (const r of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
        const rn = +((/\br="(\d+)"/.exec(r[1]) || [])[1] || rows.length + 1), cells = [];
        for (const c of (r[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const a = c[1], body = c[2] || '', t = (/\bt="([^"]+)"/.exec(a) || [])[1], ref = (/\br="([A-Z]+\d*)"/i.exec(a) || [])[1];
          const v = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1];
          let val = t === 's' ? strings[+v] : t === 'inlineStr' ? tText(body) : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : t === 'e' ? '' : v != null ? xmlText(v) : '';
          cells[ref ? colIndex(ref) : cells.length] = val == null ? '' : String(val);
        }
        rows[rn - 1] = Array.from(cells, x => x == null ? '' : x);
      }
      sheets.push({ name, rows: Array.from(rows, x => x || []) });
    }
    return sheets;
  }

  // ---------- CSV ----------
  function readCsv(text) {
    text = String(text).replace(/^﻿/, ''); const first = text.split(/\r?\n/)[0] || '';
    const d = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0], rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true; else if (ch === d) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // ---------- PDF: text with positions ----------
  // tokenizer for PDF objects and content streams (on a latin1 string of the bytes)
  function lexer(s, i = 0) {
    const ws = c => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0, delim = c => '()<>[]{}/%'.includes(String.fromCharCode(c));
    return {
      get pos() { return i; }, set pos(v) { i = v; },
      next() {
        for (;;) { while (i < s.length && ws(s.charCodeAt(i))) i++; if (s[i] === '%') { while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++; continue; } break; }
        if (i >= s.length) return null;
        const c = s[i];
        if (c === '(') { let depth = 1, out = ''; i++; while (i < s.length && depth) { let ch = s[i++];
          if (ch === '\\') { const n = s[i++]; if (n >= '0' && n <= '7') { let o = n; while (o.length < 3 && s[i] >= '0' && s[i] <= '7') o += s[i++]; out += String.fromCharCode(parseInt(o, 8) & 255); }
            else if (n === '\r') { if (s[i] === '\n') i++; } else if (n !== '\n') out += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[n] ?? n; continue; }
          if (ch === '(') depth++; else if (ch === ')' && !--depth) break; out += ch; } return { t: 'str', v: out }; }
        if (c === '<' && s[i + 1] === '<') { i += 2; return { t: '<<' }; }
        if (c === '>' && s[i + 1] === '>') { i += 2; return { t: '>>' }; }
        if (c === '<') { const j = s.indexOf('>', i); let h = s.slice(i + 1, j).replace(/\s+/g, ''); i = j + 1; if (h.length % 2) h += '0'; let out = ''; for (let k = 0; k < h.length; k += 2) out += String.fromCharCode(parseInt(h.substr(k, 2), 16)); return { t: 'str', v: out, hex: true }; }
        if (c === '[' || c === ']' || c === '{' || c === '}') { i++; return { t: c }; }
        if (c === '/') { let j = i + 1; while (j < s.length && !ws(s.charCodeAt(j)) && !delim(s.charCodeAt(j))) j++; const v = s.slice(i + 1, j).replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); i = j; return { t: 'name', v }; }
        let j = i; while (j < s.length && !ws(s.charCodeAt(j)) && !delim(s.charCodeAt(j))) j++; if (j === i) j++;
        const w = s.slice(i, j); i = j; return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(w) ? { t: 'num', v: +w } : { t: 'kw', v: w };
      },
    };
  }
  // a PDF value: numbers, names ("/Name" → { name }), strings, arrays, dictionaries, references ({ ref })
  function value(L, tok = L.next()) {
    if (!tok) return null;
    if (tok.t === '<<') { const d = {}; for (;;) { const k = L.next(); if (!k || k.t === '>>') break; if (k.t === 'name') d[k.v] = value(L); } return d; }
    if (tok.t === '[') { const a = []; for (;;) { const x = L.next(); if (!x || x.t === ']') break; a.push(value(L, x)); } return a; }
    if (tok.t === 'num') { const p = L.pos, t2 = L.next(), t3 = t2 && t2.t === 'num' ? L.next() : null; if (t3 && t3.t === 'kw' && t3.v === 'R') return { ref: tok.v }; L.pos = p; return tok.v; }
    if (tok.t === 'name') return { name: tok.v };
    if (tok.t === 'str') return { str: tok.v };
    if (tok.t === 'kw') return tok.v === 'true' ? true : tok.v === 'false' ? false : null;
    return null;
  }
  async function pdfObjects(u8) {
    const s = latin1(u8), objs = new Map();
    for (const m of s.matchAll(/(\d+)\s+(\d+)\s+obj\b/g)) {
      const L = lexer(s, m.index + m[0].length), v = value(L), after = s.slice(L.pos, L.pos + 20), st = /^\s*stream\r?\n/.exec(after);
      let stream = null;
      if (st) { const start = L.pos + st[0].length, len = typeof v.Length === 'number' ? v.Length : -1;
        const end = len >= 0 && /^\s*endstream/.test(s.slice(start + len, start + len + 20)) ? start + len : s.indexOf('endstream', start);
        stream = u8.subarray(start, end < 0 ? s.length : end); }
      objs.set(+m[1], { v, stream });                                   // a later definition (incremental update) replaces an earlier one
    }
    // objects packed in object streams (PDF 1.5+)
    for (const [, o] of [...objs]) if (o.v && o.v.Type && o.v.Type.name === 'ObjStm' && o.stream) {
      try { const d = latin1(await decode(o)), L = lexer(d), n = o.v.N | 0, hdr = []; for (let k = 0; k < n; k++) hdr.push([L.next().v, L.next().v]);
        for (const [num, off] of hdr) if (!objs.has(num) || !objs.get(num).fromStm) { const L2 = lexer(d, (o.v.First | 0) + off); objs.set(num, { v: value(L2), stream: null, fromStm: true }); } } catch { /* unreadable object stream */ }
    }
    return objs;
  }
  async function decode(o) {
    const f = o.v.Filter, fs = !f ? [] : Array.isArray(f) ? f.map(x => x.name) : [f.name]; let d = o.stream;
    for (const x of fs) { if (x === 'FlateDecode') d = await inflate(d, false); else if (x === 'ASCII85Decode') d = a85(d); else if (x === 'ASCIIHexDecode') d = bytesOf(latin1(d).replace(/[^0-9a-f]/gi, '').replace(/(..)/g, (_, h) => String.fromCharCode(parseInt(h, 16)))); else throw new Error('unsupported PDF filter ' + x); }
    return d;
  }
  // ASCII85 (base-85, "<~ … ~>"): used by some PDF writers (e.g. ReportLab) before Flate
  function a85(u8) {
    const s = latin1(u8).replace(/^\s*<~/, '').replace(/~>[\s\S]*$/, '').replace(/\s+/g, ''), out = []; let grp = [];
    for (const ch of s) {
      if (ch === 'z' && !grp.length) { out.push(0, 0, 0, 0); continue; }
      grp.push(ch.charCodeAt(0) - 33);
      if (grp.length === 5) { let v = 0; for (const g of grp) v = v * 85 + g; out.push(v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255); grp = []; }
    }
    if (grp.length) { const n = grp.length; while (grp.length < 5) grp.push(84); let v = 0; for (const g of grp) v = v * 85 + g; out.push(...[v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255].slice(0, n - 1)); }
    return Uint8Array.from(out);
  }
  const WINANSI = { 128: '€', 130: '‚', 131: 'ƒ', 132: '„', 133: '…', 134: '†', 135: '‡', 136: 'ˆ', 137: '‰', 138: 'Š', 139: '‹', 140: 'Œ', 142: 'Ž', 145: '‘', 146: '’', 147: '“', 148: '”', 149: '•', 150: '–', 151: '—', 152: '˜', 153: '™', 154: 'š', 155: '›', 156: 'œ', 158: 'ž', 159: 'Ÿ' };
  const GLYPH = { space: ' ', period: '.', comma: ',', colon: ':', semicolon: ';', hyphen: '-', minus: '-', slash: '/', backslash: '\\', parenleft: '(', parenright: ')', percent: '%', ampersand: '&', quotesingle: "'", quotedbl: '"', quoteright: '’', quoteleft: '‘',
    endash: '–', emdash: '—', plus: '+', equal: '=', numbersign: '#', dollar: '$', at: '@', bracketleft: '[', bracketright: ']', underscore: '_', asterisk: '*', exclam: '!', question: '?', less: '<', greater: '>', bullet: '•', degree: '°', multiply: '×', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' };
  const glyphChar = n => GLYPH[n] ?? (/^[A-Za-z]$/.test(n) ? n : /^uni([0-9A-F]{4})/i.test(n) ? String.fromCharCode(parseInt(n.slice(3, 7), 16)) : '');
  function cmapOf(text) {
    const m = new Map(); let len = 1; const hex = h => h.replace(/[<>\s]/g, ''), u16 = h => { let out = ''; for (let k = 0; k + 4 <= h.length; k += 4) out += String.fromCharCode(parseInt(h.substr(k, 4), 16)); return out; };
    const cs = /<([0-9a-f]+)>\s*<[0-9a-f]+>/i.exec((/begincodespacerange([\s\S]*?)endcodespacerange/.exec(text) || [])[1] || ''); if (cs) len = Math.max(1, cs[1].length / 2);
    for (const b of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const x of b[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]*)>/gi)) { m.set(parseInt(x[1], 16), u16(hex(x[2]))); len = Math.max(len, x[1].length / 2 | 0); }
    for (const b of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const x of b[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(<[0-9a-f]*>|\[[^\]]*\])/gi)) {
      const lo = parseInt(x[1], 16), hi = parseInt(x[2], 16);
      if (x[3][0] === '[') [...x[3].matchAll(/<([0-9a-f]*)>/gi)].forEach((d, k) => m.set(lo + k, u16(d[1])));
      else { const d = hex(x[3]); for (let c = lo; c <= hi && c - lo < 65536; c++) { const last = parseInt(d.slice(-4), 16) + (c - lo); m.set(c, u16(d.slice(0, -4)) + String.fromCharCode(last)); } }
    }
    return { map: m, len };
  }
  async function fontOf(get, ref) {
    const f = get(ref); if (!f) return { decode: s => s, width: () => 500 };
    let cmap = null; if (f.ToUnicode) { const o = getObj(get, f.ToUnicode); if (o && o.stream) { try { cmap = cmapOf(latin1(await decode(o))); } catch { cmap = null; } } }
    const type0 = f.Subtype && f.Subtype.name === 'Type0', len = type0 ? 2 : cmap ? cmap.len : 1;
    let enc = {}; const e = get(f.Encoding);
    if (!type0) { for (let c = 160; c < 256; c++) enc[c] = String.fromCharCode(c); Object.assign(enc, WINANSI);
      const diffs = e && e.Differences; if (Array.isArray(diffs)) { let c = 0; for (const x of diffs) { if (typeof x === 'number') c = x; else if (x && x.name) enc[c++] = glyphChar(x.name); } } }
    // widths (thousandths of the font size) to know where a run of text ends
    const W = {}; let dw = 1000;
    if (type0) { const df = get((get(f.DescendantFonts) || [])[0]) || {}; if (typeof df.DW === 'number') dw = df.DW; const w = get(df.W) || [];
      for (let k = 0; k < w.length;) { const a = w[k], b = get(w[k + 1]); if (Array.isArray(b)) { b.forEach((x, j) => { W[a + j] = get(x); }); k += 2; } else { for (let c = a; c <= b; c++) W[c] = get(w[k + 2]); k += 3; } } }
    else { const fc = f.FirstChar | 0, ws = get(f.Widths) || []; ws.forEach((x, j) => { W[fc + j] = get(x); }); dw = 500; }
    const codes = s => { const out = []; for (let k = 0; k + len <= s.length; k += len) { let c = 0; for (let j = 0; j < len; j++) c = c * 256 + s.charCodeAt(k + j); out.push(c); } return out; };
    return { codes, decode: c => cmap && cmap.map.has(c) ? cmap.map.get(c) : type0 ? '' : enc[c] ?? (c >= 32 && c < 127 ? String.fromCharCode(c) : ''), width: c => W[c] ?? dw };
  }
  const getObj = (get, ref) => ref && ref.ref != null ? get.raw(ref.ref) : null;
  const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
  // → [{ page, x, x2, y, size, text }] (y upwards, as in PDF)
  async function pdfText(buf) {
    const u8 = new Uint8Array(buf); if (latin1(u8.subarray(0, 1024)).indexOf('%PDF') < 0) throw new Error('not a PDF file');
    const objs = await pdfObjects(u8), get = x => x && x.ref != null ? (objs.get(x.ref) || {}).v : x; get.raw = n => objs.get(n);
    const cat = [...objs.values()].find(o => o.v && o.v.Type && o.v.Type.name === 'Catalog'); if (!cat) throw new Error('no pages found in this PDF');
    const pages = [], walk = (n, inh, seen = new Set()) => { const d = get(n); if (!d || seen.has(d)) return; seen.add(d); const res = d.Resources || inh;
      if (d.Kids) for (const k of get(d.Kids) || []) walk(k, res, seen); else pages.push({ d, res: get(res) }); };
    walk(cat.v.Pages, null);
    const items = [];
    for (const [pi, pg] of pages.entries()) {
      const fonts = {}, fdict = get(pg.res && pg.res.Font) || {};
      for (const [k, r] of Object.entries(fdict)) fonts[k] = await fontOf(get, r);
      const c0 = pg.d.Contents, cs = Array.isArray(c0) ? c0 : c0 && c0.ref != null && Array.isArray(get(c0)) ? get(c0) : c0 ? [c0] : []; let data = '';   // a stream, an array of streams, or a reference to such an array
      for (const r of cs) { const o = getObj(get, r); if (o && o.stream) { try { data += latin1(await decode(o)) + '\n'; } catch { /* unreadable stream */ } } }
      const L = lexer(data), stack = []; let ops = [], ctm = [1, 0, 0, 1, 0, 0], tm = [1, 0, 0, 1, 0, 0], lm = tm, font = null, fs = 10, tl = 0, tc = 0, tw = 0, th = 1, rise = 0;
      const show = str => {
        if (!font) return; const t = mul(mul([fs * th, 0, 0, fs, 0, rise], tm), ctm), size = Math.hypot(t[2], t[3]) || fs;
        let text = '', adv = 0; for (const c of font.codes(str)) { text += font.decode(c); adv += (font.width(c) / 1000 * fs + tc + (c === 32 ? tw : 0)) * th; }
        const x = t[4], x2 = mul([1, 0, 0, 1, adv, 0], mul(tm, ctm))[4];
        if (text.trim()) items.push({ page: pi, x: Math.min(x, x2), x2: Math.max(x, x2), y: t[5], size, text });
        tm = mul([1, 0, 0, 1, adv, 0], tm);
      };
      for (let tok = L.next(); tok; tok = L.next()) {
        if (tok.t !== 'kw') { ops.push(tok.t === '[' ? value(L, tok) : tok.t === '<<' ? value(L, tok) : tok); continue; }
        const o = ops, n = k => (o[k] && o[k].t === 'num' ? o[k].v : typeof o[k] === 'number' ? o[k] : 0); ops = [];
        switch (tok.v) {
          case 'q': stack.push(ctm); break; case 'Q': ctm = stack.pop() || [1, 0, 0, 1, 0, 0]; break;
          case 'cm': ctm = mul([n(0), n(1), n(2), n(3), n(4), n(5)], ctm); break;
          case 'BT': tm = lm = [1, 0, 0, 1, 0, 0]; break;
          case 'Tf': font = fonts[o[0] && o[0].v] || null; fs = n(1); break;
          case 'Tm': tm = lm = [n(0), n(1), n(2), n(3), n(4), n(5)]; break;
          case 'Td': tm = lm = mul([1, 0, 0, 1, n(0), n(1)], lm); break;
          case 'TD': tl = -n(1); tm = lm = mul([1, 0, 0, 1, n(0), n(1)], lm); break;
          case 'TL': tl = n(0); break; case 'Tc': tc = n(0); break; case 'Tw': tw = n(0); break; case 'Tz': th = n(0) / 100; break; case 'Ts': rise = n(0); break;
          case 'T*': tm = lm = mul([1, 0, 0, 1, 0, -tl], lm); break;
          case 'Tj': if (o[0] && o[0].t === 'str') show(o[0].v); break;
          case "'": tm = lm = mul([1, 0, 0, 1, 0, -tl], lm); if (o[0] && o[0].t === 'str') show(o[0].v); break;
          case '"': tw = n(0); tc = n(1); tm = lm = mul([1, 0, 0, 1, 0, -tl], lm); if (o[2] && o[2].t === 'str') show(o[2].v); break;
          case 'TJ': for (const x of Array.isArray(o[0]) ? o[0] : []) { if (x && x.str != null) show(x.str); else if (typeof x === 'number') tm = mul([1, 0, 0, 1, -x / 1000 * fs * th, 0], tm); } break;
          case 'BI': { const k = data.indexOf('EI', L.pos); L.pos = k < 0 ? data.length : k + 2; break; }   // inline image: skip its bytes
          default: break;
        }
      }
    }
    return items;
  }
  // Arabic in a PDF: some writers store it in display order (right to left glyph by glyph). The direction is decided for the whole
  // document from the text itself («ال» starts words, «ة / ى» end them, in reading order), then display-order text is put back in
  // reading order (Arabic runs reversed, numbers and Latin kept). Presentation forms become ordinary letters (NFKC).
  const AR = /[؀-ۿﭐ-﷿ﹰ-﻿]/, ARRUN = /[؀-ۿﭐ-﷿ﹰ-﻿]+|[^؀-ۿﭐ-﷿ﹰ-﻿\s]+|\s+/g;
  const flip = t => (t.match(ARRUN) || []).reverse().map(x => AR.test(x) ? [...x].reverse().join('') : x).join('');
  function arabicOrder(items) {
    let display = 0, reading = 0;
    for (const it of items) if (AR.test(it.text)) { it.text = it.text.normalize('NFKC');
      for (const w of it.text.split(/\s+/)) { if (w.length < 3 || !AR.test(w)) continue; if (/^ال/.test(w) || /[ةى]$/.test(w)) reading++; if (/لا$/.test(w) || /^[ةى]/.test(w)) display++; } }
    if (display > reading) for (const it of items) if (AR.test(it.text)) it.text = flip(it.text);
    return items;
  }
  // text of a group of pieces: Arabic right to left, others left to right; pieces touching each other (or letters written one by one)
  // are one word, a real gap is a space
  function bandText(its) {
    if (!its.length) return '';
    const ar = its.filter(i => AR.test(i.text)).length > its.length / 2, o = its.slice().sort((a, b) => ar ? b.x - a.x : a.x - b.x);
    let out = ''; o.forEach((it, k) => { const prev = o[k - 1], gap = prev ? (ar ? prev.x - it.x2 : it.x - prev.x2) : 0; out += (k && gap > Math.max(it.size, 4) * 0.12 ? ' ' : '') + it.text; });
    return out.replace(/\s+/g, ' ').trim();
  }
  // items of one line → groups of pieces close together, and the cells (text) they make
  function groupsOf(its) {
    const groups = [];
    for (const it of its.slice().sort((a, b) => a.x - b.x)) { const g = groups[groups.length - 1];
      if (g && it.x - g.x2 < Math.max(it.size, 4) * 0.9) { g.items.push(it); g.x2 = Math.max(g.x2, it.x2); } else groups.push({ x: it.x, x2: it.x2, items: [it] }); }
    return groups;
  }
  // the words of a group (pieces with no space between them): numbers are placed word by word, never glyph by glyph
  function wordsOf(its) {
    const ws = [];
    for (const it of its.slice().sort((a, b) => a.x - b.x)) { const w = ws[ws.length - 1];
      if (w && !/^\s/.test(it.text) && it.x - w.x2 <= Math.max(it.size, 4) * 0.12) { w.items.push(it); w.x2 = Math.max(w.x2, it.x2); } else ws.push({ x: it.x, x2: it.x2, items: [it] }); }
    return ws;
  }
  const joinItems = its => groupsOf(its).map(g => ({ x: g.x, x2: g.x2, text: bandText(g.items) })).filter(c => c.text);
  // the columns of a page: x ranges where the table rows have text, separated by empty vertical gaps (only lines with 3+ cells count:
  // a heading that runs across columns does not close a gap)
  function columnsOf(lines) {
    const iv = [];
    for (const l of lines) { const gs = groupsOf(l.items); if (gs.length < 3) continue;
      for (const g of gs) { if (g.items.some(it => /\d/.test(it.text))) for (const w of wordsOf(g.items)) iv.push([w.x, w.x2]); else iv.push([g.x, g.x2]); } }   // word by word where there are numbers, as when placing them
    iv.sort((a, b) => a[0] - b[0]); const seg = [];
    for (const [a, b] of iv) { const l = seg[seg.length - 1]; if (l && a <= l[1] + 1) l[1] = Math.max(l[1], b); else seg.push([a, b]); }
    return seg;
  }
  const CANON = ['ref', 'description', 'unit', 'qty', 'rate', 'amount'], CANON_LABEL = ['Ref', 'Description', 'Unit', 'Qty', 'Rate', 'Amount'];
  // text items → rows of cells. Lines are grouped by height on each page. Each page with its own header row gets its columns from it
  // (pages without one continue with the previous page's columns); every word goes to the column it overlaps most, BEFORE words are
  // joined, so numbers of two neighbouring columns are never run together. Rows come out in one order for every page:
  // Ref, Description, Unit, Qty, Rate, Amount (a first row names them). Without any header: the cells of each line as they are.
  function pdfTable(items) {
    arabicOrder(items);
    const byPage = new Map(); for (const it of items) { if (!byPage.has(it.page)) byPage.set(it.page, []); byPage.get(it.page).push(it); }
    const rows = [], loose = []; let bands = null, anyHeader = false;
    for (const [, list] of [...byPage].sort((a, b) => a[0] - b[0])) {
      list.sort((a, b) => b.y - a.y || a.x - b.x); const lines = [];
      for (const it of list) { const l = lines.find(z => Math.abs(z.y - it.y) <= Math.max(2, Math.min(z.size, it.size) * 0.45)); if (l) l.items.push(it); else lines.push({ y: it.y, size: it.size, items: [it] }); }
      lines.sort((a, b) => b.y - a.y);
      let hi = -1, best = null, hdrEnd = -1;
      lines.forEach((l, k) => { const cells = joinItems(l.items), h = headerOf(cells.map(c => c.text)); if (h.ok && (!best || h.hits > best.h.hits)) { best = { h, cells }; hi = k; } });
      if (best) {
        // columns from the gaps between the data rows under the header; the header's words are shared out to those columns (so two
        // header words close together still name two columns) and each column is named by its words. Header words over no column of
        // data (e.g. an empty "Rate" column of a BOQ sent for pricing) make a column of their own.
        anyHeader = true;
        // a header written over two or three lines ("Rate" / "Amount" above, "(Dhs)" under "Item  Description  Unit  Quantity"):
        // the text-only lines right above and below belong to it
        const textOnly = l => l && !l.items.some(it => /\d/.test(it.text)), near = (a, b) => Math.abs(a.y - b.y) <= Math.max(a.size, b.size) * 2.2;
        let top = hi, end = hi;
        const close = (a, b) => Math.abs(a.y - b.y) <= Math.min(a.size, b.size) * 1.6;   // within the header row's own height
        while (top > 0 && top > hi - 2 && textOnly(lines[top - 1]) && close(lines[top - 1], lines[hi]) && headerOf(joinItems(lines[top - 1].items).map(c => c.text)).hits >= 1) top--;   // "Rate  Amount" above
        const unitsLine = l => groupsOf(l.items).every(g => /^\(?\s*(?:dhs|aed|درهم|درهم إماراتي|%|nos?\.?|no\.)\s*\)?$/i.test(bandText(g.items)));   // "(Dhs)  (Dhs)"
        while (end < lines.length - 1 && end < hi + 2 && textOnly(lines[end + 1]) && near(lines[end + 1], lines[end]) && unitsLine(lines[end + 1])) end++;
        const headWords = lines.slice(top, end + 1).flatMap(l => l.items);
        const seg = columnsOf(lines.slice(end + 1)).map(([lo, hi2]) => ({ lo, hi: hi2, words: [] })), loose2 = [];
        // a header word goes to the column of data it overlaps most; one over no column (a left-aligned "Qty" over right-aligned
        // numbers sits in the gap before them) goes to the column whose gap holds its centre; words right of all data make their own column
        // (pieces of one word or phrase that overlap no column — "of Works" past the end of the descriptions — go with the piece of
        // the same phrase that does)
        const over = it => { let j = -1, bo = 0; seg.forEach((g, k) => { const o = Math.min(it.x2, g.hi) - Math.max(it.x, g.lo); if (o > bo) { bo = o; j = k; } }); return j; };
        // phrases over a column first; then a phrase over no column goes to the column whose gap it sits in, unless that column
        // already has its own header word over it (then it names an empty column of its own: "Rate" of a BOQ sent for pricing)
        const later = [];
        for (const grp of groupsOf(headWords)) {
          const js = grp.items.map(over);
          if (js.every(j => j < 0)) { later.push(grp); continue; }
          grp.items.forEach((it, n) => {
            let j = js[n];
            if (j < 0) { for (let d = 1; d < grp.items.length && j < 0; d++) j = js[n - d] >= 0 ? js[n - d] : js[n + d] >= 0 ? js[n + d] : -1; }   // nearest piece of the phrase over a column
            seg[j].words.push(it);
          });
        }
        for (const grp of later) {
          const c = (grp.x + grp.x2) / 2, j = seg.findIndex((g, k) => c > (k ? seg[k - 1].hi : -Infinity) && c <= g.hi);
          if (j >= 0 && !seg[j].words.length) seg[j].words.push(...grp.items); else loose2.push(...grp.items);
        }
        for (const g of groupsOf(loose2)) seg.push({ lo: g.x, hi: g.x2, words: g.items });
        seg.sort((a, b) => a.lo - b.lo);
        // a column of data with no header word over it is part of the named column on its left (one column can hold left-aligned
        // text such as "LS" and right-aligned numbers, with a gap between them)
        for (let k = seg.length - 1; k > 0; k--) if (!seg[k].words.length) { seg[k - 1].hi = Math.max(seg[k - 1].hi, seg[k].hi); seg.splice(k, 1); }
        if (seg.length > 1 && !seg[0].words.length) { seg[1].lo = seg[0].lo; seg.shift(); }
        hdrEnd = end;
        // a column's header words, line by line from the top ("Rate" then "(Dhs)"), never mixed letter by letter
        const headText = ws => { const ls = []; for (const w of ws.slice().sort((p, q) => q.y - p.y)) { const l = ls.find(z => Math.abs(z.y - w.y) <= Math.max(2, w.size * 0.45)); if (l) l.items.push(w); else ls.push({ y: w.y, items: [w] }); } return ls.map(l => bandText(l.items)).join(' '); };
        const names = headerOf(seg.map(g => headText(g.words)));
        bands = seg.map((g, j) => ({ lo: g.lo, hi: g.hi, key: Object.keys(names.cols).find(key => names.cols[key] === j) || null }));
        if (!names.ok) {                                              // the data did not give usable columns: the header words' own cells
          const hc = best.cells; bands = hc.map((c, k) => ({ lo: k ? (hc[k - 1].x2 + c.x) / 2 : -Infinity, hi: k < hc.length - 1 ? (c.x2 + hc[k + 1].x) / 2 : Infinity, key: Object.keys(best.h.cols).find(key => best.h.cols[key] === k) || null }));
        }
      }
      lines.forEach((l, k) => {
        loose.push(joinItems(l.items).map(c => c.text));
        if (!bands || (best && k <= hdrEnd)) return;                   // nothing above the header (title, address…) nor the header itself
        // a clear vertical gap before a line is kept as an empty row: a heading after an item is not the rest of its description
        const prev = lines[k - 1];
        if (prev && k - 1 > hdrEnd && prev.y - l.y > Math.max(prev.size, l.size) * 1.9) rows.push(['', '', '', '', '', '']);
        // a phrase of text only (a heading, a description, a unit) stays whole, in the column it overlaps most; words of a phrase with
        // numbers in it go one by one, so the numbers of neighbouring columns are never joined
        const per = bands.map(() => []), place = (x, x2) => { let bk = 0, bo = -Infinity; bands.forEach((b, j) => { const o = Math.min(x2, b.hi) - Math.max(x, b.lo); if (o > bo) { bo = o; bk = j; } }); return bk; };
        const gs = groupsOf(l.items), dj = bands.findIndex(b => b.key === 'description');
        const pj = gs.length === 1 ? place(gs[0].x, gs[0].x2) : -1;
        if (gs.length === 1 && !gs[0].items.some(it => /\d/.test(it.text)) && dj >= 0 && pj <= dj) per[dj].push(...gs[0].items);   // a line of one phrase (a heading): the description
        else if (gs.length === 1 && !gs[0].items.some(it => /\d/.test(it.text))) per[pj].push(...gs[0].items);   // a unit ("m" of m², under its raised 2) stays in its column
        else for (const g of gs) {
          if (g.items.some(it => /\d/.test(it.text))) for (const w of wordsOf(g.items)) per[place(w.x, w.x2)].push(...w.items);
          else per[place(g.x, g.x2)].push(...g.items);
        }
        const row = CANON.map(key => { const j = bands.findIndex(b => b.key === key); return j < 0 ? '' : bandText(per[j]); });
        const extra = bands.map((b, j) => b.key ? '' : bandText(per[j])).filter(Boolean).join(' ');   // a column the header did not name (e.g. remarks)
        if (extra && !row[1]) row[1] = extra;
        rows.push(row);
      });
    }
    return anyHeader ? [CANON_LABEL, ...rows] : loose;
  }
  // ---------- finding the bill of quantities in rows of cells ----------
  const KEYS = {                                                    // header words (English / Arabic) → column
    ref: /^(ref\.?|item\s*(no\.?)?|no\.?|s\.?\s*no\.?|sr\.?(\s*no)?|#|bill\s*ref|code|م|رقم|البند|رقم البند|المسلسل|ت)$/i,
    description: /desc|particular|description of works?|works?|activity|البيان|الوصف|بيان الأعمال|وصف الأعمال|الأعمال/i,
    unit: /^(unit|units|uom|u\/m|u\.o\.m\.?|unit of measure|الوحدة|وحدة|وحدة القياس)$/i,
    qty: /qty|quant|الكمية|الكميات|العدد/i,
    rate: /^(unit\s*)?(rate|price)|unit\s*(rate|price)|rate\s*\(|^price|السعر|سعر الوحدة|الفئة|فئة/i,
    amount: /amount|total|value|المبلغ|الإجمالي|الاجمالي|القيمة|المجموع/i,
  };
  const SKIP = /(\bvat\b|\bv\s?at\s+\d|inclusive\s+of\s+v|invoice\s+stage|ضريبة القيمة|sub[-\s]?total|grand\s*total|^total\b|\btotal\s*(carried|c\/f|to)|carried\s*(forward|to)|brought\s*forward|b\/f|c\/f|to\s+collection|المجموع|الإجمالي|الاجمالي|مجموع|يرحل|منقول|مرحل|إجمالي)/i;
  // a number as written in a BOQ: 1,250.50 · ١٬٢٥٠٫٥٠ · AED 300 · (12.5) — null when the cell is not a number
  function num(v) {
    let s = String(v == null ? '' : v).trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g, '.').replace(/٬/g, ',')
      .replace(/^(aed|dhs?|درهم)\.?\s*/i, '').replace(/\s*(aed|dhs?|درهم)\.?$/i, '').replace(/\s+/g, '');
    const neg = /^\(.*\)$/.test(s); s = s.replace(/^\((.*)\)$/, '$1');
    // a comma only as a thousands separator (1,250.50); "1.234,5" or "1,5" is not guessed (it could be either) — shown for checking
    if (s.includes(',')) { if (!/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return null; s = s.replace(/,/g, ''); }
    if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null; const n = +s; return Number.isFinite(n) ? (neg ? -n : n) : null;
  }

  const clean = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  function headerOf(row) {
    const cols = {}; let hits = 0;
    row.forEach((c, i) => { const t = clean(c); if (!t || t.length > 60) return; for (const k of ['ref', 'unit', 'qty', 'rate', 'description', 'amount']) if (cols[k] == null && KEYS[k].test(t)) {
      if (k === 'description' && /^item$/i.test(t)) continue; if (k === 'amount' && cols.rate == null && /rate|price|سعر/i.test(t)) continue; cols[k] = i; hits++; break; } });
    if (cols.ref == null) row.forEach((c, i) => { if (cols.ref == null && /^item$/i.test(clean(c)) && cols.description !== i) cols.ref = i; });
    return { cols, hits, ok: hits >= 2 && (cols.description != null || cols.qty != null) };
  }
  // the header row (within the first 60 rows): the one naming the most columns. Without one, the columns are guessed from the contents.
  function findHeader(rows) {
    let best = null;
    for (let i = 0; i < Math.min(rows.length, 60); i++) { const h = headerOf(rows[i] || []); if (h.ok && (!best || h.hits > best.hits)) best = { ...h, row: i }; }
    if (best) return best;
    const width = Math.max(0, ...rows.map(r => r.length)), stat = Array.from({ length: width }, () => ({ text: 0, len: 0, nums: 0 }));
    for (const r of rows) r.forEach((c, i) => { const t = clean(c); if (!t) return; if (num(t) != null) stat[i].nums++; else { stat[i].text++; stat[i].len += t.length; } });
    const cols = {}, byLen = stat.map((s, i) => [s.text ? s.len / s.text : 0, i]).sort((a, b) => b[0] - a[0]);
    if (byLen[0] && byLen[0][0] > 6) cols.description = byLen[0][1];
    const numeric = stat.map((s, i) => [s.nums, i]).filter(([n, i]) => n >= 2 && i > (cols.description ?? -1)).map(x => x[1]);
    [cols.qty, cols.rate, cols.amount] = numeric.length >= 3 ? numeric.slice(-3) : numeric.length === 2 ? [numeric[0], numeric[1], undefined] : [numeric[0], undefined, undefined];
    const unitCol = stat.findIndex((s, i) => i > (cols.description ?? -1) && i < (cols.qty ?? width) && s.text >= 2 && s.len / s.text <= 6); if (unitCol >= 0) cols.unit = unitCol;
    return { cols, hits: 0, ok: cols.description != null, row: -1, guessed: true };
  }
  const isHeading = t => { const letters = t.replace(/[^A-Za-z]/g, ''); return (letters.length >= 3 && letters === letters.toUpperCase()) || /:$/.test(t) || /^(bill|section|part|division|trade|القسم|الباب|الجزء|أعمال)\b/i.test(t); };
  // rows → lines for the quotation: { type: item | section | skip, ref, section, description, unit, qty, rate, amount, check }
  function classify(rows, cols, start) {
    const at = (r, k) => cols[k] == null ? '' : clean(r[cols[k]]), out = []; let section = '', last = null, brk = false;
    for (let i = start; i < rows.length; i++) {
      const r = rows[i] || []; if (!r.some(c => clean(c))) { brk = true; continue; }
      const gap = brk; brk = false;                                   // an empty row before this one
      const h = headerOf(r); if (h.ok && h.hits >= 3) continue;           // the header repeated on the next page
      const ref = at(r, 'ref'); let desc = at(r, 'description'), unit = at(r, 'unit'); const qtyT = at(r, 'qty'), rateT = at(r, 'rate'), amtT = at(r, 'amount');
      let qty = num(qtyT); const rate = num(rateT), amount = num(amtT);
      if (!desc) {                                                    // no description: the words found elsewhere on the row (a total's label often sits under Rate)
        const other = r.map(clean).filter((t, k) => t && ![cols.ref, cols.unit].includes(k) && num(t) == null && !(k === cols.qty && /^[a-z.\s]{1,8}$/i.test(t))); desc = other.join(' ').replace(/\s+/g, ' ').trim();
      }
      if (qty == null && qtyT && /^[a-z.\s]{1,8}$|^[؀-ۿ\s]{1,10}$/i.test(qtyT)) { if (!unit) unit = qtyT; qty = 1; }   // "LS" / "مقطوعية" written in the qty column = one
      const tail = out[out.length - 1], follows = !gap && last && (tail === last || (tail && tail.why === 'continuation'));   // right after an item (or its continued lines)
      // a line with only a unit under an item: the rest of its unit ("m" under the raised "2" of m² in a PDF)
      if (!ref && unit && !desc && qty == null && rate == null && amount == null && follows) {
        last.unit = /^[23²³]$/.test(last.unit || '') ? unit + ({ '²': '2', '³': '3' }[last.unit] || last.unit) : last.unit || unit;
        out.push({ row: i, type: 'skip', why: 'continuation', description: unit }); continue;
      }
      if (/^page\s*\d|^page$|^صفحة/i.test(desc) && !ref && qty == null) { out.push({ row: i, type: 'skip', why: 'empty', description: desc }); continue; }
      if (SKIP.test(desc) || SKIP.test(ref) || (!desc && (amount != null || rate != null) && qty == null)) { out.push({ row: i, type: 'skip', why: 'total', description: desc || ref, amount }); continue; }
      // only an amount (no qty, no rate): a lump sum if it has a reference or a unit (qty 1 at that amount), otherwise a total
      if (qty == null && rate == null && amount != null) {
        if (ref || unit) { const it = { row: i, type: 'item', ref, section, description: desc, unit: unit || 'LS', qty: 1, rate: amount, amount, provisional: /provisional|احتياطي/i.test(section), check: 'lump sum: qty 1 × the amount' }; out.push(it); last = it; }
        else out.push({ row: i, type: 'skip', why: 'total', description: desc, amount });
        continue;
      }
      // an item: a quantity or a rate, or a reference with a unit ("Rate only" lines of a BOQ sent for pricing have no quantity);
      // a unit alone without a reference is not enough (a "3%" at the end of a note)
      if (desc && (qty != null || rate != null || (unit && ref))) {
        const it = { row: i, type: 'item', ref, section, description: desc, unit: /^[23²³]$/.test(unit) ? unit : unit, qty: qty ?? 0, rate: rate ?? 0, amount, provisional: /provisional|احتياطي/i.test(section) };
        if (qty != null && rate != null && amount != null && Math.abs(qty * rate - amount) > Math.max(1, Math.abs(amount) * 0.01)) it.check = 'qty × rate ≠ amount';
        if (qty == null) it.check = /rate\s*only|سعر\s*فقط/i.test(`${qtyT} ${rateT} ${amtT}`) ? 'rate only: no quantity' : 'no quantity';
        out.push(it); last = it; continue;
      }
      if (!desc) { out.push({ row: i, type: 'skip', why: 'empty', description: ref }); continue; }
      if (num(desc) != null) { out.push({ row: i, type: 'skip', why: 'number only', description: desc }); continue; }
      if (last && !ref && !isHeading(desc) && follows) { last.description += ' ' + desc; if (unit && !last.unit) last.unit = unit; out.push({ row: i, type: 'skip', why: 'continuation', description: desc }); continue; }
      const head = out.slice().reverse().find(o => o.why !== 'continuation');
      if (!gap && !ref && head && head.type === 'section' && tail && (tail === head || tail.why === 'continuation')) {   // a heading over two lines
        head.description = `${head.description} ${desc}`.slice(0, 120); section = head.description;
        out.push({ row: i, type: 'skip', why: 'continuation', description: desc }); continue;
      }
      section = desc.slice(0, 120);
      out.push({ row: i, type: 'section', ref, description: section }); last = null;
    }
    // text after the last item (notes, conditions, "Page 1 of 1") is not a section of the bill
    for (let k = out.length - 1; k >= 0 && out[k].type !== 'item'; k--) if (out[k].type === 'section') { out[k].type = 'skip'; out[k].why = 'note'; }
    return out;
  }
  // the whole file → { sheets: [{ name, rows }], kind }
  async function readFile(name, buf) {
    const ext = String(name).toLowerCase().split('.').pop(), u = new Uint8Array(buf);
    if (ext === 'xls') throw new Error('Old Excel files (.xls) cannot be read — open it in Excel and save it as .xlsx (or CSV)');
    if (ext === 'csv' || ext === 'txt') return { kind: 'csv', sheets: [{ name, rows: readCsv(utf8(u)) }] };
    if (ext === 'pdf' || latin1(u.subarray(0, 8)).startsWith('%PDF')) {
      const items = await pdfText(buf); if (!items.length) throw new Error('This PDF has no readable text (probably a scan) — use the Excel file of the BOQ, or type the lines');
      return { kind: 'pdf', sheets: [{ name, rows: pdfTable(items) }], warnings: items.some(i => AR.test(i.text)) ? ['arabic-pdf'] : [] };
    }
    if (ext === 'xlsx' || ext === 'xlsm' || (u[0] === 0x50 && u[1] === 0x4b)) return { kind: 'xlsx', sheets: await readXlsx(buf) };
    throw new Error('Unsupported file — use Excel (.xlsx), CSV or PDF');
  }
  // a sheet → { cols, header, lines } ready for the preview (cols may be changed by the user, then classify again)
  function analyse(rows, cols) { const h = findHeader(rows), c = cols || h.cols; return { cols: c, header: h.row, guessed: !!h.guessed, lines: classify(rows, c, h.row + 1) }; }

  // the lines to import, from the preview's row types (a row the user turned into a section heads the items after it)
  function toItems(lines) {
    const out = []; let section = '';
    for (const l of lines) { if (l.type === 'section') section = l.description; else if (l.type === 'item') out.push({ section, description: l.description, unit: l.unit || '', qty: +l.qty || 0, rate: +l.rate || 0, provisional: /provisional|احتياطي/i.test(section) || !!l.provisional }); }
    return out;
  }
  const api = { readFile, readXlsx, readCsv, pdfText, pdfTable, findHeader, classify, analyse, toItems, num, unzip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  window.boqImport = api;

  // ---------- the import window (preview, columns, row types) ----------
  const letter = i => { let s = ''; i++; while (i) { s = String.fromCharCode(65 + (i - 1) % 26) + s; i = Math.floor((i - 1) / 26); } return s; };
  const FIELDS = [['description', 'الوصف', 'Description'], ['unit', 'الوحدة', 'Unit'], ['qty', 'الكمية', 'Qty'], ['rate', 'السعر', 'Rate'], ['ref', 'رقم البند', 'Ref'], ['amount', 'المبلغ', 'Amount']];
  // resolves { mode: 'append' | 'replace', items: [{ section, description, unit, qty, rate, provisional }] } or null
  window.boqImportDialog = () => new Promise(resolve => {
    const m = document.createElement('div'); m.className = 'overlay scan-overlay'; document.body.appendChild(m);   // its own window above the quotation
    let file = null, sheet = 0, cols = null, lines = [], done = false;
    const finish = v => { if (done) return; done = true; m.remove(); resolve(v); };
    const fmt = n => (+n || 0).toLocaleString('en-US', { maximumFractionDigits: 3 });
    const draw = () => {
      const sh = file && file.sheets[sheet], width = sh ? Math.max(0, ...sh.rows.slice(0, 200).map(r => r.length)) : 0, hdr = sh && file.header >= 0 ? sh.rows[file.header] || [] : [];
      const items = api.toItems(lines), secs = lines.filter(l => l.type === 'section').length, total = items.filter(i => !i.provisional).reduce((s, i) => s + i.qty * i.rate, 0);
      m.innerHTML = `<div class="modal wide"><h2>${tr('استيراد جدول كميات (BOQ)', 'Import a bill of quantities (BOQ)')}</h2>
        <p class="muted">${tr('ملف Excel (.xlsx) أو CSV أو PDF. يُعرض الجدول هنا قبل الإضافة: تأكد من الأعمدة ونوع كل سطر، ثم «إضافة». ملف PDF المصوَّر (صورة) لا يمكن قراءته.', 'An Excel (.xlsx), CSV or PDF file. The table is shown here before anything is added: check the columns and the type of each line, then “Add”. A scanned PDF (a picture) cannot be read.')}</p>
        <div class="f"><input type="file" id="bqf" accept=".xlsx,.xlsm,.csv,.pdf,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></div>
        ${file && file.warnings.includes('arabic-pdf') ? `<p class="neg">${MK.warn}${tr('النص العربي في ملفات PDF قد لا يُقرأ بدقة (حسب البرنامج الذي أنشأ الملف). راجع الأسطر جيداً، والأفضل استخدام ملف Excel إن توفر.', 'Arabic text in PDF files may not be read accurately (it depends on the program that made the file). Check the lines carefully — the Excel file is better if you have it.')}</p>` : ''}
        ${file && file.sheets.length > 1 ? `<div class="f"><label>${tr('الورقة', 'Sheet')}</label><select id="bqsheet">${file.sheets.map((s, i) => `<option value="${i}" ${i === sheet ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>` : ''}
        ${sh ? `<div class="f2">${FIELDS.map(([k, ar, en]) => `<div class="f"><label>${tr(ar, en)}</label><select data-col="${k}"><option value="">—</option>${Array.from({ length: width }, (_, i) => `<option value="${i}" ${cols[k] === i ? 'selected' : ''}>${esc(letter(i) + (hdr[i] ? ' · ' + String(hdr[i]).slice(0, 30) : ''))}</option>`).join('')}</select></div>`).join('')}</div>
          ${file.guessed ? `<p class="muted">${MK.warn}${tr('لم يُعثر على سطر عناوين؛ الأعمدة مُقدّرة — تأكد منها.', 'No header row was found; the columns are a guess — check them.')}</p>` : ''}
          <p><b>${items.length}</b> ${tr('بند', 'line(s)')} · <b>${secs}</b> ${tr('قسم', 'section(s)')} · ${tr('الإجمالي', 'Total')} <b>${fmt(total)}</b></p>
          <div class="tw" style="max-height:46vh;overflow:auto"><table><thead><tr><th>${tr('النوع', 'Type')}</th><th>${tr('القسم / الوصف', 'Section / description')}</th><th>${tr('الوحدة', 'Unit')}</th><th class="n">${tr('الكمية', 'Qty')}</th><th class="n">${tr('السعر', 'Rate')}</th><th></th></tr></thead><tbody>
          ${lines.map((l, i) => `<tr class="${l.type === 'skip' ? 'muted' : ''}"><td><select data-type="${i}" style="width:auto">${[['item', 'بند', 'Line'], ['section', 'قسم', 'Section'], ['skip', 'تجاهل', 'Skip']].map(([v, ar, en]) => `<option value="${v}" ${l.type === v ? 'selected' : ''}>${tr(ar, en)}</option>`).join('')}</select></td>
            <td>${l.type === 'section' ? `<b>${esc(l.description)}</b>` : esc(l.description || '').replace(/\n/g, '<br>')}${l.why ? ` <span class="muted">(${esc({ total: tr('مجموع', 'total'), continuation: tr('تكملة الوصف', 'description continued'), empty: tr('فارغ', 'empty'), 'number only': tr('رقم فقط', 'number only') }[l.why] || l.why)})</span>` : ''}</td>
            <td>${l.type === 'item' ? esc(l.unit || '') : ''}</td><td class="n">${l.type === 'item' ? fmt(l.qty) : ''}</td><td class="n">${l.type === 'item' ? fmt(l.rate) : ''}</td><td>${l.check ? `<span class="neg" title="${esc(l.check)}">${MK.warn}</span>` : ''}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">${tr('لم تُعثر على أسطر', 'No lines found')}</td></tr>`}</tbody></table></div>
          <div class="f"><label class="scan-opt"><input type="radio" name="bqmode" value="append" checked> ${tr('إضافة بعد الأسطر الحالية', 'Add after the current lines')}</label> <label class="scan-opt"><input type="radio" name="bqmode" value="replace"> ${tr('استبدال الأسطر الحالية', 'Replace the current lines')}</label></div>` : ''}
        <p id="bqmsg" class="neg"></p>
        <div class="acts"><button class="btn" id="bqok" ${items.length ? '' : 'disabled'}>${tr('إضافة', 'Add')} ${items.length ? `(${items.length})` : ''}</button><button class="btn sec" id="bqcancel">${tr('إلغاء', 'Cancel')}</button></div></div>`;
      m.querySelector('#bqcancel').onclick = () => finish(null);
      m.querySelector('#bqf').onchange = async e => { const f = e.target.files[0]; if (!f) return; m.querySelector('#bqmsg').textContent = tr('جارٍ قراءة الملف…', 'Reading the file…');
        try { const r = await api.readFile(f.name, await f.arrayBuffer());
          // the sheet with the most item lines first
          let best = 0, bestN = -1; r.sheets.forEach((s, i) => { const n = api.analyse(s.rows).lines.filter(l => l.type === 'item').length; if (n > bestN) { bestN = n; best = i; } });
          file = { ...r, warnings: r.warnings || [] }; sheet = best; cols = null; analyseNow(); draw(); }
        catch (x) { m.querySelector('#bqmsg').textContent = x.message || String(x); } };
      const s = m.querySelector('#bqsheet'); if (s) s.onchange = () => { sheet = +s.value; cols = null; analyseNow(); draw(); };
      m.querySelectorAll('[data-col]').forEach(x => x.onchange = () => { cols = { ...cols, [x.dataset.col]: x.value === '' ? undefined : +x.value }; analyseNow(cols); draw(); });
      m.querySelectorAll('[data-type]').forEach(x => x.onchange = () => { const l = lines[+x.dataset.type]; l.type = x.value; if (x.value === 'item' && l.qty == null) { l.qty = 0; l.rate = 0; } draw(); });
      m.querySelector('#bqok').onclick = () => finish({ mode: (m.querySelector('[name=bqmode]:checked') || {}).value || 'append', items: api.toItems(lines) });
    };
    const analyseNow = c => { const a = api.analyse(file.sheets[sheet].rows, c); cols = a.cols; file.header = a.header; file.guessed = a.guessed && !c; lines = a.lines; };
    draw();
  });
})(typeof window !== 'undefined' ? window : globalThis);
