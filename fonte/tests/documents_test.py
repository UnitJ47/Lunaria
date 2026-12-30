import sys,tempfile,unittest,zipfile,shutil
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'native'))
import documents as d
import pymupdf as f
from docx import Document
from openpyxl import Workbook,load_workbook
from openpyxl.styles import Font
class Documents(unittest.TestCase):
 def setUp(self):self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)
 def tearDown(self):self.tmp.cleanup()
 def job(self,kind,source):
  folder=self.root/kind;folder.mkdir();shutil.copyfile(source,folder/'original');return folder,d.init(folder,kind)
 def run_job(self,folder,m,replacements):
  while m['next']<m['total']:
   p=d.plan(folder,m,m['next']);values={r['id']:replacements.get(r['text'],r['text']) for r in p['rows']};m=d.apply(folder,m,m['next'],{'values':values,'ocr':[],'warnings':[]})
  d.finish(folder,m);return m
 def test_pdf_layout_and_checkpoint(self):
  file=self.root/'input.pdf';doc=f.open()
  for i in range(10):
   p=doc.new_page(width=400,height=500);p.draw_rect(f.Rect(25,110,375,150),color=(0,0,1));p.insert_text((40,70),'The house is beautiful.',fontsize=14,fontname='hebo',color=(.2,.3,.4));p.insert_text((40,100),'123456',fontsize=10)
  doc.set_toc([[1,'Chapter',1]]);doc.save(file);doc.close();folder,m=self.job('pdf',file);self.assertEqual(m['total'],10)
  p=d.plan(folder,m,0);self.assertEqual(p['end'],8);self.assertEqual(len(p['rows']),8)
  m=d.apply(folder,m,0,{'values':{r['id']:'A casa é linda.' for r in p['rows']},'warnings':[],'ocr':[]});self.assertEqual(m['next'],8)
  # Simulate a truncated/uncommitted append and ensure journal replays safely.
  output=folder/'output.pdf';d.save(folder/'pdf-journal.json',{'start':8,'size':output.stat().st_size});
  with output.open('ab') as stream:stream.write(b'INCOMPLETE REVISION')
  m=self.run_job(folder,m,{'The house is beautiful.':'A casa é linda.'});self.assertEqual(m['next'],10)
  with f.open(output) as out:
   self.assertEqual(len(out),10);self.assertEqual(out.get_toc(),[[1,'Chapter',1]])
   for p in out:
    self.assertIn('A casa é linda.',p.get_text());self.assertNotIn('The house',p.get_text());self.assertIn('123456',p.get_text());self.assertEqual(p.rect,f.Rect(0,0,400,500));self.assertTrue(p.get_drawings())
  self.assertIn('A casa',d.reader(folder,m,100,True)['text'])
 def test_pdf_2000_page_plan(self):
  file=self.root/'book.pdf';doc=f.open()
  for i in range(2000):doc.new_page(width=100,height=100)
  doc.save(file);doc.close();folder,m=self.job('pdf',file);self.assertEqual(m['total'],2000);self.assertEqual(d.plan(folder,m,1984)['end'],2000)
 def test_window_checkpoint_and_resume(self):
  path=self.root/'window.pdf';doc=f.open()
  for i in range(140):
   p=doc.new_page(width=400,height=300);p.insert_text((30,60),'The house is beautiful.',fontsize=14)
  doc.save(path);doc.close();folder,m=self.job('pdf',path)
  window=d.plan_window(folder,m,0)['plans'];self.assertEqual(len(window),4)
  def block(p):return {'start':p['start'],'values':{r['id']:'A casa é linda.' for r in p['rows']},'warnings':[],'ocr':[]}
  m=d.apply_window(folder,m,0,{'blocks':[block(window[0])]});self.assertEqual(m['next'],32)
  while m['next']<m['total']:
   start=m['next'];window=d.plan_window(folder,m,start)['plans'];m=d.apply_window(folder,m,start,{'blocks':[block(p) for p in window]})
  d.finish(folder,m)
  with f.open(folder/'output.pdf') as out:self.assertEqual(len(out),140);self.assertTrue(all('A casa é linda.' in p.get_text() for p in out))
 def test_word_formatting(self):
  path=self.root/'input.docx';doc=Document();p=doc.add_paragraph();a=p.add_run('Hello');a.bold=True;a.font.name='Arial';b=p.add_run(' world');b.italic=True;doc.sections[0].header.paragraphs[0].text='Header';doc.save(path)
  folder,m=self.job('docx',path);m=self.run_job(folder,m,{'Hello':'Olá',' world':' mundo','Header':'Cabeçalho'});result=Document(folder/'output.docx');runs=result.paragraphs[0].runs
  self.assertEqual([r.text for r in runs],['Olá',' mundo']);self.assertTrue(runs[0].bold);self.assertTrue(runs[1].italic);self.assertEqual(runs[0].font.name,'Arial');self.assertEqual(result.sections[0].header.paragraphs[0].text,'Cabeçalho')
  with zipfile.ZipFile(path) as a,zipfile.ZipFile(folder/'output.docx') as b:self.assertEqual(a.read('word/styles.xml'),b.read('word/styles.xml'))
 def test_excel_formula_and_styles(self):
  path=self.root/'input.xlsx';wb=Workbook();s=wb.active;s['A1']='Hello';s['A1'].font=Font(bold=True,color='FF0000');s['B1']=42;s['C1']='=B1*2';s.column_dimensions['A'].width=34;s.merge_cells('A3:C3');wb.save(path)
  folder,m=self.job('xlsx',path);self.run_job(folder,m,{'Hello':'Olá'});out=load_workbook(folder/'output.xlsx');s=out.active
  self.assertEqual(s['A1'].value,'Olá');self.assertTrue(s['A1'].font.bold);self.assertEqual(s['B1'].value,42);self.assertEqual(s['C1'].value,'=B1*2');self.assertEqual(s.column_dimensions['A'].width,34);self.assertIn('A3:C3',s.merged_cells)
if __name__=='__main__':unittest.main(verbosity=2)
