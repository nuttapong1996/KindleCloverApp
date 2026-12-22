BEGIN;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "farm";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "pos";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "shared";

-- CreateEnum
CREATE TYPE "shared"."UserRole" AS ENUM ('OWNER', 'MEMBER');

-- CreateEnum
CREATE TYPE "shared"."NotificationState" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "farm"."PlotMethod" AS ENUM ('SOIL', 'HYDRO');

-- CreateEnum
CREATE TYPE "farm"."ActivityKind" AS ENUM ('WATERING', 'FERTILIZING', 'PH_EC', 'OTHER');

-- CreateEnum
CREATE TYPE "farm"."FarmCostCategory" AS ENUM ('MATERIAL', 'WATER', 'ELECTRICITY', 'TRANSPORT');

-- CreateEnum
CREATE TYPE "pos"."BaseUnit" AS ENUM ('PIECE', 'BOX', 'PACK', 'KG');

-- CreateEnum
CREATE TYPE "pos"."MovementType" AS ENUM ('RECEIPT', 'SALE', 'VOID', 'ADJUSTMENT', 'WASTE');

-- CreateEnum
CREATE TYPE "pos"."ReceiptSource" AS ENUM ('PURCHASE', 'SELF_PRODUCED', 'FARM_TRANSFER', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "pos"."FeeType" AS ENUM ('PERCENT', 'FIXED');

-- CreateEnum
CREATE TYPE "pos"."SaleStatus" AS ENUM ('PAID', 'VOIDED');

-- CreateEnum
CREATE TYPE "pos"."PaymentMethod" AS ENUM ('CASH', 'TRANSFER');

-- CreateEnum
CREATE TYPE "pos"."CashDirection" AS ENUM ('INCOME', 'EXPENSE');

-- CreateTable
CREATE TABLE "shared"."users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "password_hash" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "role" "shared"."UserRole" NOT NULL DEFAULT 'MEMBER',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm"."varieties" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "crop_name" TEXT NOT NULL,
    "variety_name" TEXT NOT NULL,
    "harvest_days" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "varieties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm"."plots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "method" "farm"."PlotMethod" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm"."cycles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "variety_id" UUID NOT NULL,
    "plot_id" UUID NOT NULL,
    "planned_on" DATE NOT NULL,
    "sown_on" DATE,
    "transplanted_on" DATE,
    "harvest_days" INTEGER NOT NULL,
    "expected_harvest_on" DATE,
    "closed_on" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cycles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm"."activities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cycle_id" UUID NOT NULL,
    "on_date" DATE NOT NULL,
    "kind" "farm"."ActivityKind" NOT NULL,
    "note" TEXT,
    "ph" DECIMAL(4,2),
    "ec_ms_cm" DECIMAL(8,3),
    "fertilizer_note" TEXT,
    "created_by_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm"."costs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cycle_id" UUID NOT NULL,
    "on_date" DATE NOT NULL,
    "category" "farm"."FarmCostCategory" NOT NULL,
    "amount_thb" DECIMAL(12,2) NOT NULL,
    "note" TEXT,
    "created_by_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "costs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm"."harvests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cycle_id" UUID NOT NULL,
    "on_date" DATE NOT NULL,
    "usable_kg" DECIMAL(12,3) NOT NULL,
    "lost_kg" DECIMAL(12,3) NOT NULL,
    "created_by_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "harvests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm"."tasks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cycle_id" UUID,
    "title" TEXT NOT NULL,
    "assignee_id" UUID,
    "due_at" TIMESTAMPTZ(6) NOT NULL,
    "done_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm"."notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "task_id" UUID NOT NULL,
    "due_at" TIMESTAMPTZ(6) NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'DISCORD',
    "state" "shared"."NotificationState" NOT NULL DEFAULT 'PENDING',
    "claimed_at" TIMESTAMPTZ(6),
    "sent_at" TIMESTAMPTZ(6),
    "message_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."products" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category_id" UUID NOT NULL,
    "base_unit" "pos"."BaseUnit" NOT NULL,
    "price_thb" DECIMAL(16,6) NOT NULL,
    "min_stock" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "image_url" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."stock_balances" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "avg_unit_cost" DECIMAL(24,12) NOT NULL DEFAULT 0,
    "inventory_value" DECIMAL(24,6) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."stock_movements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "type" "pos"."MovementType" NOT NULL,
    "quantity_delta" DECIMAL(12,3) NOT NULL,
    "value_delta" DECIMAL(24,6) NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_id" UUID NOT NULL,
    "source_line" INTEGER NOT NULL,
    "request_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."receipts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "receipt_no" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL,
    "source" "pos"."ReceiptSource" NOT NULL,
    "reference" TEXT,
    "request_id" UUID NOT NULL,
    "request_hash" TEXT NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."receipt_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "receipt_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_cost" DECIMAL(16,6) NOT NULL,
    "allocated_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "receipt_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."sales_channels" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "fee_type" "pos"."FeeType",
    "fee_rate" DECIMAL(12,4),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."sales" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "bill_no" TEXT NOT NULL,
    "sold_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "pos"."SaleStatus" NOT NULL DEFAULT 'PAID',
    "channel_id" UUID NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "fee" DECIMAL(12,2) NOT NULL,
    "cogs" DECIMAL(24,6) NOT NULL,
    "request_id" UUID NOT NULL,
    "request_hash" TEXT NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."sale_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "sale_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "product_name_snapshot" TEXT NOT NULL,
    "sku_snapshot" TEXT NOT NULL,
    "unit_snapshot" "pos"."BaseUnit" NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_price" DECIMAL(16,6) NOT NULL,
    "line_discount" DECIMAL(12,2) NOT NULL,
    "line_total" DECIMAL(12,2) NOT NULL,
    "cogs" DECIMAL(24,6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sale_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "sale_id" UUID NOT NULL,
    "method" "pos"."PaymentMethod" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "tendered_amount" DECIMAL(12,2),
    "change_amount" DECIMAL(12,2),
    "reference" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."voids" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "sale_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "voided_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voids_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."income_expense" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "direction" "pos"."CashDirection" NOT NULL,
    "category" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "on_date" DATE NOT NULL,
    "source_type" TEXT,
    "source_id" UUID,
    "note" TEXT,
    "created_by_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "income_expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos"."notification_outbox" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" TEXT NOT NULL,
    "deduplication_key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "state" "shared"."NotificationState" NOT NULL DEFAULT 'PENDING',
    "claimed_at" TIMESTAMPTZ(6),
    "sent_at" TIMESTAMPTZ(6),
    "message_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "shared"."users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "varieties_crop_name_variety_name_key" ON "farm"."varieties"("crop_name", "variety_name");

-- CreateIndex
CREATE UNIQUE INDEX "plots_code_key" ON "farm"."plots"("code");

-- CreateIndex
CREATE INDEX "cycles_variety_id_idx" ON "farm"."cycles"("variety_id");

-- CreateIndex
CREATE INDEX "cycles_plot_id_closed_on_idx" ON "farm"."cycles"("plot_id", "closed_on");

-- CreateIndex
CREATE INDEX "cycles_closed_on_expected_harvest_on_idx" ON "farm"."cycles"("closed_on", "expected_harvest_on");

-- CreateIndex
CREATE UNIQUE INDEX "activities_request_id_key" ON "farm"."activities"("request_id");

-- CreateIndex
CREATE INDEX "activities_cycle_id_on_date_idx" ON "farm"."activities"("cycle_id", "on_date");

-- CreateIndex
CREATE UNIQUE INDEX "costs_request_id_key" ON "farm"."costs"("request_id");

-- CreateIndex
CREATE INDEX "costs_cycle_id_on_date_idx" ON "farm"."costs"("cycle_id", "on_date");

-- CreateIndex
CREATE UNIQUE INDEX "harvests_request_id_key" ON "farm"."harvests"("request_id");

-- CreateIndex
CREATE INDEX "harvests_cycle_id_on_date_idx" ON "farm"."harvests"("cycle_id", "on_date");

-- CreateIndex
CREATE INDEX "tasks_done_at_due_at_idx" ON "farm"."tasks"("done_at", "due_at");

-- CreateIndex
CREATE INDEX "tasks_cycle_id_idx" ON "farm"."tasks"("cycle_id");

-- CreateIndex
CREATE INDEX "tasks_assignee_id_done_at_idx" ON "farm"."tasks"("assignee_id", "done_at");

-- CreateIndex
CREATE INDEX "notifications_state_due_at_idx" ON "farm"."notifications"("state", "due_at");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_task_id_due_at_channel_key" ON "farm"."notifications"("task_id", "due_at", "channel");

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_key" ON "pos"."categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "products_sku_key" ON "pos"."products"("sku");

-- CreateIndex
CREATE INDEX "products_category_id_active_idx" ON "pos"."products"("category_id", "active");

-- CreateIndex
CREATE UNIQUE INDEX "stock_balances_product_id_key" ON "pos"."stock_balances"("product_id");

-- CreateIndex
CREATE INDEX "stock_movements_product_id_created_at_idx" ON "pos"."stock_movements"("product_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movements_request_id_idx" ON "pos"."stock_movements"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_movements_source_type_source_id_source_line_key" ON "pos"."stock_movements"("source_type", "source_id", "source_line");

-- CreateIndex
CREATE UNIQUE INDEX "receipts_receipt_no_key" ON "pos"."receipts"("receipt_no");

-- CreateIndex
CREATE UNIQUE INDEX "receipts_request_id_key" ON "pos"."receipts"("request_id");

-- CreateIndex
CREATE INDEX "receipts_received_at_idx" ON "pos"."receipts"("received_at");

-- CreateIndex
CREATE INDEX "receipt_items_receipt_id_idx" ON "pos"."receipt_items"("receipt_id");

-- CreateIndex
CREATE INDEX "receipt_items_product_id_idx" ON "pos"."receipt_items"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "sales_channels_name_key" ON "pos"."sales_channels"("name");

-- CreateIndex
CREATE UNIQUE INDEX "sales_bill_no_key" ON "pos"."sales"("bill_no");

-- CreateIndex
CREATE UNIQUE INDEX "sales_request_id_key" ON "pos"."sales"("request_id");

-- CreateIndex
CREATE INDEX "sales_sold_at_idx" ON "pos"."sales"("sold_at");

-- CreateIndex
CREATE INDEX "sales_channel_id_sold_at_idx" ON "pos"."sales"("channel_id", "sold_at");

-- CreateIndex
CREATE INDEX "sale_items_sale_id_idx" ON "pos"."sale_items"("sale_id");

-- CreateIndex
CREATE INDEX "sale_items_product_id_idx" ON "pos"."sale_items"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_sale_id_key" ON "pos"."payments"("sale_id");

-- CreateIndex
CREATE UNIQUE INDEX "voids_sale_id_key" ON "pos"."voids"("sale_id");

-- CreateIndex
CREATE UNIQUE INDEX "voids_request_id_key" ON "pos"."voids"("request_id");

-- CreateIndex
CREATE INDEX "voids_voided_at_idx" ON "pos"."voids"("voided_at");

-- CreateIndex
CREATE UNIQUE INDEX "income_expense_request_id_key" ON "pos"."income_expense"("request_id");

-- CreateIndex
CREATE INDEX "income_expense_on_date_direction_idx" ON "pos"."income_expense"("on_date", "direction");

-- CreateIndex
CREATE UNIQUE INDEX "income_expense_source_type_source_id_direction_category_key" ON "pos"."income_expense"("source_type", "source_id", "direction", "category");

-- CreateIndex
CREATE UNIQUE INDEX "notification_outbox_deduplication_key_key" ON "pos"."notification_outbox"("deduplication_key");

-- CreateIndex
CREATE INDEX "notification_outbox_state_created_at_idx" ON "pos"."notification_outbox"("state", "created_at");

-- AddForeignKey
ALTER TABLE "farm"."cycles" ADD CONSTRAINT "cycles_variety_id_fkey" FOREIGN KEY ("variety_id") REFERENCES "farm"."varieties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm"."cycles" ADD CONSTRAINT "cycles_plot_id_fkey" FOREIGN KEY ("plot_id") REFERENCES "farm"."plots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm"."activities" ADD CONSTRAINT "activities_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "farm"."cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm"."activities" ADD CONSTRAINT "activities_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "shared"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm"."costs" ADD CONSTRAINT "costs_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "farm"."cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm"."costs" ADD CONSTRAINT "costs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "shared"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm"."harvests" ADD CONSTRAINT "harvests_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "farm"."cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm"."harvests" ADD CONSTRAINT "harvests_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "shared"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm"."tasks" ADD CONSTRAINT "tasks_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "farm"."cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm"."tasks" ADD CONSTRAINT "tasks_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "shared"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm"."notifications" ADD CONSTRAINT "notifications_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "farm"."tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "pos"."categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."stock_balances" ADD CONSTRAINT "stock_balances_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "pos"."products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."stock_movements" ADD CONSTRAINT "stock_movements_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "pos"."products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."stock_movements" ADD CONSTRAINT "stock_movements_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "shared"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."receipts" ADD CONSTRAINT "receipts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "shared"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."receipt_items" ADD CONSTRAINT "receipt_items_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "pos"."receipts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."receipt_items" ADD CONSTRAINT "receipt_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "pos"."products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."sales" ADD CONSTRAINT "sales_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "pos"."sales_channels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."sales" ADD CONSTRAINT "sales_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "shared"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."sale_items" ADD CONSTRAINT "sale_items_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "pos"."sales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."sale_items" ADD CONSTRAINT "sale_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "pos"."products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."payments" ADD CONSTRAINT "payments_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "pos"."sales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."voids" ADD CONSTRAINT "voids_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "pos"."sales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."voids" ADD CONSTRAINT "voids_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "shared"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos"."income_expense" ADD CONSTRAINT "income_expense_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "shared"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Business constraints that Prisma cannot express in its schema.
ALTER TABLE shared.users ADD CONSTRAINT users_normalized_email CHECK (email = lower(btrim(email)) AND email <> '');
ALTER TABLE farm.varieties ADD CONSTRAINT varieties_harvest_days_positive CHECK (harvest_days > 0);
ALTER TABLE farm.cycles ADD CONSTRAINT cycles_harvest_days_positive CHECK (harvest_days > 0);
ALTER TABLE farm.cycles ADD CONSTRAINT cycles_date_order CHECK (
    (transplanted_on IS NULL OR (sown_on IS NOT NULL AND transplanted_on >= sown_on))
    AND (expected_harvest_on IS NULL OR sown_on IS NULL OR expected_harvest_on >= sown_on)
    AND (closed_on IS NULL OR (sown_on IS NOT NULL AND closed_on >= sown_on AND (transplanted_on IS NULL OR closed_on >= transplanted_on)))
);
ALTER TABLE farm.activities ADD CONSTRAINT activities_ph_range CHECK (ph BETWEEN 0 AND 14);
ALTER TABLE farm.activities ADD CONSTRAINT activities_ec_nonnegative CHECK (ec_ms_cm >= 0 AND ec_ms_cm <> 'NaN'::numeric);
ALTER TABLE farm.costs ADD CONSTRAINT costs_amount_positive CHECK (amount_thb > 0 AND amount_thb <> 'NaN'::numeric);
ALTER TABLE farm.harvests ADD CONSTRAINT harvests_weights_valid CHECK (
    usable_kg >= 0 AND lost_kg >= 0 AND usable_kg + lost_kg > 0
    AND usable_kg <> 'NaN'::numeric AND lost_kg <> 'NaN'::numeric
);

ALTER TABLE pos.products ADD CONSTRAINT products_price_stock_valid CHECK (
    price_thb >= 0 AND min_stock >= 0 AND price_thb <> 'NaN'::numeric AND min_stock <> 'NaN'::numeric
);
ALTER TABLE pos.stock_balances ADD CONSTRAINT stock_balances_nonnegative CHECK (
    quantity >= 0 AND inventory_value >= 0 AND avg_unit_cost >= 0
    AND quantity <> 'NaN'::numeric AND inventory_value <> 'NaN'::numeric AND avg_unit_cost <> 'NaN'::numeric
    AND (quantity > 0 OR (inventory_value = 0 AND avg_unit_cost = 0))
);
ALTER TABLE pos.stock_movements ADD CONSTRAINT stock_movements_signs CHECK (
    quantity_delta <> 0 AND quantity_delta <> 'NaN'::numeric AND value_delta <> 'NaN'::numeric
    AND source_line >= 0
    AND ((quantity_delta > 0 AND value_delta >= 0) OR (quantity_delta < 0 AND value_delta <= 0))
    AND (type NOT IN ('RECEIPT', 'VOID') OR quantity_delta > 0)
    AND (type NOT IN ('SALE', 'WASTE') OR quantity_delta < 0)
);
ALTER TABLE pos.receipt_items ADD CONSTRAINT receipt_items_values_valid CHECK (
    quantity > 0 AND unit_cost >= 0 AND allocated_cost >= 0
    AND quantity <> 'NaN'::numeric AND unit_cost <> 'NaN'::numeric AND allocated_cost <> 'NaN'::numeric
);
ALTER TABLE pos.sales_channels ADD CONSTRAINT sales_channels_fee_valid CHECK (
    (fee_type IS NULL AND fee_rate IS NULL) OR
    (fee_type IS NOT NULL AND fee_rate IS NOT NULL AND fee_rate >= 0 AND fee_rate <> 'NaN'::numeric
     AND (fee_type <> 'PERCENT' OR fee_rate <= 100))
);
ALTER TABLE pos.sales ADD CONSTRAINT sales_amounts_valid CHECK (
    subtotal >= 0 AND discount >= 0 AND discount <= subtotal AND total = subtotal - discount
    AND fee >= 0 AND cogs >= 0
    AND subtotal <> 'NaN'::numeric AND discount <> 'NaN'::numeric AND total <> 'NaN'::numeric
    AND fee <> 'NaN'::numeric AND cogs <> 'NaN'::numeric
);
ALTER TABLE pos.sale_items ADD CONSTRAINT sale_items_amounts_valid CHECK (
    quantity > 0 AND unit_price >= 0 AND line_discount >= 0 AND line_total >= 0 AND cogs >= 0
    AND quantity <> 'NaN'::numeric AND unit_price <> 'NaN'::numeric AND line_discount <> 'NaN'::numeric
    AND line_total <> 'NaN'::numeric AND cogs <> 'NaN'::numeric
    AND line_total = round(quantity * unit_price, 2) - line_discount
);
ALTER TABLE pos.payments ADD CONSTRAINT payments_amounts_valid CHECK (
    amount >= 0 AND amount <> 'NaN'::numeric AND (
        (method = 'CASH' AND tendered_amount IS NOT NULL AND change_amount IS NOT NULL
         AND tendered_amount >= amount AND change_amount = tendered_amount - amount
         AND tendered_amount <> 'NaN'::numeric AND change_amount <> 'NaN'::numeric)
        OR (method = 'TRANSFER' AND tendered_amount IS NULL AND change_amount IS NULL)
    )
);
ALTER TABLE pos.voids ADD CONSTRAINT voids_reason_required CHECK (btrim(reason) <> '');
ALTER TABLE pos.income_expense ADD CONSTRAINT income_expense_values_valid CHECK (
    amount > 0 AND amount <> 'NaN'::numeric AND ((source_type IS NULL) = (source_id IS NULL))
);

-- Serialize harvest additions with cycle closing and protect chronological records.
CREATE FUNCTION farm.check_harvest_cycle() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE planting farm.cycles%ROWTYPE;
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.cycle_id IS DISTINCT FROM NEW.cycle_id THEN
        RAISE EXCEPTION 'Harvest cannot move between cycles' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO planting FROM farm.cycles WHERE id = NEW.cycle_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Cycle not found' USING ERRCODE = '23503';
    END IF;
    IF planting.closed_on IS NOT NULL OR planting.sown_on IS NULL
        OR NEW.on_date < planting.sown_on
        OR (planting.transplanted_on IS NOT NULL AND NEW.on_date < planting.transplanted_on) THEN
        RAISE EXCEPTION 'Harvest date or cycle status invalid' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER harvest_cycle_guard BEFORE INSERT OR UPDATE ON farm.harvests
FOR EACH ROW EXECUTE FUNCTION farm.check_harvest_cycle();

CREATE FUNCTION farm.check_cycle_harvest_dates() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.closed_on IS NOT NULL AND NEW.closed_on IS DISTINCT FROM OLD.closed_on THEN
        RAISE EXCEPTION 'Closed cycle cannot be reopened or re-dated without an audited correction' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM farm.harvests h WHERE h.cycle_id = NEW.id AND (
        NEW.sown_on IS NULL OR h.on_date < NEW.sown_on
        OR (NEW.transplanted_on IS NOT NULL AND h.on_date < NEW.transplanted_on)
        OR (NEW.closed_on IS NOT NULL AND h.on_date > NEW.closed_on)
    )) THEN
        RAISE EXCEPTION 'Cycle dates conflict with existing harvest' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER cycle_harvest_date_guard BEFORE UPDATE OF sown_on, transplanted_on, closed_on ON farm.cycles
FOR EACH ROW EXECUTE FUNCTION farm.check_cycle_harvest_dates();

-- Financial history can only be amended via new movements and whole-bill voids.
CREATE FUNCTION pos.reject_history_edit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Financial history is immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER stock_movements_immutable BEFORE UPDATE OR DELETE ON pos.stock_movements
FOR EACH ROW EXECUTE FUNCTION pos.reject_history_edit();
CREATE TRIGGER sale_items_immutable BEFORE UPDATE OR DELETE ON pos.sale_items
FOR EACH ROW EXECUTE FUNCTION pos.reject_history_edit();
CREATE TRIGGER payments_immutable BEFORE UPDATE OR DELETE ON pos.payments
FOR EACH ROW EXECUTE FUNCTION pos.reject_history_edit();
CREATE TRIGGER voids_immutable BEFORE UPDATE OR DELETE ON pos.voids
FOR EACH ROW EXECUTE FUNCTION pos.reject_history_edit();
CREATE TRIGGER sales_no_delete BEFORE DELETE ON pos.sales
FOR EACH ROW EXECUTE FUNCTION pos.reject_history_edit();

CREATE FUNCTION pos.check_sale_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (to_jsonb(NEW) - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'status')
        OR NOT (OLD.status = 'PAID' AND NEW.status = 'VOIDED') THEN
        RAISE EXCEPTION 'Only paid-to-voided status transition is allowed' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER sales_status_only BEFORE UPDATE ON pos.sales
FOR EACH ROW EXECUTE FUNCTION pos.check_sale_update();

COMMIT;
