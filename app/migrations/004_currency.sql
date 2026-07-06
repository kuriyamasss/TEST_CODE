-- 004: 成本模块币种支持（USD/VND 分币种记账，不折算）
-- 存量测试数据默认 VND
ALTER TABLE price_items  ADD COLUMN currency TEXT NOT NULL DEFAULT 'VND';
ALTER TABLE cost_entries ADD COLUMN currency TEXT NOT NULL DEFAULT 'VND';
