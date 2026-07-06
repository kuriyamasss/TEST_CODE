import io

from openpyxl import load_workbook


def _create_project(client, name="测试项目"):
    resp = client.post("/api/projects", json={"name": name})
    assert resp.status_code == 201
    return resp.get_json()


def _board(client, project_id):
    resp = client.get(f"/api/projects/{project_id}/board")
    assert resp.status_code == 200
    return resp.get_json()


def _create_task(client, project_id, **kwargs):
    resp = client.post(f"/api/projects/{project_id}/tasks", json={"title": "任务", **kwargs})
    assert resp.status_code == 201
    return resp.get_json()


def test_health(client):
    data = client.get("/api/health").get_json()
    assert data["app"] == "pmtool"


def test_project_creates_default_columns(client):
    p = _create_project(client)
    board = _board(client, p["id"])
    assert [c["name"] for c in board["columns"]] == ["To Do", "In Progress", "Done", "Won't Do"]


def test_project_crud(client):
    p = _create_project(client, "项目A")
    resp = client.patch(f"/api/projects/{p['id']}", json={"status": "archived"})
    assert resp.get_json()["status"] == "archived"
    assert all(x["id"] != p["id"] for x in client.get("/api/projects").get_json())
    assert any(x["id"] == p["id"] for x in client.get("/api/projects?status=all").get_json())
    assert client.delete(f"/api/projects/{p['id']}").status_code == 204


def test_task_lifecycle(client):
    p = _create_project(client)
    board = _board(client, p["id"])
    todo, doing = board["columns"][0], board["columns"][1]

    t = _create_task(client, p["id"], priority="high", end_date="2026-07-10",
                     assignee="Alice", remarks="备注", start_date="2026-07-01",
                     actual_start_date="2026-07-02")
    assert t["column_id"] == todo["id"]          # 默认进第一列
    assert t["priority"] == "high"
    assert t["end_date"] == "2026-07-10"
    assert t["assignee"] == "Alice"
    assert t["completed_at"] is None

    # 进度到 100 → completed_at 写入；跌回 → 清空
    done = client.patch(f"/api/tasks/{t['id']}", json={"progress": 100}).get_json()
    assert done["completed_at"] is not None
    back = client.patch(f"/api/tasks/{t['id']}", json={"progress": 60}).get_json()
    assert back["completed_at"] is None

    # 拖到另一列（追加列尾）
    moved = client.post(f"/api/tasks/{t['id']}/move", json={"column_id": doing["id"]}).get_json()
    assert moved["column_id"] == doing["id"]

    board = _board(client, p["id"])
    assert len(board["columns"][1]["tasks"]) == 1
    assert client.delete(f"/api/tasks/{t['id']}").status_code == 204


def test_subtask_hierarchy(client):
    p = _create_project(client)
    parent = _create_task(client, p["id"])
    child = _create_task(client, p["id"], parent_id=parent["id"])
    assert child["parent_id"] == parent["id"]

    # 环：父任务不能认子任务当爹
    resp = client.patch(f"/api/tasks/{parent['id']}", json={"parent_id": child["id"]})
    assert resp.status_code == 400
    # 自引用
    assert client.patch(f"/api/tasks/{parent['id']}",
                        json={"parent_id": parent["id"]}).status_code == 400

    # 删除父任务 → 子任务提升为顶级而不是被连带删除
    client.delete(f"/api/tasks/{parent['id']}")
    tasks = client.get(f"/api/projects/{p['id']}/tasks").get_json()
    assert len(tasks) == 1 and tasks[0]["parent_id"] is None


def test_dependencies_validation(client):
    p = _create_project(client)
    a = _create_task(client, p["id"])
    b = _create_task(client, p["id"])
    resp = client.put(f"/api/tasks/{b['id']}/dependencies", json={"depends_on": [a["id"]]})
    assert resp.status_code == 200
    assert resp.get_json()["depends_on"] == [a["id"]]
    # 环
    assert client.put(f"/api/tasks/{a['id']}/dependencies",
                      json={"depends_on": [b["id"]]}).status_code == 400


def test_task_attachments(client):
    p = _create_project(client)
    t = _create_task(client, p["id"])
    resp = client.post(
        f"/api/projects/{p['id']}/files",
        data={"file": (io.BytesIO(b"data"), "附件.docx"), "task_id": str(t["id"])},
        content_type="multipart/form-data",
    )
    assert resp.status_code == 201
    assert resp.get_json()["task_id"] == t["id"]

    task = client.get(f"/api/projects/{p['id']}/tasks").get_json()[0]
    assert task["attachments"][0]["original_name"] == "附件.docx"
    # 项目文件列表带关联任务标题
    files = client.get(f"/api/projects/{p['id']}/files").get_json()
    assert files[0]["task_title"] == t["title"]


def test_zip_download(client):
    p = _create_project(client)
    ids = []
    for name in ("a.txt", "b.txt"):
        resp = client.post(f"/api/projects/{p['id']}/files",
                           data={"file": (io.BytesIO(b"x"), name)},
                           content_type="multipart/form-data")
        ids.append(resp.get_json()["id"])
    resp = client.get(f"/api/files/zip?ids={ids[0]},{ids[1]}")
    assert resp.status_code == 200
    import zipfile
    zf = zipfile.ZipFile(io.BytesIO(resp.data))
    assert sorted(zf.namelist()) == ["a.txt", "b.txt"]


def test_file_preview_inline(client):
    p = _create_project(client)
    resp = client.post(
        f"/api/projects/{p['id']}/files",
        data={"file": (io.BytesIO(b"%PDF-1.4 fake"), "报告.pdf")},
        content_type="multipart/form-data",
    )
    f = resp.get_json()

    pv = client.get(f"/api/files/{f['id']}/preview")
    assert pv.status_code == 200
    # 内联：不能带 attachment（否则 iframe 变下载）
    disposition = pv.headers.get("Content-Disposition", "")
    assert "attachment" not in disposition
    assert pv.mimetype == "application/pdf"   # 按扩展名推断
    pv.close()
    # 下载端点仍是 attachment
    dl = client.get(f"/api/files/{f['id']}/download")
    assert "attachment" in dl.headers["Content-Disposition"]
    dl.close()

    assert client.get("/api/files/99999/preview").status_code == 404


def test_file_upload_download_delete(client):
    p = _create_project(client)
    resp = client.post(
        f"/api/projects/{p['id']}/files",
        data={"file": (io.BytesIO("文件内容".encode()), "需求文档 v2.docx")},
        content_type="multipart/form-data",
    )
    f = resp.get_json()
    assert f["stored_name"] != f["original_name"]
    dl = client.get(f"/api/files/{f['id']}/download")
    assert dl.data == "文件内容".encode()
    assert "filename*=UTF-8''" in dl.headers["Content-Disposition"]
    dl.close()
    assert client.delete(f"/api/files/{f['id']}").status_code == 204


def _setup_prices(client):
    """机台 M-01 ¥120/h、线体 喷漆1线 ¥60/h、原料 ABS ¥15/kg、人工 普工 ¥30/人·时"""
    ids = {}
    for kind, name, unit, price in [
        ("machine", "M-01", "小时", 120), ("line", "喷漆1线", "小时", 60),
        ("material", "ABS", "kg", 15), ("labor", "普工", "人·时", 30),
    ]:
        r = client.post("/api/prices", json={"kind": kind, "name": name, "unit": unit, "unit_price": price})
        assert r.status_code == 201
        ids[kind] = r.get_json()["id"]
    return ids


def test_trial_entry_auto_calc(client):
    p = _create_project(client)
    ids = _setup_prices(client)
    # 试模：120×2h + 3人×2h×30 + ABS 5kg×15 = 240+180+75 = 495
    r = client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "trial", "entry_date": "2026-07-01",
        "resource_id": ids["machine"], "duration_hours": 2,
        "labor_count": 3, "labor_item_id": ids["labor"],
        "materials": [{"material_id": ids["material"], "qty": 5}],
    })
    assert r.status_code == 201
    e = r.get_json()
    assert e["amount_auto"] == 495
    assert e["amount"] == 495
    assert e["amount_overridden"] == 0
    assert e["resource_name"] == "M-01" and e["resource_rate"] == 120  # 快照
    assert e["materials"][0]["unit_price"] == 15 and e["materials"][0]["cost"] == 75


def test_price_snapshot_not_retroactive(client):
    p = _create_project(client)
    ids = _setup_prices(client)
    e1 = client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "purchase", "entry_date": "2026-07-01",
        "materials": [{"material_id": ids["material"], "qty": 10}],
    }).get_json()
    assert e1["amount"] == 150
    # 原料涨价到 20 → 旧单不变，新单用新价
    client.patch(f"/api/prices/{ids['material']}", json={"unit_price": 20})
    old = client.get(f"/api/projects/{p['id']}/entries?type=purchase").get_json()
    assert next(x for x in old if x["id"] == e1["id"])["amount"] == 150
    e2 = client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "purchase", "entry_date": "2026-07-02",
        "materials": [{"material_id": ids["material"], "qty": 10}],
    }).get_json()
    assert e2["amount"] == 200


def test_amount_override_and_reset(client):
    p = _create_project(client)
    ids = _setup_prices(client)
    e = client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "line", "entry_date": "2026-07-01",
        "resource_id": ids["line"], "duration_hours": 4,
        "labor_count": 2, "labor_item_id": ids["labor"],
        "amount": 999,   # 手改
    }).get_json()
    assert e["amount_auto"] == 60 * 4 + 2 * 4 * 30  # 480
    assert e["amount"] == 999 and e["amount_overridden"] == 1
    # 汇总用手改后的金额（默认 VND）
    s = client.get(f"/api/projects/{p['id']}/costs/summary").get_json()
    line_row = next(r for r in s["by_type"] if r["entry_type"] == "line")
    assert line_row["vnd"] == 999 and line_row["usd"] == 0


def test_sample_ledger_and_summary(client):
    p = _create_project(client)
    client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "sample", "entry_date": "2026-07-01",
        "sample_category": "手机壳", "sample_qty": 20, "sample_target": "客户A",
    })
    client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "other", "entry_date": "2026-07-02", "amount": 88, "description": "快递",
    })
    s = client.get(f"/api/projects/{p['id']}/costs/summary").get_json()
    sample_row = next(r for r in s["by_type"] if r["entry_type"] == "sample")
    assert sample_row["count"] == 1 and sample_row["vnd"] == 0   # 纯台账
    assert s["totals"]["vnd"] == 88 and s["totals"]["usd"] == 0
    # 日期过滤
    s2 = client.get(f"/api/projects/{p['id']}/costs/summary?from=2026-07-02").get_json()
    assert next(r for r in s2["by_type"] if r["entry_type"] == "sample")["count"] == 0


def test_fmt_money():
    from app.services.entry_calc import fmt_money
    assert fmt_money(1234.5, "USD") == "$1,234.50"
    assert fmt_money(1234567.4, "VND") == "₫1,234,567"
    assert fmt_money(0, "VND") == "₫0"


def test_currency_mixing_rejected(client):
    p = _create_project(client)
    ids = _setup_prices(client)   # 全部默认 VND
    usd_mat = client.post("/api/prices", json={
        "kind": "material", "name": "进口涂层", "unit": "L", "unit_price": 8, "currency": "USD",
    }).get_json()
    assert usd_mat["currency"] == "USD"

    # VND 单据引用 USD 原料 → 400
    r = client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "purchase", "entry_date": "2026-07-05", "currency": "VND",
        "materials": [{"material_id": usd_mat["id"], "qty": 2}],
    })
    assert r.status_code == 400
    # USD 单据引用 VND 机台 → 400
    r2 = client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "trial", "entry_date": "2026-07-05", "currency": "USD",
        "resource_id": ids["machine"],
    })
    assert r2.status_code == 400
    # 同币种正常
    ok = client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "purchase", "entry_date": "2026-07-05", "currency": "USD",
        "materials": [{"material_id": usd_mat["id"], "qty": 2}],
    })
    assert ok.status_code == 201
    assert ok.get_json()["amount"] == 16


def test_summary_split_by_currency(client):
    p = _create_project(client)
    client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "other", "entry_date": "2026-07-01", "currency": "USD", "amount": 100})
    client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "other", "entry_date": "2026-07-01", "currency": "VND", "amount": 500000})
    s = client.get(f"/api/projects/{p['id']}/costs/summary").get_json()
    other = next(r for r in s["by_type"] if r["entry_type"] == "other")
    assert other["count"] == 2 and other["usd"] == 100 and other["vnd"] == 500000
    assert s["totals"] == {"usd": 100, "vnd": 500000}


def test_price_delete_protection(client):
    p = _create_project(client)
    ids = _setup_prices(client)
    client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "trial", "entry_date": "2026-07-01", "resource_id": ids["machine"],
    })
    assert client.delete(f"/api/prices/{ids['machine']}").status_code == 400  # 已被引用
    assert client.delete(f"/api/prices/{ids['line']}").status_code == 204     # 未引用可删


def test_weekly_report_flow(client):
    p1 = _create_project(client, "项目一")
    p2 = _create_project(client, "项目二")
    t1 = _create_task(client, p1["id"], assignee="Alice")
    _create_task(client, p2["id"], progress=50, actual_start_date="2026-07-01")
    client.patch(f"/api/tasks/{t1['id']}", json={"progress": 100})

    # 区间必须覆盖"今天"（completed_at 是当下时间），用动态日期避免测试过期
    from datetime import date
    today = date.today().isoformat()

    # 只选项目一
    r = client.post("/api/reports/weekly/generate",
                    json={"start": "2026-06-29", "end": today,
                          "project_ids": [p1["id"]]})
    assert r.status_code == 201
    report = r.get_json()
    assert "项目一" in report["content_md"]
    assert "项目二" not in report["content_md"]     # 未选中的项目不出现
    assert report["project_ids"] == [p1["id"]]

    # 全部项目
    r2 = client.post("/api/reports/weekly/generate",
                     json={"start": "2026-06-29", "end": today}).get_json()
    assert "项目二" in r2["content_md"]

    client.patch(f"/api/reports/weekly/{report['id']}", json={"status": "final"})
    page = client.get(f"/print/weekly-report/{report['id']}")
    assert page.status_code == 200

    resp = client.get("/api/export/xlsx?type=weekly_report&start=2026-06-29&end=2026-07-05")
    wb = load_workbook(io.BytesIO(resp.data))
    assert wb.sheetnames == ["任务动态", "本期成本"]


def test_weekly_report_costs_section(client):
    p = _create_project(client, "周报成本项目")
    ids = _setup_prices(client)
    client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "trial", "entry_date": "2026-07-01",
        "resource_id": ids["machine"], "duration_hours": 1,
    })
    client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "sample", "entry_date": "2026-07-02",
        "sample_category": "外壳", "sample_qty": 8,
    })
    r = client.post("/api/reports/weekly/generate",
                    json={"start": "2026-06-29", "end": "2026-07-05",
                          "project_ids": [p["id"]]}).get_json()
    md = r["content_md"]
    assert "本期成本" in md
    assert "试模：1 笔" in md
    assert "送样数量 8" in md
    assert "₫120" in md   # 机台 120×1h，默认 VND


def test_entry_validation(client):
    p = _create_project(client)
    assert client.post(f"/api/projects/{p['id']}/entries",
                       json={"entry_type": "bad", "entry_date": "2026-07-01"}).status_code == 400
    assert client.post(f"/api/projects/{p['id']}/entries",
                       json={"entry_type": "trial"}).status_code == 400   # 缺日期
    assert client.post(f"/api/projects/{p['id']}/entries",
                       json={"entry_type": "trial", "entry_date": "2026-07-01",
                             "resource_id": 9999}).status_code == 400     # 机台不存在


def test_export_cost_xlsx(client):
    p = _create_project(client, "导出项目")
    ids = _setup_prices(client)
    client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "trial", "entry_date": "2026-07-01",
        "resource_id": ids["machine"], "duration_hours": 2,
        "labor_count": 3, "labor_item_id": ids["labor"],
        "materials": [{"material_id": ids["material"], "qty": 5}],
    })
    client.post(f"/api/projects/{p['id']}/entries", json={
        "entry_type": "sample", "entry_date": "2026-07-03",
        "sample_category": "样件", "sample_qty": 10, "sample_target": "客户B",
    })
    resp = client.get(f"/api/export/xlsx?type=cost_summary&project_id={p['id']}")
    assert resp.status_code == 200
    wb = load_workbook(io.BytesIO(resp.data))
    assert wb.sheetnames == ["汇总", "试模", "印刷喷漆", "采购", "送样", "其他"]
    ws = wb["试模"]
    assert ws.cell(row=2, column=2).value == "M-01"
    assert ws.cell(row=2, column=8).value == 495
    assert ws.cell(row=2, column=9).value == "VND"
    assert "ABS×5kg" in ws.cell(row=2, column=7).value
    assert wb["送样"].cell(row=2, column=2).value == "样件"
    # 汇总 sheet 分币种列
    assert wb["汇总"].cell(row=3, column=3).value == "金额(USD)"
    assert wb["汇总"].cell(row=3, column=4).value == "金额(VND)"

    # 打印页
    page = client.get(f"/print/cost-summary/{p['id']}")
    assert page.status_code == 200
    assert "试模明细" in page.get_data(as_text=True)


def test_notes_crud(client):
    p = _create_project(client)
    n = client.post(f"/api/projects/{p['id']}/notes",
                    json={"title": "会议纪要", "content_md": "# 标题"}).get_json()
    detail = client.get(f"/api/notes/{n['id']}").get_json()
    assert detail["content_md"] == "# 标题"
    assert client.delete(f"/api/notes/{n['id']}").status_code == 204
