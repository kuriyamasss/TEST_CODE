-- 003: 成本模块业务化 —— 单价库 + 五类业务单据（试模/印刷喷漆/采购/送样/其他）
-- 旧表 time_logs/members/rate_history/expenses 保留不删，仅退役其 API/UI

CREATE TABLE price_items (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,                 -- machine(机台) | line(线体) | material(原料) | labor(人工工种)
  name TEXT NOT NULL,                 -- 机台号 / 线体位置 / 原料名 / 工种名
  unit TEXT NOT NULL DEFAULT '',      -- 原料计量单位；machine/line/labor 约定为 小时 / 人·时
  unit_price REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX idx_price_items_kind ON price_items(kind, active);

CREATE TABLE cost_entries (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL,           -- trial | line | purchase | sample | other
  entry_date TEXT NOT NULL,
  -- trial/line 共用（快照，改单价库不影响历史）
  resource_id INTEGER REFERENCES price_items(id) ON DELETE SET NULL,
  resource_name TEXT NOT NULL DEFAULT '',
  resource_rate REAL NOT NULL DEFAULT 0,
  duration_hours REAL NOT NULL DEFAULT 0,
  labor_count INTEGER NOT NULL DEFAULT 0,
  labor_item_id INTEGER REFERENCES price_items(id) ON DELETE SET NULL,
  labor_rate REAL NOT NULL DEFAULT 0,
  -- sample
  sample_category TEXT NOT NULL DEFAULT '',
  sample_qty REAL NOT NULL DEFAULT 0,
  sample_target TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  amount_auto REAL NOT NULL DEFAULT 0,      -- 系统计算值
  amount REAL NOT NULL DEFAULT 0,           -- 最终金额（默认=auto，可手改）
  amount_overridden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX idx_cost_entries_project ON cost_entries(project_id, entry_type, entry_date);

CREATE TABLE entry_materials (
  id INTEGER PRIMARY KEY,
  entry_id INTEGER NOT NULL REFERENCES cost_entries(id) ON DELETE CASCADE,
  material_id INTEGER REFERENCES price_items(id) ON DELETE SET NULL,
  material_name TEXT NOT NULL,        -- 快照
  qty REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT '',      -- 快照
  unit_price REAL NOT NULL DEFAULT 0, -- 快照
  cost REAL NOT NULL DEFAULT 0
);
CREATE INDEX idx_entry_materials_entry ON entry_materials(entry_id);

-- 旧通用费用记账拷入新单据（金额视为手填）
INSERT INTO cost_entries (project_id, entry_type, entry_date, description,
                          amount_auto, amount, amount_overridden, created_at)
SELECT project_id,
       CASE WHEN category = '采购' THEN 'purchase' ELSE 'other' END,
       expense_date,
       CASE WHEN description != '' THEN category || '：' || description ELSE category END,
       0, amount, 1, created_at
FROM expenses;
