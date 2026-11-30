#!/usr/bin/env python3
"""Validate source coverage, static navigation, aligned sections and calculations."""
from pathlib import Path
from html.parser import HTMLParser
import json,sys,urllib.parse,re
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'content'))
from course import PAGES
from videos import VIDEOS
from prepare_scm_translations import prepare as check_scm_catalog
class Inspect(HTMLParser):
 def __init__(self):super().__init__();self.links=[];self.resources=[];self.ids=[];self.panels=[];self.anchors={l:[] for l in ['da','en','pt']};self.lang=None;self.root_lang=None;self.meta=False;self.answers=0;self.errors=[];self.asides=0;self.scripts=0;self.script_srcs=[];self.inline_scripts=0;self.page_nav=[];self.chapter_links=[];self.book_languages=[];self.language_buttons=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='html':self.root_lang=a.get('lang')
  if tag=='aside':self.asides+=1
  if tag=='script':
   self.scripts+=1
   if a.get('src'):self.script_srcs.append(a['src']);self.resources.append(a['src'])
   else:self.inline_scripts+=1
  if tag=='link'and a.get('href'):self.resources.append(a['href'])
  if tag=='img'and a.get('src'):self.resources.append(a['src'])
  if 'id'in a:self.ids.append(a['id'])
  if a.get('data-book-lang'):self.book_languages.append((a['data-book-lang'],a.get('data-available')))
  if a.get('data-set-lang'):self.language_buttons.append(a['data-set-lang'])
  if tag=='a' and a.get('href'):self.links.append(a['href'])
  if tag=='a' and a.get('id','').startswith('pageNavigation-'):self.page_nav.append((a['id'],a.get('href')))
  if tag=='a' and a.get('data-chapter'):self.chapter_links.append((a['data-chapter'],a.get('href')))
  if 'lang-panel'in a.get('class','').split():self.lang=a['data-lang'];self.panels.append(self.lang)
  if a.get('data-anchor'):self.anchors[self.lang].append(a['data-anchor'])
  if tag=='meta'and a.get('name')=='referrer'and a.get('content')=='no-referrer':self.meta=True
  if 'answer'in a.get('class','').split():self.answers+=1
rendered_videos=[]
errors=[];pages=list(ROOT.rglob('*.html'));pages=[p for p in pages if 'dist'not in p.parts]
for p in pages:
 parser=Inspect();parser.feed(p.read_text(encoding='utf-8'))
 rendered_videos.extend(id.removeprefix('video-').removesuffix('-da') for id in parser.ids if id.startswith('video-') and id.endswith('-da'))
 is_scm=p.is_relative_to(ROOT/'logistik-scm')
 if is_scm:
  if parser.root_lang!='da':errors.append(f'{p}: expected Danish-only material')
  if parser.panels not in ([],['da']):errors.append(f'{p}: unexpected translated language panels')
  if parser.book_languages!=[('da','true'),('en','false'),('pt','false')]:errors.append(f'{p}: book language availability incorrect')
  if parser.language_buttons!=['da','en','pt']:errors.append(f'{p}: missing language controls')
  if parser.asides:errors.append(f'{p}: sidebar remains')
  if p.parent.name=='pages':
   if parser.script_srcs!=[f'../translations/{p.stem}.js','../assets/reader-ui.js?v=3','../../assets/vocabulary.js?v=2','../assets/keyboard-nav.js']or parser.inline_scripts:errors.append(f'{p}: reader scripts missing or unexpected')
  elif parser.script_srcs!=['assets/reader-ui.js?v=3']or parser.inline_scripts:errors.append(f'{p}: unexpected book index scripts')
  if any('logistik-5-trojka.praxis.dk' in href for href in parser.links):errors.append(f'{p}: source-site link remains')
 else:
  if parser.panels!=['da','en','pt']:errors.append(f'{p}: missing language panels')
  if not(parser.anchors['da']==parser.anchors['en']==parser.anchors['pt']):errors.append(f'{p}: anchors do not align')
 if len(parser.ids)!=len(set(parser.ids)):errors.append(f'{p}: duplicate ids')
 if not parser.meta:errors.append(f'{p}: referrer policy missing')
 for href in parser.links:
  u=urllib.parse.urlsplit(href)
  if u.scheme or u.netloc:continue
  target=(p.parent/urllib.parse.unquote(u.path)).resolve()if u.path else p
  if not target.exists():errors.append(f'{p}: broken link {href}')
  elif u.fragment and target.suffix=='.html':
   q=Inspect();q.feed(target.read_text(encoding='utf-8'))
   if u.fragment not in q.ids:errors.append(f'{p}: missing fragment {href}')
 for resource in parser.resources:
  u=urllib.parse.urlsplit(resource)
  if u.scheme or u.netloc:continue
  target=(p.parent/urllib.parse.unquote(u.path)).resolve()
  if not target.exists():errors.append(f'{p}: missing local resource {resource}')
book_root=ROOT/'logistik-scm'
book_pages=sorted((book_root/'pages').glob('*.html'))
if len(book_pages)!=457:errors.append(f'{book_root}: expected 457 pages, found {len(book_pages)}')
for page in book_pages:
 n=int(page.stem);parser=Inspect();parser.feed(page.read_text(encoding='utf-8'))
 try:check_scm_catalog(page,True)
 except (ValueError,TypeError,json.JSONDecodeError) as error:errors.append(str(error))
 expected={'pageNavigation-prev':f'{n-1:04d}.html' if n>1 else None,'pageNavigation-next':f'{n+1:04d}.html' if n<457 else None}
 observed=dict(parser.page_nav)
 if observed!=expected:errors.append(f'{page}: incorrect page arrows {observed}')
chapter_starts=[13,35,63,95,135,169,211,253,281,315,345,383,413]
book_index=Inspect();book_index.feed((book_root/'index.html').read_text(encoding='utf-8'))
expected_chapters=[(str(n),f'pages/{page:04d}.html') for n,page in enumerate(chapter_starts,1)]
if book_index.chapter_links!=expected_chapters:errors.append(f'{book_root}/index.html: chapter links do not match the book contents')
manifest=json.loads((ROOT/'sources/manifest.json').read_text(encoding='utf-8'))
assert len(manifest)==len(PAGES)==20
for m in manifest:assert(ROOT/m['page']).is_file()and(ROOT/m['asset']).is_file()
assert len(VIDEOS)==5 and sorted(rendered_videos)==sorted(VIDEOS)
assert 45+95+120+40+150+50+40+20+10==570
assert 8000+14500+4200+3500+250+150+350+200+800+2750==34700
assert (56700+9750+500)*.1==6695
assert 56700+9750+500+1000+6695==74645
assert 74645*2.5==186612.5
ordered=[2600,3000,2700,1000,1200,1500,1700,500,600,670,560,700]
on_time=[2400,2750,2700,980,600,1250,1000,470,450,580,500,500]
assert round(sum(on_time)/sum(ordered)*100,2)==84.76
assert 69+78+95+103==345
assert '345/214 = 1,61'in(ROOT/'content/course.py').read_text(encoding='utf-8')
assert errors==[], '\n'.join(errors)
print(f'PASS: {len(pages)} HTML pages, 457 Danish book pages, 13 chapter links, 20/20 originals, trilingual existing materials, links/fragments/IDs and key calculations.')
