CREATE FUNCTION public.get_signup_departments()
RETURNS TABLE (slug text, name text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.slug, d.name
  FROM public.departments d
  WHERE d.archived = false
  ORDER BY d.sort_order, d.name;
$$;
REVOKE ALL ON FUNCTION public.get_signup_departments() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_signup_departments() TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.get_signup_departments() IS 'Public registration choices only: active department identifiers and names, without leadership or member information.';