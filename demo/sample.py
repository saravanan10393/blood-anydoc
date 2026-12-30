"""Rebuild the public synthetic table sample with ReportLab."""
from reportlab.pdfgen.canvas import Canvas
from pathlib import Path
pdf=Canvas(str(Path(__file__).with_name('inventory.pdf')),invariant=1)
pdf.setTitle('Inventory by region')
pdf.setFont('Helvetica-Bold',22)
pdf.drawString(60,742,'Inventory by region')
pdf.setFont('Helvetica',14)
for i,row in enumerate([['','2025','2024','2023'],['North','320','275','260'],['West','140','',''],['East','190','170',''],['South','430','440','450'],['Central','105','98',''],['Islands','42','51','']]):
    t=pdf.beginText(); t.setFont("Helvetica",14)
    for j,value in enumerate(row):
        if value:t.setTextOrigin([60,210,320,430][j],690-34*i);t.textOut(value)
    pdf.drawText(t)
pdf.save()
