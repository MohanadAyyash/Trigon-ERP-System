# Makes boq-blank-pricing.pdf: a fake BOQ sent for pricing, laid out like a common consultant's appendix (fake data):
# title above the table, a header over three lines ("Rate"/"Amount" above, "(Dhs)" under), an empty Rate column, "-" in Amount,
# "Rate only" lines without a quantity, m² with a raised 2, headings over two lines, totals, then notes and "Page 1 of 1".
#     python3 tools/fixtures/boq/make-blank-boq.py
import os
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
out = os.path.join(os.path.dirname(__file__), 'boq-blank-pricing.pdf')
c = canvas.Canvas(out, pagesize=A4); W, H = A4
X = {'item': 95, 'desc': 120, 'unit': 330, 'qty': 400, 'rate': 440, 'amount': 520}
c.setFont('Helvetica-Bold', 10); c.drawCentredString(W / 2, H - 60, 'APPENDIX X'); c.drawCentredString(W / 2, H - 73, 'Bills of Quantities')
y = H - 100
c.setFont('Helvetica-Bold', 8)
c.drawCentredString(X['rate'] + 5, y + 5, 'Rate'); c.drawCentredString(X['amount'] - 10, y + 5, 'Amount')
c.drawCentredString(X['item'], y, 'Item'); c.drawCentredString(220, y, 'Description'); c.drawCentredString(X['unit'] + 5, y, 'Unit'); c.drawCentredString(380, y, 'Quantity')
c.drawCentredString(X['rate'] + 5, y - 5, '(Dhs)'); c.drawCentredString(X['amount'] - 10, y - 5, '(Dhs)')
y -= 28
def heading(a, b):
    global y
    c.setFont('Helvetica-Bold', 8); c.drawString(X['desc'], y, a); c.drawString(X['desc'], y - 11, b); y -= 34
def line(no, desc, unit, qty=None, amount='-', sup=None, desc2=None):
    global y
    c.setFont('Helvetica', 8); c.drawCentredString(X['item'], y, str(no)); c.drawString(X['desc'], y, desc)
    if sup: c.drawString(X['unit'], y - 6, unit); c.setFont('Helvetica', 5); c.drawString(X['unit'] + 7, y - 1, sup); c.setFont('Helvetica', 8)
    else: c.drawString(X['unit'], y, unit)
    if qty: c.drawRightString(X['qty'], y, qty)
    if amount == 'Rate only': c.setFont('Helvetica-Oblique', 8); c.drawRightString(X['amount'] + 10, y, amount); c.setFont('Helvetica', 8)
    elif amount: c.drawRightString(X['amount'] + 3, y, amount)
    if desc2: c.drawString(X['desc'], y - 11, desc2); y -= 11
    y -= 24
heading('Fencing Works (Including Posts &', 'Concrete Bases)')
line(1, 'Chain link fence - 2.0 m high', 'm', '1,250.00'); line(2, 'Gate - 4.0 m double leaf', 'nos', '3.00')
heading('Fencing Works (Posts by Main', 'Contractor)')
line(4, 'Chain link fence - 2.0 m high', 'm', amount='Rate only'); line(5, 'Gate - 4.0 m double leaf', 'nos', amount='Rate only')
heading('Paving Works (Including', 'Sand Bedding)')
line(7, 'Interlocking paving blocks thickness', 'm', '2,400.00', amount=None, sup='2', desc2='60mm')
y -= 10; c.setFont('Helvetica', 8); c.drawRightString(X['unit'] - 5, y, 'Sub Total'); c.drawRightString(X['amount'] + 3, y, '-'); y -= 11
c.drawRightString(X['unit'] - 5, y, 'Add VAT (5%)'); c.drawRightString(X['amount'] + 3, y, '-'); y -= 13
c.setFont('Helvetica-Bold', 8); c.drawString(90, y, 'Total Dirhams X Thousand X Hundred X only.'); c.drawRightString(X['amount'] + 3, y, '-'); y -= 30
c.drawString(X['desc'], y, 'Note:'); y -= 14
c.setFont('Helvetica-Oblique', 8); c.drawString(X['desc'], y, 'Wastage factor for free issue material shall not exceed 3%'); y -= 20
c.setFont('Helvetica', 8); c.drawString(X['desc'], y, 'The contractor shall provide the following free of charge:'); y -= 18
for t in ['1) Concrete for the post bases;', '2) Paving blocks;', '3) Survey and setting out.']: c.drawString(X['desc'], y, t); y -= 11
c.drawCentredString(W / 2, 40, 'Page 1 of 1')
c.save(); print(out)
