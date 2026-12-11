CREATE OR REPLACE FUNCTION public.enforce_purchase_order_supplier_product_mapping()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_supplier_id uuid;
  v_variant_product_id uuid;
  v_minimum_order_quantity numeric;
BEGIN
  SELECT po.supplier_id
    INTO v_supplier_id
  FROM public.purchase_orders po
  WHERE po.id = NEW.purchase_order_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase Order tidak ditemukan.';
  END IF;

  SELECT pv.product_id
    INTO v_variant_product_id
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  WHERE pv.id = NEW.product_variant_id
    AND pv.is_active = TRUE
    AND p.is_active = TRUE
    AND p.product_type = 'goods';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Varian produk tidak ditemukan, tidak aktif, atau bukan barang.';
  END IF;

  IF NEW.product_id IS DISTINCT FROM v_variant_product_id THEN
    RAISE EXCEPTION 'Produk pada item PO tidak sesuai dengan varian yang dipilih.';
  END IF;

  SELECT ps.minimum_order_quantity
    INTO v_minimum_order_quantity
  FROM public.product_suppliers ps
  WHERE ps.supplier_id = v_supplier_id
    AND ps.product_id = v_variant_product_id
    AND ps.is_active = TRUE
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SKU tidak terdaftar pada katalog aktif supplier untuk Purchase Order ini.';
  END IF;

  IF NEW.quantity < COALESCE(v_minimum_order_quantity, 1) THEN
    RAISE EXCEPTION 'Kuantitas PO berada di bawah minimum order supplier (%).',
      COALESCE(v_minimum_order_quantity, 1);
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.validate_goods_receipt_serialized_identity_before_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_item record;
  v_unit_count bigint;
  v_required_identifier_type text;
BEGIN
  IF NEW.status IS DISTINCT FROM 'posted'
     OR OLD.status = 'posted' THEN
    RETURN NEW;
  END IF;

  FOR v_item IN
    SELECT
      gri.id,
      gri.quantity_received,
      p.tracking_type,
      p.product_name
    FROM public.goods_receipt_items gri
    JOIN public.purchase_order_items poi
      ON poi.id = gri.purchase_order_item_id
    JOIN public.product_variants pv
      ON pv.id = poi.product_variant_id
    JOIN public.products p
      ON p.id = pv.product_id
    WHERE gri.goods_receipt_id = NEW.id
  LOOP
    IF v_item.tracking_type NOT IN ('imei', 'serial') THEN
      CONTINUE;
    END IF;

    IF v_item.quantity_received <> trunc(v_item.quantity_received) THEN
      RAISE EXCEPTION 'Kuantitas produk IMEI/Serial harus bilangan bulat: %.',
        v_item.product_name;
    END IF;

    SELECT count(*)
      INTO v_unit_count
    FROM public.goods_receipt_units gru
    WHERE gru.goods_receipt_item_id = v_item.id;

    IF v_unit_count <> v_item.quantity_received THEN
      RAISE EXCEPTION
        'Identitas unit % harus lengkap: jumlah unit % tidak sama dengan kuantitas penerimaan %.',
        v_item.product_name, v_unit_count, v_item.quantity_received;
    END IF;

    v_required_identifier_type :=
      CASE v_item.tracking_type
        WHEN 'imei' THEN 'IMEI_1'
        ELSE 'SERIAL_NUMBER'
      END;

    IF EXISTS (
      SELECT 1
      FROM public.goods_receipt_units gru
      WHERE gru.goods_receipt_item_id = v_item.id
        AND (
          SELECT count(*)
          FROM public.goods_receipt_unit_identifiers gri
          WHERE gri.goods_receipt_unit_id = gru.id
            AND gri.identifier_type = v_required_identifier_type
        ) <> 1
    ) THEN
      RAISE EXCEPTION
        'Setiap unit % wajib memiliki tepat satu identifier %.',
        v_item.product_name, v_required_identifier_type;
    END IF;

    IF v_item.tracking_type = 'imei' AND EXISTS (
      SELECT 1
      FROM public.goods_receipt_units gru
      JOIN public.goods_receipt_unit_identifiers gri
        ON gri.goods_receipt_unit_id = gru.id
      WHERE gru.goods_receipt_item_id = v_item.id
        AND gri.identifier_type NOT IN ('IMEI_1', 'IMEI_2')
    ) THEN
      RAISE EXCEPTION 'Identifier serial tidak boleh digunakan pada produk IMEI.';
    END IF;

    IF v_item.tracking_type = 'serial' AND EXISTS (
      SELECT 1
      FROM public.goods_receipt_units gru
      JOIN public.goods_receipt_unit_identifiers gri
        ON gri.goods_receipt_unit_id = gru.id
      WHERE gru.goods_receipt_item_id = v_item.id
        AND gri.identifier_type <> 'SERIAL_NUMBER'
    ) THEN
      RAISE EXCEPTION 'Identifier IMEI tidak boleh digunakan pada produk Serial.';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_validate_goods_receipt_serialized_identity
  ON public.goods_receipts;

CREATE TRIGGER trg_validate_goods_receipt_serialized_identity
BEFORE UPDATE OF status ON public.goods_receipts
FOR EACH ROW
EXECUTE FUNCTION public.validate_goods_receipt_serialized_identity_before_post();

REVOKE ALL ON FUNCTION public.enforce_purchase_order_supplier_product_mapping()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_goods_receipt_serialized_identity_before_post()
  FROM PUBLIC, anon, authenticated;
