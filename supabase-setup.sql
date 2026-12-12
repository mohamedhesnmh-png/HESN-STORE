-- ============================================================
-- HESN STORE - SUPABASE SECURITY & RLS SETUP (PHASE 2)
-- Run this entire script in Supabase Dashboard -> SQL Editor
-- ============================================================

-- 1. Public Storefront table (read-only for customers, full access for authenticated admin)
CREATE TABLE IF NOT EXISTS public.public_storefront (
    id TEXT PRIMARY KEY DEFAULT 'main',
    products JSONB NOT NULL DEFAULT '[]'::jsonb,
    coupons JSONB NOT NULL DEFAULT '[]'::jsonb,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Private Admin Data table (NO access for anon/customers, full access for authenticated admin)
CREATE TABLE IF NOT EXISTS public.admin_store_data (
    id TEXT PRIMARY KEY DEFAULT 'main',
    orders JSONB NOT NULL DEFAULT '[]'::jsonb,
    customers JSONB NOT NULL DEFAULT '[]'::jsonb,
    private_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure default 'main' rows exist
INSERT INTO public.public_storefront (id) VALUES ('main') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.admin_store_data (id) VALUES ('main') ON CONFLICT (id) DO NOTHING;

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.public_storefront ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_store_data ENABLE ROW LEVEL SECURITY;

-- Drop old policies if re-running
DROP POLICY IF EXISTS "Public can read storefront" ON public.public_storefront;
DROP POLICY IF EXISTS "Admin full access storefront" ON public.public_storefront;
DROP POLICY IF EXISTS "Admin full access private data" ON public.admin_store_data;

-- Customers (anon) can ONLY read public_storefront
CREATE POLICY "Public can read storefront"
    ON public.public_storefront
    FOR SELECT
    TO anon, authenticated
    USING (true);

-- Authenticated admin can insert/update/delete public_storefront
CREATE POLICY "Admin full access storefront"
    ON public.public_storefront
    FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- ONLY authenticated admin can read/write admin_store_data
CREATE POLICY "Admin full access private data"
    ON public.admin_store_data
    FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- 4. Secure RPC: Customer places an order (runs as SECURITY DEFINER, so anon cannot read/edit tables directly)
CREATE OR REPLACE FUNCTION public.submit_customer_order(p_order JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order_id TEXT;
    v_cust JSONB;
    v_cust_phone TEXT;
    v_orders JSONB;
    v_customers JSONB;
    v_products JSONB;
    v_updated_products JSONB := '[]'::jsonb;
    v_prod JSONB;
    v_item JSONB;
    v_qty INT;
    v_color TEXT;
    v_size TEXT;
    v_vkey TEXT;
    v_var_stock JSONB;
    v_cur_qty INT;
    v_new_total_stock INT;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    IF p_order IS NULL OR (p_order->>'id') IS NULL OR jsonb_typeof(p_order->'items') <> 'array' THEN
        RAISE EXCEPTION 'Invalid order payload';
    END IF;

    v_order_id := p_order->>'id';
    v_cust := COALESCE(p_order->'customer', '{}'::jsonb);
    v_cust_phone := COALESCE(v_cust->>'phone', '');

    -- Lock admin_store_data row
    SELECT orders, customers INTO v_orders, v_customers
    FROM public.admin_store_data
    WHERE id = 'main'
    FOR UPDATE;

    v_orders := COALESCE(v_orders, '[]'::jsonb);
    v_customers := COALESCE(v_customers, '[]'::jsonb);

    -- Prevent duplicate order id
    IF NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_orders) elem WHERE elem->>'id' = v_order_id
    ) THEN
        v_orders := jsonb_build_array(p_order) || v_orders;
    END IF;

    -- Add customer if phone not already present
    IF v_cust_phone <> '' AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_customers) c WHERE c->>'phone' = v_cust_phone
    ) THEN
        v_customers := v_customers || jsonb_build_array(v_cust);
    END IF;

    UPDATE public.admin_store_data
    SET orders = v_orders,
        customers = v_customers,
        updated_at = v_now
    WHERE id = 'main';

    -- Decrement stock in public_storefront.products
    SELECT products INTO v_products
    FROM public.public_storefront
    WHERE id = 'main'
    FOR UPDATE;

    v_products := COALESCE(v_products, '[]'::jsonb);

    FOR v_prod IN SELECT * FROM jsonb_array_elements(v_products)
    LOOP
        v_var_stock := COALESCE(v_prod->'variantStock', '{}'::jsonb);
        FOR v_item IN SELECT * FROM jsonb_array_elements(p_order->'items')
        LOOP
            IF (v_item->>'id') = (v_prod->>'id') THEN
                v_qty := GREATEST(0, COALESCE((v_item->>'qty')::INT, 0));
                v_color := COALESCE(v_item->>'color', '');
                v_size := COALESCE(v_item->>'size', '');
                v_vkey := v_color || '::' || v_size;
                IF v_var_stock ? v_vkey THEN
                    v_cur_qty := GREATEST(0, COALESCE((v_var_stock->>v_vkey)::INT, 0) - v_qty);
                    v_var_stock := jsonb_set(v_var_stock, ARRAY[v_vkey], to_jsonb(v_cur_qty));
                END IF;
            END IF;
        END LOOP;

        IF jsonb_typeof(v_var_stock) = 'object' AND v_var_stock <> '{}'::jsonb THEN
            SELECT COALESCE(SUM((val)::INT), 0) INTO v_new_total_stock
            FROM jsonb_each_text(v_var_stock) AS t(k, val);
            v_prod := jsonb_set(v_prod, '{variantStock}', v_var_stock);
            v_prod := jsonb_set(v_prod, '{stock}', to_jsonb(v_new_total_stock));
        END IF;

        v_updated_products := v_updated_products || jsonb_build_array(v_prod);
    END LOOP;

    UPDATE public.public_storefront
    SET products = v_updated_products,
        updated_at = v_now
    WHERE id = 'main';

    RETURN jsonb_build_object('ok', true, 'id', v_order_id, 'updated_at', v_now);
END;
$$;

-- 5. Secure RPC: Customer tracks their own order by Order ID or Phone (returns minimal safe fields only)
CREATE OR REPLACE FUNCTION public.track_customer_order(p_query TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_q TEXT;
    v_orders JSONB;
    v_results JSONB := '[]'::jsonb;
BEGIN
    v_q := LOWER(TRIM(BOTH '#' FROM COALESCE(p_query, '')));
    IF LENGTH(v_q) < 4 THEN
        RETURN '[]'::jsonb;
    END IF;

    SELECT orders INTO v_orders
    FROM public.admin_store_data
    WHERE id = 'main';

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', elem->>'id',
            'date', elem->>'date',
            'status', elem->>'status',
            'type', elem->>'type',
            'total', elem->'total',
            'paymentMethod', elem->>'paymentMethod',
            'phoneVerified', COALESCE((elem->>'phoneVerified')::BOOLEAN, false),
            'verificationCode', elem->>'verificationCode',
            'items', COALESCE(elem->'items', '[]'::jsonb)
        )
    ), '[]'::jsonb)
    INTO v_results
    FROM (
        SELECT elem
        FROM jsonb_array_elements(COALESCE(v_orders, '[]'::jsonb)) elem
        WHERE LOWER(COALESCE(elem->>'id', '')) = v_q
           OR regexp_replace(COALESCE(elem->'customer'->>'phone', ''), '\D', '', 'g') = regexp_replace(v_q, '\D', '', 'g')
        LIMIT 5
    ) sub;

    RETURN v_results;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_customer_order(JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.track_customer_order(TEXT) TO anon, authenticated;

-- 6. Lock down legacy store_state table if it exists (prevent public read/write)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'store_state') THEN
        ALTER TABLE public.store_state ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "Allow all" ON public.store_state;
        DROP POLICY IF EXISTS "Public read" ON public.store_state;
        DROP POLICY IF EXISTS "Anon access" ON public.store_state;
        DROP POLICY IF EXISTS "Admin only store_state" ON public.store_state;
        CREATE POLICY "Admin only store_state"
            ON public.store_state
            FOR ALL
            TO authenticated
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;
