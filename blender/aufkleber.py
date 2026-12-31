"""Beschriftung des Buergerbusses als eine Textur mit Durchsicht (Pillow). aufkleber.py <ziel.png>"""
import sys
from PIL import Image,ImageDraw,ImageFont
F='/System/Library/Fonts/Supplemental/'; S=2
def f(n,g):
    for p in(F+n,'/System/Library/Fonts/Helvetica.ttc'):
        try: return ImageFont.truetype(p,g*S)
        except OSError: pass
A=Image.new('RGBA',(1024*S,512*S),(255,255,255,0)); d=ImageDraw.Draw(A); s=lambda *v:[x*S for x in v]
ROT,BLAU,HELL,GRAU=(206,28,30,255),(20,92,150,255),(120,170,215,255),(45,48,54,255)
def stadt(x,y,text,ber,klein):                                                 # Vogelschwinge, STADT WEHR, Untertitel
    d.arc(s(x+16,y,x+96,y+46),200,330,fill=ber[0],width=7*S); d.arc(s(x+30,y+14,x+92,y+52),190,300,fill=ber[1],width=5*S)
    d.text(s(x,y+46),'STADT',font=f('Arial.ttf',26),fill=text); d.text(s(x+22,y+72),'WEHR',font=f('Arial Bold.ttf',30),fill=ber[0])
    d.text(s(x+140,y+30),'Staatlich anerkannter Erholungsort',font=f('Arial Italic.ttf',19),fill=klein); d.text(s(x+140,y+58),'280 bis 900 m über dem Meer',font=f('Arial Italic.ttf',19),fill=klein)
# 0..1024 x 0..80: Zielanzeige
d.text(s(512,40),'BÜRGERBUS WEHR',font=f('Arial Bold.ttf',64),fill=(255,255,255,255),anchor='mm')
stadt(10,96,GRAU,(BLAU,HELL),GRAU)                                              # Seite: 0..512 x 90..210
stadt(530,96,(255,255,255,255),((255,255,255,255),(225,235,245,255)),(255,255,255,255))   # Haube: 520..1024 x 90..210
# Buergerbus-Zeichen: 0..260 x 220..400
p=[(14,366),(14,300),(34,262),(60,244),(226,244),(240,258),(240,366)]; d.line([(a*S,b*S) for a,b in p+p[:2]],fill=ROT,width=7*S,joint='curve')
d.text(s(136,276),'BÜRGER BUS',font=f('Arial Bold.ttf',25),fill=ROT,anchor='mm'); d.rectangle(s(30,294,240,350),fill=ROT); d.text(s(136,322),'WEHR',font=f('Arial Bold.ttf',46),fill=(255,255,255,255),anchor='mm')
for x in(66,190): d.ellipse(s(x-19,350,x+19,388),fill=ROT); d.ellipse(s(x-8,361,x+8,377),fill=(255,255,255,255))
d.text(s(290,262),'weitere Fahrer',font=f('Arial Bold Italic.ttf',34),fill=GRAU); d.text(s(320,304),'gesucht!',font=f('Arial Bold Italic.ttf',34),fill=GRAU)   # 280..540 x 250..350
d.rounded_rectangle(s(560,240,820,300),8*S,fill=(245,245,242,255),outline=(30,30,30,255),width=3*S); d.rectangle(s(564,244,586,296),fill=(20,60,160,255)); d.text(s(702,270),'BÜRGERBUS',font=f('Arial Bold.ttf',34),fill=(25,25,25,255),anchor='mm')   # Schild ohne echtes Kennzeichen
A.save(sys.argv[1],optimize=True)
