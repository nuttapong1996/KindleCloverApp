ALTER TYPE pos."MovementType" ADD VALUE 'PRODUCTION_CONSUME';
ALTER TYPE pos."MovementType" ADD VALUE 'PRODUCTION_OUTPUT';
ALTER TABLE pos.stock_movements ADD CONSTRAINT production_movement_signs CHECK (
    (type::text <> 'PRODUCTION_CONSUME' OR quantity_delta < 0)
    AND (type::text <> 'PRODUCTION_OUTPUT' OR quantity_delta > 0)
);

CREATE TYPE pos."RecipeKind" AS ENUM ('BAKERY', 'PACKAGING');
CREATE TABLE pos.recipes (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    kind pos."RecipeKind" NOT NULL DEFAULT 'BAKERY',
    output_product_id uuid NOT NULL REFERENCES pos.products(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    output_unit pos."BaseUnit" NOT NULL,
    expected_yield decimal(12,3) NOT NULL CHECK (expected_yield > 0 AND expected_yield <> 'NaN'),
    request_hash text NOT NULL,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX recipes_output_product_id_idx ON pos.recipes(output_product_id);

CREATE TABLE pos.recipe_ingredients (
    recipe_id uuid NOT NULL REFERENCES pos.recipes(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    product_id uuid NOT NULL REFERENCES pos.products(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    base_unit pos."BaseUnit" NOT NULL,
    quantity decimal(12,3) NOT NULL CHECK (quantity > 0 AND quantity <> 'NaN'),
    PRIMARY KEY (recipe_id, product_id)
);
CREATE INDEX recipe_ingredients_product_id_idx ON pos.recipe_ingredients(product_id);

CREATE TABLE pos.production_batches (
    id uuid PRIMARY KEY,
    recipe_id uuid NOT NULL REFERENCES pos.recipes(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    recipe_name text NOT NULL,
    kind pos."RecipeKind" NOT NULL,
    output_product_id uuid NOT NULL REFERENCES pos.products(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    output_sku text NOT NULL,
    output_name text NOT NULL,
    output_unit pos."BaseUnit" NOT NULL,
    runs integer NOT NULL CHECK (runs > 0),
    expected_yield decimal(12,3) NOT NULL CHECK (expected_yield > 0 AND expected_yield <> 'NaN'),
    good_quantity decimal(12,3) NOT NULL CHECK (good_quantity >= 0 AND good_quantity <> 'NaN'),
    lost_quantity decimal(12,3) NOT NULL CHECK (lost_quantity >= 0 AND lost_quantity <> 'NaN'),
    material_cost decimal(24,6) NOT NULL CHECK (material_cost >= 0 AND material_cost <> 'NaN'),
    supplies_cost decimal(12,2) NOT NULL CHECK (supplies_cost >= 0 AND supplies_cost <> 'NaN'),
    water_cost decimal(12,2) NOT NULL CHECK (water_cost >= 0 AND water_cost <> 'NaN'),
    electricity_cost decimal(12,2) NOT NULL CHECK (electricity_cost >= 0 AND electricity_cost <> 'NaN'),
    transport_cost decimal(12,2) NOT NULL CHECK (transport_cost >= 0 AND transport_cost <> 'NaN'),
    packaging_cost decimal(12,2) NOT NULL CHECK (packaging_cost >= 0 AND packaging_cost <> 'NaN'),
    total_cost decimal(24,6) NOT NULL CHECK (total_cost >= 0 AND total_cost <> 'NaN'),
    request_hash text NOT NULL,
    created_by_id uuid NOT NULL REFERENCES shared.users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    created_at timestamptz(6) NOT NULL DEFAULT now(),
    CHECK (good_quantity + lost_quantity > 0),
    CHECK (kind <> 'PACKAGING' OR good_quantity + lost_quantity = expected_yield),
    CHECK (total_cost = material_cost + supplies_cost + water_cost + electricity_cost + transport_cost + packaging_cost)
);
CREATE INDEX production_batches_recipe_id_idx ON pos.production_batches(recipe_id);
CREATE INDEX production_batches_output_product_id_idx ON pos.production_batches(output_product_id);
CREATE INDEX production_batches_created_at_idx ON pos.production_batches(created_at);

CREATE TABLE pos.production_inputs (
    batch_id uuid NOT NULL REFERENCES pos.production_batches(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    product_id uuid NOT NULL REFERENCES pos.products(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    sku text NOT NULL,
    name text NOT NULL,
    base_unit pos."BaseUnit" NOT NULL,
    quantity decimal(12,3) NOT NULL CHECK (quantity > 0 AND quantity <> 'NaN'),
    cost decimal(24,6) NOT NULL CHECK (cost >= 0 AND cost <> 'NaN'),
    PRIMARY KEY (batch_id, product_id)
);
CREATE INDEX production_inputs_product_id_idx ON pos.production_inputs(product_id);

CREATE TRIGGER production_batches_immutable BEFORE UPDATE OR DELETE ON pos.production_batches
FOR EACH ROW EXECUTE FUNCTION pos.reject_history_edit();
CREATE TRIGGER production_inputs_immutable BEFORE UPDATE OR DELETE ON pos.production_inputs
FOR EACH ROW EXECUTE FUNCTION pos.reject_history_edit();
CREATE TRIGGER recipe_ingredients_immutable BEFORE UPDATE OR DELETE ON pos.recipe_ingredients
FOR EACH ROW EXECUTE FUNCTION pos.reject_history_edit();
CREATE FUNCTION pos.guard_recipe_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Recipe history is immutable' USING ERRCODE = '23514';
    END IF;
    IF (to_jsonb(NEW) - 'active') <> (to_jsonb(OLD) - 'active') THEN
        RAISE EXCEPTION 'Recipe history is immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER recipes_immutable BEFORE UPDATE OR DELETE ON pos.recipes
FOR EACH ROW EXECUTE FUNCTION pos.guard_recipe_update();
