from PIL import Image, ImageDraw, ImageFont

W, H = 320, 480
BG = (13, 17, 23)        # Fundo escuro estilo terminal
BAR_TOP = (22, 27, 34)   # Barra superior da janela
BORDER = (48, 54, 61)    # Bordas sutis
GREEN = (80, 250, 123)
CYAN = (139, 233, 253)
YELLOW = (241, 250, 140)
RED = (255, 85, 85)
DIM = (110, 118, 129)

img = Image.new("RGB", (W, H), BG)
draw = ImageDraw.Draw(img)

# Barra de título da janela (estilo terminal Linux)
draw.rectangle([0, 0, W, 28], fill=BAR_TOP)
draw.line([0, 28, W, 28], fill=BORDER, width=1)
draw.ellipse([10, 9, 20, 19], fill=RED)
draw.ellipse([26, 9, 36, 19], fill=YELLOW)
draw.ellipse([42, 9, 52, 19], fill=GREEN)

# Moldura externa sutil
draw.rectangle([0, 0, W - 1, H - 1], outline=BORDER, width=1)

# Linhas divisórias entre blocos (CPU / GPU / MEM / DISK / FOOTER)
for y in (62, 152, 242, 332, 434):
    draw.line([12, y, W - 12, y], fill=BORDER, width=1)

# Colchetes estilo barra do htop [          ]
for y in (100, 190, 280):
    draw.rectangle([62, y, 210, y + 14], outline=DIM, width=1)

img.save("background.png")
print("background.png gerado em 320x480.")