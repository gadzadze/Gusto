ALTER TABLE "orders" ADD COLUMN "reference" text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE "orders" o
SET "reference" = to_char(o."created_at" AT TIME ZONE COALESCE(s."timezone", 'UTC'), 'YYMMDD') || '-' || lpad(o."number"::text, 4, '0')
FROM "organizations" s
WHERE s."id" = o."supplier_org_id";--> statement-breakpoint
CREATE UNIQUE INDEX "orders_reference_key" ON "orders" USING btree ("reference");--> statement-breakpoint
CREATE FUNCTION "orders_set_reference"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."reference" := to_char(
    now() AT TIME ZONE COALESCE((SELECT "timezone" FROM "organizations" WHERE "id" = NEW."supplier_org_id"), 'UTC'),
    'YYMMDD'
  ) || '-' || lpad(NEW."number"::text, 4, '0');
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "orders_set_reference" BEFORE INSERT ON "orders" FOR EACH ROW EXECUTE FUNCTION "orders_set_reference"();--> statement-breakpoint
CREATE FUNCTION "orders_keep_reference"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."reference" IS DISTINCT FROM OLD."reference" THEN
    RAISE EXCEPTION 'orders.reference is immutable';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "orders_keep_reference" BEFORE UPDATE ON "orders" FOR EACH ROW EXECUTE FUNCTION "orders_keep_reference"();
