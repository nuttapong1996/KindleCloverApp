BEGIN;

ALTER TABLE farm.cycles ADD COLUMN expected_harvest_manual BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE farm.cycles ADD COLUMN request_id UUID;
ALTER TABLE farm.cycles ADD COLUMN request_hash TEXT;
-- Preserve an explicitly recorded date on any legacy cycle.
UPDATE farm.cycles SET expected_harvest_manual = true WHERE expected_harvest_on IS NOT NULL;
CREATE UNIQUE INDEX cycles_request_id_key ON farm.cycles(request_id);
ALTER TABLE farm.cycles ADD CONSTRAINT cycles_request_pair CHECK ((request_id IS NULL) = (request_hash IS NULL));
ALTER TABLE farm.cycles ADD CONSTRAINT cycles_manual_harvest_date CHECK (NOT expected_harvest_manual OR expected_harvest_on IS NOT NULL);

ALTER TABLE pos.receipt_items ADD COLUMN line_no INTEGER;
ALTER TABLE pos.receipt_items ADD COLUMN product_name_snapshot TEXT;
ALTER TABLE pos.receipt_items ADD COLUMN sku_snapshot TEXT;
ALTER TABLE pos.receipt_items ADD COLUMN unit_snapshot pos."BaseUnit";
-- Historical labels were not recorded before this migration. Preserve the currently known labels.
WITH numbered AS (
    SELECT id, (row_number() OVER (PARTITION BY receipt_id ORDER BY created_at, id) - 1)::integer AS line_no
    FROM pos.receipt_items
)
UPDATE pos.receipt_items item
SET line_no = numbered.line_no,
    product_name_snapshot = product.name,
    sku_snapshot = product.sku,
    unit_snapshot = product.base_unit
FROM numbered, pos.products product
WHERE item.id = numbered.id AND item.product_id = product.id;
ALTER TABLE pos.receipt_items ALTER COLUMN line_no SET NOT NULL;
ALTER TABLE pos.receipt_items ALTER COLUMN product_name_snapshot SET NOT NULL;
ALTER TABLE pos.receipt_items ALTER COLUMN sku_snapshot SET NOT NULL;
ALTER TABLE pos.receipt_items ALTER COLUMN unit_snapshot SET NOT NULL;
ALTER TABLE pos.receipt_items ADD CONSTRAINT receipt_items_line_nonnegative CHECK (line_no >= 0);
CREATE UNIQUE INDEX receipt_items_receipt_id_line_no_key ON pos.receipt_items(receipt_id, line_no);

CREATE TRIGGER receipts_immutable BEFORE UPDATE OR DELETE ON pos.receipts
FOR EACH ROW EXECUTE FUNCTION pos.reject_history_edit();
CREATE TRIGGER receipt_items_immutable BEFORE UPDATE OR DELETE ON pos.receipt_items
FOR EACH ROW EXECUTE FUNCTION pos.reject_history_edit();

COMMIT;
