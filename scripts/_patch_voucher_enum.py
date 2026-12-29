from pathlib import Path
p = Path(r"f:\Saeed Gul Data\HRMS-Backend\src\model\voucher.model.js")
t = p.read_text(encoding="utf-8")
old = '        "PRC",\n        "DSL",\n      ],'
new = '        "PRC",\n        "DSL",\n        "Co",\n        "CoR",\n        "DCV",\n      ],'
if '"Co"' in t and '"DCV"' in t:
    print("already")
elif old not in t:
    print("missing")
else:
    p.write_text(t.replace(old, new, 1), encoding="utf-8")
    print("ok")
