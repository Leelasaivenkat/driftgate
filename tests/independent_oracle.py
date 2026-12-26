"""Separate reference oracle: Python csv.writer + Decimal, no JS engine imports.
Run after the JS implementation is frozen. Seeded cases; not a human audit.
"""
from pathlib import Path
import csv, json, random, subprocess, tempfile
from decimal import Decimal
ROOT = Path(__file__).resolve().parents[1]
rng=random.Random(271226)
results=[]
with tempfile.TemporaryDirectory() as d:
    work=Path(d)
    for i in range(30):
        n=rng.randint(4,6)
        cents=[rng.randint(1000,9999) for _ in range(n)]
        values=[Decimal(x)/100 for x in cents]
        truth=sum(values,Decimal("0"))
        mode=("pass","drift","duplicate")[i%3]
        contract={
            "version":1,"name":"Separate oracle","columns":[
                {"name":"id","type":"string","required":True},
                {"name":"amount","type":"decimal","required":True,"scale":2},
                {"name":"description","type":"string","required":False}],
            "primaryKey":["id"],"allowExtra":False,"strictOrder":True,
            "rowCount":{"min":n,"max":n},
            "metrics":[{"name":"Total","column":"amount","min":f"{truth:.2f}","max":f"{truth:.2f}"}]}
        cpath=work/"contract.json"
        cpath.write_text(json.dumps(contract),encoding="utf-8")
        rows=[(f"row-{j}",f"{x:.2f}",'description with comma, quote " and line\nbreak') for j,x in enumerate(values)]
        if mode=="drift":
            k=rng.randrange(n)
            row=rows[k]
            changed=Decimal(row[1])+Decimal("0.01")
            rows[k]=(row[0],f"{changed:.2f}",row[2])
            expected_sum=truth+Decimal("0.01")
            expected_code="METRIC_RANGE"
        elif mode=="duplicate":
            row=rows[-1]
            rows[-1]=(rows[0][0],row[1],row[2])
            expected_sum=truth
            expected_code="DUPLICATE_KEY"
        else:
            expected_sum=truth
            expected_code=None
        input_path=work/"events.csv"
        with input_path.open("w",encoding="utf-8",newline="") as f:
            writer=csv.writer(f,lineterminator="\r\n")
            writer.writerow(["id","amount","description"])
            writer.writerows(rows)
        p=subprocess.run(["node","cli.js",str(cpath),str(input_path)],cwd=ROOT,text=True,capture_output=True)
        report=json.loads(p.stdout)
        assert p.returncode==(0 if mode=="pass" else 1),(i,p.returncode,p.stderr,report)
        assert report["metrics"][0]["total"]==f"{expected_sum:.2f}",(i,report)
        assert report["rows"]==n,(i,report)
        if expected_code:
            assert expected_code in [x["code"] for x in report["issues"]],(i,report)
        else:
            assert not report["issues"],(i,report)
        results.append({"case":i+1,"mode":mode,"decision":report["decision"],"sum":report["metrics"][0]["total"]})
print(f"{len(results)}/{len(results)} separate oracle cases passed: 10 valid, 10 one-cent drift, 10 duplicate-key.")
