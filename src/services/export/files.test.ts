import { buildReportHtml, buildWorkbook, escapeHtml, toCsv } from './files';

describe('toCsv', () => {
  it('starts with a byte-order mark and ends lines with CRLF', () => {
    expect(toCsv([['a', 'b'], ['c', 'd']])).toBe('\uFEFFa,b\r\nc,d\r\n');
  });

  it('quotes cells that contain commas, quotes or line breaks', () => {
    expect(toCsv([['x,y', 'say "hi"', 'two\nlines']])).toBe('\uFEFF"x,y","say ""hi""","two\nlines"\r\n');
  });

  it('neutralises text that a spreadsheet could run as a formula', () => {
    expect(toCsv([['=SUM(A1)', '+1', '-2', '@x', 'plain', 5]])).toBe('\uFEFF\'=SUM(A1),\'+1,\'-2,\'@x,plain,5\r\n');
  });

  it('leaves numbers alone, including negative ones', () => {
    expect(toCsv([[-12.5, 0]])).toBe('\uFEFF-12.5,0\r\n');
  });
});

describe('escapeHtml', () => {
  it('escapes markup and quote characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});

describe('buildReportHtml', () => {
  it('sets language and direction and escapes every piece of text', () => {
    const html = buildReportHtml({
      title: 'Report <b>',
      subtitle: '2026-12',
      lang: 'ar',
      dir: 'rtl',
      sections: [{ heading: 'Rows', headers: ['Name'], rows: [['<script>x</script>', 3]] }],
    });
    expect(html).toContain('<html lang="ar" dir="rtl">');
    expect(html).toContain('<title>Report &lt;b&gt;</title>');
    expect(html).toContain('<td>&lt;script&gt;x&lt;/script&gt;</td><td>3</td>');
    expect(html).not.toContain('<script>');
  });
});

describe('buildWorkbook', () => {
  it('produces a zip-based .xlsx file (starts with PK)', async () => {
    const bytes = await buildWorkbook([{ name: 'Summary', rows: [['a', 1]] }]);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
  });
});
