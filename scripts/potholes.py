"""Reproduce reviewed City of Edmonton monthly totals with exact cents."""
import calendar, csv, hashlib, io, json, re
from decimal import Decimal
from pathlib import Path

BASE = Path(__file__).resolve().parents[1] / 'data'
META = json.loads((BASE/'potholes.json').read_text())
FIELDS = ('Year','Month','Total Number of Claims Reported','Number of Claims Paidout',
          'Number of Claims Not Paid','Total Amount Paid ($)')

def parse(raw, meta=META):
    records = csv.reader(io.StringIO(raw.decode('utf-8-sig')),strict=True)
    header = [x.strip() for x in next(records)]
    if sorted(header)!=sorted(FIELDS):raise ValueError('Review column changes')
    rows = {}
    for line, record in enumerate(records,2):
        fields=dict(zip(header,record,strict=True))
        y,m,total,paid,unpaid,amount=(fields[k].strip() for k in FIELDS)
        key=f'{int(y):04}-{list(calendar.month_name).index(m):02}'
        if not re.fullmatch(r'(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)\.[0-9]{2}',amount):
            raise ValueError('Unexpected number format')
        cents=int(Decimal(amount.replace(',',''))*100)
        if int(total)!=int(paid)+int(unpaid) or min(int(paid),int(unpaid))<0:
            raise ValueError('Unreconciled counts')
        if key in rows: raise ValueError('Duplicate month')
        rows[key]=dict(date=key,reported=int(total),paid=int(paid),unpaid=int(unpaid),cents=cents,line=line)
    expected=[f'{year:04}-{m:02}' for year in range(meta['first'],meta['last']+1) for m in range(1,13)]
    if sorted(rows)!=expected or meta['example'] not in rows: raise ValueError('Incomplete coverage')
    return [rows[key] for key in expected]

def build():
    raw=(BASE/META['file']).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=META['sha256']:raise ValueError('Check source changes before publication')
    return {**META,'rows':parse(raw)}

if __name__=='__main__':
    print(json.dumps(build(),indent=2))
