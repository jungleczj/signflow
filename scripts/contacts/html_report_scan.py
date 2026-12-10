"""Strict complete public HTML tables; no script execution or link following."""
from html.parser import HTMLParser
import re
from fixed_source_scan import ScanError

class Tables(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables=[];self.table=None;self.row=None;self.cell=None
    def handle_starttag(self,tag,attrs):
        if tag=='table':
            if self.table is not None:raise ScanError('REPORT_NESTED_TABLE')
            self.table=[]
        elif self.table is not None:
            if tag=='tr':
                if self.row is not None:raise ScanError('REPORT_ROW_NOT_CLOSED')
                self.row=[]
            elif tag in ('td','th'):
                if self.row is None or self.cell is not None or any(k in ('rowspan','colspan') and v!='1' for k,v in attrs):raise ScanError('REPORT_CELL_SHAPE_CHANGED')
                self.cell=[]
            elif tag=='br' and self.cell is not None:self.cell.append('\n')
    def handle_data(self,value):
        if self.cell is not None:self.cell.append(value)
    def handle_endtag(self,tag):
        if self.table is None:return
        if tag in ('td','th'):
            if self.cell is None:raise ScanError('REPORT_CELL_NOT_OPEN')
            self.row.append(''.join(self.cell).strip());self.cell=None
        elif tag=='tr':
            if self.row is None or self.cell is not None:raise ScanError('REPORT_ROW_SHAPE_CHANGED')
            self.table.append(self.row);self.row=None
        elif tag=='table':
            if self.row is not None or self.cell is not None:raise ScanError('REPORT_TABLE_NOT_CLOSED')
            self.tables.append(self.table);self.table=None

def parse_report(body,headers,*,table_index=0,max_rows=2500):
    if not isinstance(body,bytes) or len(body)>8_000_000 or not isinstance(headers,list) or len(set(headers))!=len(headers) or type(table_index) is not int or table_index<0:raise ScanError('REPORT_INPUT_INVALID')
    try:text=body.decode('utf-8-sig')
    except UnicodeError:raise ScanError('REPORT_ENCODING_CHANGED') from None
    if re.search(r'Page\$(?:Next|Last|\d+)',text,re.I):raise ScanError('REPORT_PAGINATION_UNSUPPORTED')
    parser=Tables();parser.feed(text);parser.close()
    if parser.table is not None or not 0<=table_index<len(parser.tables):raise ScanError('REPORT_TABLE_MISSING_OR_INCOMPLETE')
    table=parser.tables[table_index]
    if not table or table[0]!=headers:raise ScanError('REPORT_HEADERS_CHANGED')
    records=table[1:]
    if len(records)>max_rows:raise ScanError('REPORT_ROW_BUDGET_EXCEEDED')
    if any(len(row)!=len(headers) for row in records):raise ScanError('REPORT_COLUMNS_CHANGED')
    ids=[row[0] for row in records]
    if any(not key for key in ids) or len(ids)!=len(set(ids)):raise ScanError('REPORT_RECORD_ID_AMBIGUOUS')
    return [dict(zip(headers,row)) for row in records]
