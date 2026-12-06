-- The two triggers added in 0040 look up "organizations" by name, so pin their search path (Supabase advisor 0011).
ALTER FUNCTION "public"."orders_set_reference"() SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION "public"."orders_keep_reference"() SET search_path = public, pg_temp;
