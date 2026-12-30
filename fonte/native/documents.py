"""Local document adapter. Invoked by the loopback Go service; no document upload to this process's external services."""
import sys, json, os, re, zipfile, shutil, pathlib, unicodedata, hashlib, wave, urllib.request
from pathlib import Path

def load(p): return json.loads(p.read_text(encoding='utf-8'))
def save(p, obj):
    q=p.with_suffix(p.suffix+'.tmp'); q.write_text(json.dumps(obj,ensure_ascii=False),encoding='utf-8'); os.replace(q,p)
def eligible(s): return any(c.isalpha() for c in s) and not re.fullmatch(r'\s*(?:https?://|www\.).*',s,re.S)
def xmlparse(data):
    from lxml import etree
    return etree.fromstring(data,parser=etree.XMLParser(resolve_entities=False,no_network=True,remove_blank_text=False))
def office_nodes(root,kind,name):
    ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main','a':'http://schemas.openxmlformats.org/drawingml/2006/main','s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    if kind=='docx': return root.xpath('.//w:t[not(ancestor::w:del)]|.//a:t',namespaces=ns)
    if name=='xl/sharedStrings.xml': return root.xpath('.//s:si//s:t[not(ancestor::s:rPh)]',namespaces=ns)
    if name.startswith('xl/worksheets/'): return root.xpath('.//s:c[not(s:f)]/s:is//s:t[not(ancestor::s:rPh)]',namespaces=ns)
    return []
def office_names(z,kind):
    if kind=='docx': return [n for n in z.namelist() if re.fullmatch(r'word/(?:document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml',n)]
    return [n for n in z.namelist() if n=='xl/sharedStrings.xml' or re.fullmatch(r'xl/worksheets/sheet\d+\.xml',n)]
def office_plan(src,kind):
    rows=[]
    with zipfile.ZipFile(src) as z:
        if sum(i.file_size for i in z.infolist())>1024**3: raise ValueError('Pacote Office expandido acima de 1 GB.')
        if any(i.flag_bits&1 for i in z.infolist()): raise ValueError('Arquivo protegido por senha.')
        for name in office_names(z,kind):
            for i,n in enumerate(office_nodes(xmlparse(z.read(name)),kind,name)):
                if n.text and eligible(n.text): rows.append({'id':str(len(rows)),'part':name,'index':i,'text':n.text})
    return rows

def pdf_rows(page):
    import pymupdf as f
    rows=[]
    for block in page.get_text('dict',flags=f.TEXTFLAGS_DICT & ~f.TEXT_PRESERVE_IMAGES)['blocks']:
        if block.get('type')!=0: continue
        lines=block['lines']; spans=[s for l in lines for s in l['spans'] if s['text'].strip()]
        if not spans: continue
        # A homogeneous paragraph can be translated in context; mixed formatting stays in separate spans.
        def style(s): return (s['font'],round(s['size'],1),s['flags'],s['color'])
        horizontal=all(abs(l['dir'][0]-1)<0.01 and abs(l['dir'][1])<0.01 for l in lines)
        homogeneous=horizontal and len(set(map(style,spans)))==1 and all(len(l['spans'])==1 for l in lines) and len(lines)<=12
        groups=[spans] if homogeneous else [[s] for l in lines if abs(l['dir'][0]-1)<0.01 and abs(l['dir'][1])<0.01 for s in l['spans']]
        for group in groups:
            s=group[0]; text=' '.join(x['text'].strip() for x in group) if len(group)>1 else s['text']
            # Do not translate pure mathematical notation or numeric fields.
            if not eligible(text) or re.search(r'[∑∫√≈≤≥∂∇]|\b(?:[A-Za-z]\s*=\s*\d)',text): continue
            r=f.Rect(group[0]['bbox'])
            for x in group[1:]: r|=f.Rect(x['bbox'])
            # Use exact span area for removal, and a bounded box for reflow.
            rows.append({'id':f'{page.number}:{len(rows)}','page':page.number,'text':text,'rect':list(r),'erase':[list(x['bbox']) for x in group], 'size':s['size'],'flags':s['flags'],'font':s['font'],'color':s['color'],'scan':False})
    return rows

def font_for(row):
    flags=row.get('flags',0); name=row.get('font','').lower(); bold=bool(flags&16) or 'bold' in name; italic=bool(flags&2) or 'italic' in name or 'oblique' in name
    if flags&8 or 'courier' in name or 'mono' in name: return ('cobi' if bold and italic else 'cobo' if bold else 'coit' if italic else 'cour')
    if flags&4 or 'times' in name or 'serif' in name: return ('tibi' if bold and italic else 'tibo' if bold else 'tiit' if italic else 'tiro')
    return 'hebi' if bold and italic else 'hebo' if bold else 'heit' if italic else 'helv'

def paint_page(page,rows,values):
    import pymupdf as f
    if not any(values.get(r['id']) and values[r['id']]!=r['text'] for r in rows): return []
    warnings=[]; prepared=[]; scratch=f.open(); test=scratch.new_page(width=page.cropbox.width,height=page.cropbox.height); font_cache={}
    try:
        for r in rows:
            text=values.get(r['id']); orig=r['text']
            if not text or text==orig: continue
            rect=f.Rect(r['rect']); rect&=f.Rect(0,0,page.cropbox.width,page.cropbox.height)
            if rect.is_empty: warnings.append('Área inválida: '+orig[:65]); continue
            color=tuple(((r['color']>>shift)&255)/255 for shift in (16,8,0)); font=font_for(r); size=max(3,float(r['size'])); chosen=None
            # Reuse an original embedded font only when all translated glyphs are available.
            original_name=r.get('font','').split('+')[-1]
            if original_name not in font_cache:
                font_cache[original_name]=None
                for font_info in page.get_fonts():
                    if font_info[3].split('+')[-1]!=original_name: continue
                    try:
                        _,_,_,buffer=page.parent.extract_font(font_info[0]); original=f.Font(fontbuffer=buffer)
                        font_cache[original_name]=(original,buffer,'Nexo'+str(font_info[0]));break
                    except Exception: pass
            candidate=font_cache[original_name]
            if candidate and all(c.isspace() or candidate[0].has_glyph(ord(c)) for c in text):
                try:
                    test.insert_font(fontname=candidate[2],fontbuffer=candidate[1]);page.insert_font(fontname=candidate[2],fontbuffer=candidate[1]);font=candidate[2]
                except Exception: pass
            # Grow only vertically by a tiny allowance, then shrink to fit in the original region.
            box=f.Rect(rect); box.y1=min(page.cropbox.height,box.y1+min(1.5,size*.12))
            for factor in (1,.95,.9,.85,.8,.75,.7,.65,.6,.55,.5):
                fs=max(3,size*factor)
                try:
                    shape=test.new_shape(); remaining=shape.insert_textbox(box,text,fontname=font,fontsize=fs,color=color,lineheight=1.05)
                    if remaining>=0: chosen=fs; break
                except Exception: break
            if chosen is None: warnings.append('Não coube; original mantido: '+orig[:65]); continue
            if chosen<size*.7: warnings.append('Fonte reduzida: '+orig[:65])
            prepared.append((r,box,text,font,color,chosen))
        for r,box,text,font,color,fs in prepared:
            for er in r['erase']:
                a=f.Rect(er); a.y0+=min(.35,a.height*.05); a.y1-=min(.35,a.height*.05)
                # For scans the text is baked into pixels, so cover only its OCR rectangle.
                if r.get('scan'): continue
                page.add_redact_annot(a,fill=False,cross_out=False)
        if any(not r.get('scan') for r,*_ in prepared): page.apply_redactions(images=0,graphics=0,text=0)
        for r,box,text,font,color,fs in prepared:
            if r.get('scan'): page.draw_rect(f.Rect(r['rect']),color=None,fill=(1,1,1),overlay=True)
            result=page.insert_textbox(box,text,fontname=font,fontsize=fs,color=color,lineheight=1.05,overlay=True)
            if result<0: raise ValueError('Falha ao redesenhar texto na página '+str(page.number+1))
    finally: scratch.close()
    return warnings

def init(d,kind):
    src=d/'original'; meta=d/'meta.json'
    if meta.exists(): return load(meta)
    if kind=='pdf':
        import pymupdf as f
        with f.open(src,filetype='pdf') as doc:
            if doc.needs_pass: raise ValueError('PDF protegido por senha.')
            if not 1<=len(doc)<=2000: raise ValueError('PDF deve ter de 1 a 2.000 páginas.')
            m={'kind':kind,'total':len(doc),'step':32 if len(doc)>64 else 8,'unit':'páginas','next':0,'warnings':0,'staged':len(doc)>64}
        if not m['staged']:
            with f.open(src,filetype='pdf') as doc:
                if doc.is_repaired: doc.save(d/'output.pdf')
                else: shutil.copyfile(src,d/'output.pdf')
    elif kind in ('docx','xlsx'):
        rows=office_plan(src,kind); save(d/'plan.json',rows); m={'kind':kind,'total':len(rows),'step':200,'unit':'trechos','next':0,'warnings':0}
    elif kind=='txt':
        raw=src.read_bytes(); text=raw.decode('utf-16' if raw.startswith((b'\xff\xfe',b'\xfe\xff')) else 'utf-8-sig',errors='replace'); pages=[text[i:i+4500] for i in range(0,len(text),4500)] or ['']; save(d/'reader.json',pages); m={'kind':kind,'total':len(pages),'step':1,'unit':'páginas','next':0,'warnings':0}
    else: raise ValueError('Formato não suportado.')
    save(meta,m); return m

def plan_range(m,start,doc=None,office=None):
    end=min(m['total'],start+m['step']); rows=[]; scans=[]; notices=[]
    if m['kind']=='pdf':
        for i in range(start,end):
            p=doc[i]; found=pdf_rows(p); rows.extend(found)
            if not found:
                raw=p.get_text().strip()
                if not raw and p.get_images(): scans.append({'page':i,'width':p.rect.width,'height':p.rect.height,'rotation':p.rotation})
                elif raw: notices.append(f'Página {i+1}: texto não elegível ou orientação não suportada.')
    else: rows=office[start:end]
    return {'start':start,'rows':rows,'scans':scans,'notices':notices,'end':end}

def plan(d,m,start):
    if m['kind']=='pdf':
        import pymupdf as f
        with f.open(d/'original',filetype='pdf') as doc: return plan_range(m,start,doc=doc)
    return plan_range(m,start,office=load(d/'plan.json'))

def plan_window(d,m,start):
    if start!=m['next'] or start>=m['total']: raise ValueError('Bloco fora da sequência.')
    # One Python startup, one document open, up to four independent checkpoints.
    count=4 if m['kind']!='pdf' or m.get('staged') else 2
    starts=range(start,min(m['total'],start+m['step']*count),m['step']); plans=[]; size=0
    def collect(doc=None,office=None):
        nonlocal size
        for offset in starts:
            p=plan_range(m,offset,doc,office); cost=sum(len(r['text'].encode('utf-8'))+160 for r in p['rows'])
            if plans and size+cost>4*1024*1024: break
            plans.append(p); size+=cost
    if m['kind']=='pdf':
        import pymupdf as f
        with f.open(d/'original',filetype='pdf') as doc: collect(doc=doc)
    else: collect(office=load(d/'plan.json'))
    save(d/'window-plan.json',plans)
    return {'plans':plans}

def apply_window(d,m,start,data):
    if start!=m['next']: return m
    plans=load(d/'window-plan.json'); blocks=data.get('blocks',[])
    if not blocks or len(blocks)>len(plans): raise ValueError('Janela inválida.')
    for p,b in zip(plans,blocks):
        if p['start']!=m['next'] or b.get('start')!=p['start']: raise ValueError('Bloco fora da sequência.')
        expected={r['id'] for r in p['rows']}|{r['id'] for r in b.get('ocr',[])}
        if not expected.issubset(b['values']): raise ValueError('Tradução de bloco incompleta.')
        m=apply(d,m,p['start'],b,p)
    (d/'window-plan.json').unlink(missing_ok=True)
    return m

def apply(d,m,start,data,p=None):
    if start!=m['next']: return m
    p=p if p is not None else plan(d,m,start); values=data['values']; warnings=list(p['notices'])+data.get('warnings',[])
    if m['kind']=='pdf' and m.get('staged'):
        save(d/f'part-{start}.json',{'values':values,'ocr':data.get('ocr',[])})
    elif m['kind']=='pdf':
        import pymupdf as f
        rows=p['rows']+data.get('ocr',[]); groups={}
        for r in rows: groups.setdefault(r['page'],[]).append(r)
        # Journal the old byte length. If an interruption occurs before the metadata is committed,
        # discard the uncommitted incremental revision and replay this block from the original.
        output=d/'output.pdf'; journal=d/'pdf-journal.json'
        if journal.exists():
            previous=load(journal)
            if previous['start']==start:
                with output.open('r+b') as stream: stream.truncate(previous['size'])
            journal.unlink()
        save(journal,{'start':start,'size':output.stat().st_size})
        with f.open(output) as doc:
            for index,rr in groups.items(): warnings.extend('Pág. '+str(index+1)+': '+w for w in paint_page(doc[index],rr,values))
            if groups and any(values.get(r['id'])!=r['text'] for r in rows if r['id'] in values): doc.saveIncr()
    else: save(d/f'part-{start}.json',values)
    if warnings:
        with (d/'warnings.txt').open('a',encoding='utf-8') as out: out.write('\n'.join(warnings)+'\n')
    m['warnings']+=len(warnings);m['next']=p['end'];save(d/'meta.json',m)
    if m['kind']=='pdf': (d/'pdf-journal.json').unlink(missing_ok=True)
    return m

def finish(d,m):
    if m['next']!=m['total']: raise ValueError('Ainda existem blocos pendentes.')
    kind=m['kind']; out=d/('output.'+kind)
    if kind=='pdf' and m.get('staged') and not m.get('rendered'):
        import pymupdf as f
        tmp=d/'output.tmp.pdf'; warnings=[]; save(d/'render-progress.json',{'done':0,'total':m['total']})
        # Translate checkpoints first; render the source once, avoiding hundreds of incremental PDF revisions.
        with f.open(d/'original',filetype='pdf') as doc:
            for start in range(0,m['total'],m['step']):
                data=load(d/f'part-{start}.json'); bypage={}
                for r in data['ocr']: bypage.setdefault(r['page'],[]).append(r)
                for index in range(start,min(m['total'],start+m['step'])):
                    rows=pdf_rows(doc[index])+bypage.get(index,[])
                    warnings.extend('Pág. '+str(index+1)+': '+w for w in paint_page(doc[index],rows,data['values']))
                save(d/'render-progress.json',{'done':min(m['total'],start+m['step']),'total':m['total']})
            doc.save(tmp,garbage=1,deflate=True)
        os.replace(tmp,out)
        if warnings:
            with (d/'warnings.txt').open('a',encoding='utf-8') as stream:stream.write('\n'.join(warnings)+'\n')
        m['warnings']+=len(warnings);m['rendered']=True;save(d/'meta.json',m)
    if kind in ('docx','xlsx'):
        from lxml import etree
        rows=load(d/'plan.json'); values={}
        for i in range(0,m['total'],m['step']): values.update(load(d/f'part-{i}.json'))
        parts={}
        for r in rows:
            value=values.get(r['id'],r['text'])
            if value!=r['text']: parts.setdefault(r['part'],[]).append((r['index'],value))
        tmp=d/'output.tmp'
        with zipfile.ZipFile(d/'original') as src,zipfile.ZipFile(tmp,'w') as dst:
            for info in src.infolist():
                b=src.read(info.filename)
                if info.filename in parts:
                    root=xmlparse(b); nodes=office_nodes(root,kind,info.filename)
                    for i,v in parts[info.filename]: nodes[i].text=v
                    b=etree.tostring(root,encoding='UTF-8',xml_declaration=True,standalone=True)
                dst.writestr(info,b)
        os.replace(tmp,out)
    return m

def reader(d,m,index,translated=False):
    kind=m['kind']; path=d/('output.'+kind) if translated else d/'original'
    if kind=='pdf':
        import pymupdf as f
        with f.open(path,filetype='pdf') as doc:
            index=max(0,min(index,len(doc)-1)); page=doc[index]
            # Use typographic geometry rather than treating every printed line as a paragraph.
            rows=[]; height=page.rect.height
            for block in page.get_text('dict',flags=f.TEXTFLAGS_DICT & ~f.TEXT_PRESERVE_IMAGES,sort=True)['blocks']:
                if block.get('type')!=0: continue
                for line in block.get('lines',[]):
                    spans=line.get('spans',[]); text=''.join(sp['text'] for sp in spans).strip()
                    if not text: continue
                    x0,y0,x1,y1=line['bbox']; size=max((sp['size'] for sp in spans),default=11)
                    # Folios may be Arabic or Roman, optionally surrounded by dashes or "page".
                    rows.append((x0,y0,x1,y1,size,text))
            from statistics import median
            body=median([r[4] for r in rows for _ in range(min(100,len(r[5])))]) if rows else 11
            paragraphs=[]; previous=None; prev_heading=False; starts_heading=False
            for x0,y0,x1,y1,size,text in rows:
                if (y0>height*.87 or y1<height*.12) and size<body*1.2 and re.fullmatch(r'\s*[-–—·]*\s*(?:(?:p(?:ág(?:ina)?)?\.?|page)\s*)?(?:\d{1,6}|[IVXLCDMivxlcdm]+|[Ⅰ-ⅿ]+)\s*[-–—·]*\s*',text,re.I): continue
                heading=(size>body*1.22 and len(text)<180) or bool(re.match(r'^(?:cap[ií]tulo|parte|livro|volume|chapter)\s+(?:[IVXLCDM]+|\d+)(?:\s*[:. –—-].*)?$',text,re.I))
                if previous is None: starts_heading=heading
                boundary=heading or prev_heading
                if previous:
                    px,py,px1,py1,ps,pt=previous
                    boundary=boundary or y0-py1>max(size,ps)*.65 or (x0-px>size*.65 and y0>py and not pt.endswith('-')) or y0<py-size
                if heading:
                    # Full stop gives natural title cadence without speaking punctuation.
                    if not re.search(r'[.!?…:;]$',text): text+='.'
                if not paragraphs or boundary: paragraphs.append(text)
                else: paragraphs[-1]+='\n'+text
                previous=(x0,y0,x1,y1,size,text);prev_heading=heading
            text='\n\n'.join(paragraphs)
            if starts_heading: text='\n\n'+text
            if prev_heading: text+='\n\n'
            return {'text':text,'page':index,'total':len(doc),'visual':True,'hasImages':bool(page.get_images())}
    if kind=='txt': pages=load(d/'reader.json')
    else:
        cache=d/('reader-v69-translated.json' if translated else 'reader-v69-original.json')
        if cache.exists(): pages=load(cache)
        else:
            if kind=='docx':
                ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
                with zipfile.ZipFile(path) as z:
                    root=xmlparse(z.read('word/document.xml'))
                    text='\n\n'.join(''.join(p.xpath('.//w:t[not(ancestor::w:del)]/text()',namespaces=ns)) for p in root.xpath('.//w:body//w:p',namespaces=ns))
            else:
                rows=office_plan(path,kind) if translated else load(d/'plan.json'); text='\n'.join(r['text'] for r in rows)
            pages=[]
            while len(text)>4500:
                cut=max(text.rfind(' ',0,4500),text.rfind('\n',0,4500))
                cut=cut+1 if cut>0 else 4500
                pages.append(text[:cut]);text=text[cut:]
            pages.append(text);save(cache,pages)
    return {'text':pages[min(index,len(pages)-1)],'page':min(index,len(pages)-1),'total':len(pages)}

def main():
    cmd=sys.argv[1]; d=Path(sys.argv[2]); req=json.load(sys.stdin) if cmd in ('apply','apply-window') else None
    if cmd=='init': result=init(d,sys.argv[3])
    else:
        m=load(d/'meta.json'); index=int(sys.argv[3]) if len(sys.argv)>3 else 0
        if cmd=='plan': result=plan(d,m,index)
        elif cmd=='plan-window': result=plan_window(d,m,index)
        elif cmd=='apply-window': result=apply_window(d,m,index,req)
        elif cmd=='apply': result=apply(d,m,index,req)
        elif cmd=='finish': result=finish(d,m)
        elif cmd=='read': result=reader(d,m,index,len(sys.argv)>4 and sys.argv[4]=='translated')
        elif cmd=='image':
            import pymupdf as f
            with f.open(d/('output.pdf' if len(sys.argv)>4 and sys.argv[4]=='translated' else 'original'),filetype='pdf') as doc:
                p=doc[index]; scale=min(3,2400/max(p.rect.width,p.rect.height)); pix=p.get_pixmap(matrix=f.Matrix(scale,scale),alpha=False); pix.save(d/f'page-{index}.png'); result={'width':pix.width,'height':pix.height}
        else: raise ValueError('Operação inválida.')
    print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':
    try: main()
    except Exception as e: print(json.dumps({'error':str(e)},ensure_ascii=False)); sys.exit(1)
