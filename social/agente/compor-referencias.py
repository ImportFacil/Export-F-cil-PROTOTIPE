# Compõe as referências da galeria (dados/referencias.json) como peças de feed. Uso: python3 social/agente/compor-referencias.py
import json,re,io,subprocess,os,sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from collections import deque
os.chdir('/home/user/Export-F-cil-PROTOTIPE/social')
r=json.load(open('dados/referencias.json',encoding='utf-8'))
F=lambda w,s: ImageFont.truetype(f'/usr/share/fonts/opentype/inter/Inter-{w}.otf', s)
def hexrgb(h): return tuple(int(h[i:i+2],16) for i in (1,3,5))
def mix(c,t,p): return tuple(int(a*(1-p)+b*p) for a,b in zip(c,t))
MARCA={'modesto':{'cor':hexrgb('#a02226'),'handle':'@modestodistribuidora','icone':'painel/assets/img/modesto-icone.png','cta':'Peça na filial mais próxima'},
       'perimetral':{'cor':hexrgb('#ff914d'),'handle':'@perimetralseguranca','icone':'painel/assets/img/perimetral-icone.png','cta':'Peça um orçamento'}}
ROT={'cftv':'CFTV','alarme':'Alarmes','acesso':'Controle de acesso','automatizador':'Automatizadores','perimetro':'Proteção perimetral','cerca':'Cerca elétrica','institucional':'Modesto','rede':'Rede e informática'}
W,H=864,1080
FUNDO_BRANCO=True  # padrão: a foto original do produto, com o fundo branco, sobre um cartão branco na peça
FUNDO_CINZA=True   # padrão: todo o espaço da imagem em cinza claro (texto escuro, CTA na cor da marca) em vez da cor da marca
cache={}
def baixar(u):
    if u not in cache:
        d=subprocess.run(['curl','-sSL','--max-time','40','-A','Mozilla/5.0',u],capture_output=True).stdout
        cache[u]=Image.open(io.BytesIO(d)).convert('RGBA')
    return cache[u].copy()
def recortar(im):
    px=im.load(); w,h=im.size; vis=bytearray(w*h); q=deque()
    for x in range(w): q.append((x,0)); q.append((x,h-1))
    for y in range(h): q.append((0,y)); q.append((w-1,y))
    mask=Image.new('L',im.size,255); mp=mask.load()
    while q:
        x,y=q.popleft(); i=y*w+x
        if vis[i]: continue
        vis[i]=1; p=px[x,y]
        if p[3]<10 or (p[0]>228 and p[1]>228 and p[2]>228):
            mp[x,y]=0
            for nx,ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                if 0<=nx<w and 0<=ny<h and not vis[ny*w+nx]: q.append((nx,ny))
    mask=mask.filter(ImageFilter.GaussianBlur(1.2)); im.putalpha(mask); bb=mask.getbbox()
    return im.crop(bb) if bb else im
def fundo(cor):
    base=Image.new('RGB',(W,H)); d=ImageDraw.Draw(base)
    if FUNDO_CINZA: topo=(246,247,249); fim=(226,229,234)
    else: topo=mix(cor,(255,255,255),0.08); fim=mix(cor,(0,0,0),0.45)
    for y in range(H): d.line([(0,y),(W,y)],fill=mix(topo,fim,y/H))
    glow=Image.new('RGBA',(W,H),(0,0,0,0)); ImageDraw.Draw(glow).ellipse([W*0.25,H*0.12,W*1.05,H*0.72],fill=(255,255,255,46))
    return Image.alpha_composite(base.convert('RGBA'),glow.filter(ImageFilter.GaussianBlur(90)))
def quebrar(d,txt,font,maxw):
    linhas=[];atual=''
    for w in txt.split():
        t=(atual+' '+w).strip()
        if d.textlength(t,font=font)>maxw and atual: linhas.append(atual); atual=w
        else: atual=t
    if atual: linhas.append(atual)
    return linhas
def compor(conta,x,destino,limpa=False):
    m=MARCA[conta]; img=fundo(m['cor'])
    src=baixar(x['imagemOriginal'])
    if x['tipo']=='banner':
        src=src.convert('RGB'); retrato=src.size[1]>src.size[0]
        src.thumbnail((W-96,int(H*(0.50 if retrato else 0.58))))
        card=Image.new('RGBA',src.size,(0,0,0,0)); msk=Image.new('L',src.size,0); ImageDraw.Draw(msk).rounded_rectangle([0,0,src.size[0]-1,src.size[1]-1],28,fill=255)
        card.paste(src,(0,0)); card.putalpha(msk)
        sh=Image.new('RGBA',(src.size[0]+80,src.size[1]+80),(0,0,0,0)); ImageDraw.Draw(sh).rounded_rectangle([40,56,src.size[0]+40,src.size[1]+56],28,fill=(0,0,0,70)); sh=sh.filter(ImageFilter.GaussianBlur(22))
        px=(W-src.size[0])//2; py=int(H*(0.43 if retrato else 0.48))-src.size[1]//2
        img.alpha_composite(sh,(px-40,py-40)); img.alpha_composite(card,(px,py))
    elif FUNDO_BRANCO:
        # cartão branco com a foto original (aparada nas margens), sem recortar o fundo
        foto=src.convert('RGBA'); fundo_b=Image.new('RGBA',foto.size,(255,255,255,255)); fundo_b.alpha_composite(foto); foto=fundo_b.convert('RGB')
        # apara margens brancas usando o bbox do recorte
        px=src.convert('RGBA').load(); w0,h0=src.size
        mk=Image.new('L',src.size,0); mp=mk.load()
        for yy in range(h0):
            for xx in range(w0):
                p=px[xx,yy]
                if p[3]>10 and not (p[0]>228 and p[1]>228 and p[2]>228): mp[xx,yy]=255
        b=mk.getbbox() or (0,0,w0,h0); pad=int(0.06*max(w0,h0))
        foto=foto.crop((max(0,b[0]-pad),max(0,b[1]-pad),min(w0,b[2]+pad),min(h0,b[3]+pad)))
        cw,ch=int(W*0.80),int(H*0.46); foto.thumbnail((cw-48,ch-48))
        card=Image.new('RGBA',(cw,ch),(255,255,255,255)); card.paste(foto,((cw-foto.size[0])//2,(ch-foto.size[1])//2))
        msk=Image.new('L',(cw,ch),0); ImageDraw.Draw(msk).rounded_rectangle([0,0,cw-1,ch-1],32,fill=255); card.putalpha(msk)
        sh=Image.new('RGBA',(cw+80,ch+80),(0,0,0,0)); ImageDraw.Draw(sh).rounded_rectangle([40,56,cw+40,ch+56],32,fill=(0,0,0,70)); sh=sh.filter(ImageFilter.GaussianBlur(24))
        px_=(W-cw)//2; py_=int(H*0.46)-ch//2
        img.alpha_composite(sh,(px_-40,py_-40)); img.alpha_composite(card,(px_,py_))
    else:
        prod=recortar(src); prod.thumbnail((int(W*0.82),int(H*0.50)))
        sh=Image.new('RGBA',(prod.size[0]+160,120),(0,0,0,0)); ImageDraw.Draw(sh).ellipse([40,30,prod.size[0]+120,100],fill=(0,0,0,150)); sh=sh.filter(ImageFilter.GaussianBlur(28))
        px=(W-prod.size[0])//2; py=int(H*0.47)-prod.size[1]//2
        img.alpha_composite(sh,(px-80,py+prod.size[1]-70)); img.alpha_composite(prod,(px,py))
    if limpa:
        img.convert('RGB').resize((720,900),Image.LANCZOS).save(destino,'JPEG',quality=86,optimize=True); return
    if not FUNDO_CINZA:
        faixa=Image.new('RGBA',(W,H),(0,0,0,0)); fd=ImageDraw.Draw(faixa)
        for y in range(int(H*0.68),H): fd.line([(0,y),(W,y)],fill=(0,0,0,int(175*(max(0.0,(y-H*0.68)/(H*0.32)))**0.8)))
        img.alpha_composite(faixa)
    d=ImageDraw.Draw(img)
    cor_titulo=(31,41,55) if FUNDO_CINZA else (255,255,255); cor_handle=(75,85,99) if FUNDO_CINZA else (255,255,255)
    ft=F('Bold',52); linhas=quebrar(d,x['titulo'],ft,W-96)[:2]; y=H-96-len(linhas)*62-70
    for l in linhas: d.text((48,y),l,font=ft,fill=cor_titulo); y+=62
    ic=Image.open(m['icone']).convert('RGBA').resize((44,44)); img.alpha_composite(ic,(48,y+20)); d=ImageDraw.Draw(img)
    d.text((102,y+28),m['handle'],font=F('SemiBold',24),fill=cor_handle)
    f2=F('SemiBold',24); cta=m['cta']; tw=d.textlength(cta,font=f2)
    if FUNDO_CINZA: d.rounded_rectangle([W-48-tw-36,y+18,W-48,y+66],24,fill=m['cor']); d.text((W-48-tw-18,y+29),cta,font=f2,fill=(255,255,255))
    else: d.rounded_rectangle([W-48-tw-36,y+18,W-48,y+66],24,fill=(255,255,255)); d.text((W-48-tw-18,y+29),cta,font=f2,fill=mix(m['cor'],(0,0,0),0.25))
    img.convert('RGB').resize((720,900),Image.LANCZOS).save(destino,'JPEG',quality=86,optimize=True)
for conta in ['modesto','perimetral']:
    for x in r[conta]:
        compor(conta,x,x['imagem']); x['imagemLimpa']=x['imagem'].replace('.jpg','-limpa.jpg'); compor(conta,x,x['imagemLimpa'],limpa=True)
json.dump(r,open('dados/referencias.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
print('ok', sum(os.path.getsize('referencias/'+f) for f in os.listdir('referencias'))//1024,'KB', len(os.listdir('referencias')))
