CREATE TYPE pos."FarmTransferStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');
CREATE TABLE pos.farm_transfers (
    id uuid PRIMARY KEY,
    cycle_id uuid NOT NULL,
    product_id uuid NOT NULL,
    quantity_kg decimal(12,3) NOT NULL CHECK (quantity_kg > 0),
    expected_unit_cost decimal(16,6) NOT NULL CHECK (expected_unit_cost >= 0),
    status pos."FarmTransferStatus" NOT NULL DEFAULT 'PENDING',
    receipt_id uuid UNIQUE REFERENCES pos.receipts(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    error text,
    created_by_id uuid NOT NULL REFERENCES shared.users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    created_at timestamptz(6) NOT NULL DEFAULT now(),
    CONSTRAINT farm_transfer_status_valid CHECK (
        (status = 'PENDING' AND receipt_id IS NULL AND error IS NULL) OR
        (status = 'FAILED' AND receipt_id IS NULL AND error IS NOT NULL) OR
        (status = 'COMPLETED' AND receipt_id IS NOT NULL AND error IS NULL)
    )
);
CREATE INDEX farm_transfers_cycle_id_status_idx ON pos.farm_transfers(cycle_id, status);

-- Only the closed-cycle export is exposed to POS, without access to Farm's underlying tables.
CREATE VIEW pos.farm_transfer_sources AS
SELECT c.id, concat(p.code, ' · ', v.variety_name, ' · ', c.planned_on) AS label,
       c.closed_on, h.usable_kg,
       round(coalesce(f.total_cost, 0) / h.usable_kg, 6) AS unit_cost
FROM farm.cycles c
JOIN farm.plots p ON p.id = c.plot_id
JOIN farm.varieties v ON v.id = c.variety_id
JOIN (SELECT cycle_id, sum(usable_kg) AS usable_kg FROM farm.harvests GROUP BY cycle_id HAVING sum(usable_kg) > 0) h ON h.cycle_id = c.id
LEFT JOIN (SELECT cycle_id, sum(amount_thb) AS total_cost FROM farm.costs GROUP BY cycle_id) f ON f.cycle_id = c.id
WHERE c.closed_on IS NOT NULL;

-- Share the existing Farm cycle lock without granting POS write access to Farm.
CREATE FUNCTION pos.lock_farm_transfer_cycle(cycle uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
    PERFORM id FROM farm.cycles WHERE id = cycle AND closed_on IS NOT NULL FOR UPDATE;
    RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION pos.lock_farm_transfer_cycle(uuid) FROM PUBLIC;

CREATE VIEW farm.transferred_cycles AS
SELECT DISTINCT cycle_id FROM pos.farm_transfers WHERE status = 'COMPLETED';

-- Backdated costs remain possible until the first completed transfer.
CREATE FUNCTION farm.guard_transferred_cost() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE target uuid;
BEGIN
    target := CASE WHEN TG_OP = 'DELETE' THEN OLD.cycle_id ELSE NEW.cycle_id END;
    IF TG_OP = 'UPDATE' AND OLD.cycle_id <> NEW.cycle_id THEN
        RAISE EXCEPTION 'Cost cannot move between cycles' USING ERRCODE = '23514';
    END IF;
    PERFORM id FROM farm.cycles WHERE id = target FOR UPDATE;
    IF EXISTS (SELECT 1 FROM farm.transferred_cycles WHERE cycle_id = target) THEN
        RAISE EXCEPTION 'Transferred cycle costs are final' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION farm.guard_transferred_cost() FROM PUBLIC;
CREATE TRIGGER transferred_cost_guard BEFORE INSERT OR UPDATE OR DELETE ON farm.costs
FOR EACH ROW EXECUTE FUNCTION farm.guard_transferred_cost();
