"""Produce known-answer text-layer PDFs. FriBidi and ReportLab are test-only."""
import ctypes as c
import json, pathlib, sys
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

lib = c.CDLL('libfribidi.so.0')
pdfmetrics.registerFont(TTFont('Test', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('Naskh', '/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf'))
def draw(doc,y,text):
    obj = doc.beginText(36,y)
    last = None
    for ch in text:
        face = next(f for f in ['Test','Naskh'] if pdfmetrics.getFont(f).face.charToGlyph.get(ord(ch)))
        if last != face:
            obj.setFont(face,14)
            last = face
        obj.textOut(ch)
    doc.drawText(obj)

def visual(text, rtl, unshaped=False):
    buf = c.c_uint32 * len(text)
    paint = buf()
    indices = (c.c_int * len(text))()
    base = c.c_uint32(0x111 if rtl else 0x110)
    assert lib.fribidi_log2vis(buf(*map(ord,text)), len(text), c.byref(base), paint, None, indices, None)
    if unshaped:
        return "".join(text[i] for i in indices)
    return ''.join(map(chr,paint)).replace('\ufeff','')  # unused lam-alef slot

samples = {
    'ar':['مرحبا بالعالم','السلام عليكم','مَرْحَبًا','رقم الطلب 12345','السعر ١٢٣٫٤٥ ريال','الفاتورة (ABC-123) 2026','سؤال؟','ملف PDF جديد','تاريخ 2026/04/18','المبلغ 1,234.50 دولار'],
    'he':['שלום עולם','שָׁלוֹם','עברית','בדיקה 12345','מחיר 12.50 שקלים','חשבונית (ABC-123) 2026','מה נשמע?','קובץ PDF חדש','תאריך 2026/04/18','סכום 1,234.50 דולר'],
    'fa':['سلام دنیا','کتاب فارسی','خوش آمدید','سفارش 12345','قیمت ۱۲۳٫۴۵ ریال','شماره (ABC-123) 2026','چطوری؟','فایل PDF جدید','تاریخ 2026/04/18','مبلغ 1,234.50 دلار'],
    'ur':['اردو زبان','السلام علیکم','خوش آمدید','آرڈر 12345','قیمت ۱۲۳٫۴۵ روپے','بل (ABC-123) 2026','آپ کیسے ہیں؟','فائل PDF نئی','تاریخ 2026/04/18','رقم 1,234.50 روپے']
}
root = pathlib.Path(sys.argv[1])
root.mkdir(parents=True,exist_ok=True)
cases = []
for lang, lines in samples.items():
    for order in ['logical','visual-rtl','visual-ltr']:
        name = f'{lang}-{order}.pdf'
        doc = Canvas(str(root/name),invariant=1)
        expected = []
        for i,line in enumerate(lines):
            if order=='visual-ltr': line = 'Item: '+line+' / END'
            expected.append(line)
            draw(doc,780-40*i,line if order=='logical' else visual(line,order=='visual-rtl'))
        doc.save()
        cases.append(dict(file=name,order=order,lines=expected))

# A different set of lines with unshaped visual ToUnicode output. Keep
# isolated from the shaped examples so evidence cannot leak across pages.
plain = {
    'ar':['مكتب البريد','متى يبدأ العمل؟','طلب ٣٤٥','قسم الدعم الفني','البريد test@example.org'],
    'he':['רחוב ראשי','איזו שעה?','הזמנה 345','מסמך חדש','דואר test@example.org'],
    'fa':['خانه جدید','ساعت چند است؟','درخواست ۳۴۵','گزارش ماهانه','ایمیل test@example.org'],
    'ur':['صبح بخیر','کیا حال ہے؟','درخواست ۳۴۵','نئی کتاب','ای میل test@example.org']
}
for lang,lines in plain.items():
    name = lang+'-unshaped.pdf'
    doc = Canvas(str(root/name),invariant=1)
    for i,line in enumerate(lines):
        draw(doc,780-40*i,visual(line,True,True))
    doc.save()
    cases.append(dict(file=name,order='visual-rtl',lines=lines))
# Single words without a question, final letter, contextual shape or
# second line to anchor a guess. Test both possible sources.
for lang,line in [('ar','كتاب'),('he','עברית'),('fa','ادبیات'),('ur','کتاب')]:
    for order in ['logical','visual-rtl']:
        name = f'{lang}-isolated-{order}.pdf'
        doc = Canvas(str(root/name),invariant=1)
        draw(doc,780,line if order=='logical' else visual(line,True,True))
        doc.save()
        cases.append(dict(file=name,order=order,lines=[line]))
(root/'truth.json').write_text(json.dumps(cases,ensure_ascii=False))
