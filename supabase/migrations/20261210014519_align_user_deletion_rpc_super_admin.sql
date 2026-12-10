-- Align user deletion authorization with the canonical super_admin role.
-- The live RPC previously checked the legacy role_code = 'owner', which
-- rejected the active Super Admin account before deletion could proceed.

DO $migration$
DECLARE
    v_definition text;
    v_legacy_predicate text := 'lower(r.role_code) = ''owner''';
    v_canonical_predicate text := 'lower(r.role_code) = ''super_admin''';
    v_occurrences integer;
BEGIN
    SELECT pg_catalog.pg_get_functiondef(p.oid)
    INTO v_definition
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'request_user_deletion'
      AND pg_catalog.pg_get_function_identity_arguments(p.oid)
          = 'p_target_user_id uuid, p_actor_user_id uuid';

    IF v_definition IS NULL THEN
        RAISE EXCEPTION 'Function public.request_user_deletion(uuid, uuid) not found';
    END IF;

    v_occurrences :=
        (pg_catalog.length(v_definition)
         - pg_catalog.length(pg_catalog.replace(v_definition, v_legacy_predicate, '')))
        / pg_catalog.length(v_legacy_predicate);

    IF v_occurrences <> 3 THEN
        RAISE EXCEPTION
            'Expected 3 legacy Owner role predicates in request_user_deletion, found %; migration aborted',
            v_occurrences;
    END IF;

    v_definition := pg_catalog.replace(
        v_definition,
        v_legacy_predicate,
        v_canonical_predicate
    );

    v_definition := pg_catalog.replace(
        v_definition,
        'Aktor bukan Owner aktif',
        'Aktor bukan Super Admin aktif'
    );

    v_definition := pg_catalog.replace(
        v_definition,
        'Owner aktif terakhir tidak dapat dihapus',
        'Super Admin aktif terakhir tidak dapat dihapus'
    );

    EXECUTE v_definition;
END;
$migration$;
