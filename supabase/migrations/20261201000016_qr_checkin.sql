-- =====================================================================
-- Check-in per QR-Code (USB-Scanner am Tablet/Empfang)
-- Der QR-Code enthält den persönlichen Termin-Link (/t/<public_token>).
-- Am Selbst-Check-in-Tablet (ohne Login) wird damit eingecheckt – nur Termine von heute,
-- nur in der Praxis des Tablet-Schlüssels, frühestens X Minuten vorher.
-- =====================================================================
create or replace function public.self_check_in_by_token(p_token uuid, p_appt uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p public.practices%rowtype;
  v_a public.appointments%rowtype;
  v_today date;
begin
  select * into v_p from public.practices where checkin_token = p_token;
  if not found or not v_p.self_checkin_enabled then return jsonb_build_object('result', 'deaktiviert'); end if;

  select * into v_a from public.appointments where public_token = p_appt and practice_id = v_p.id;
  v_today := (now() at time zone v_p.timezone)::date;
  if not found or (v_a.starts_at at time zone v_p.timezone)::date <> v_today
     or v_a.status not in ('geplant', 'bestaetigt', 'eingecheckt') or v_a.location_kind <> 'praxis' then
    return jsonb_build_object('result', 'nicht_gefunden');
  end if;

  if v_a.status = 'eingecheckt' then
    return jsonb_build_object('result', 'bereits', 'ticket', v_a.ticket_number, 'karte', private.needs_insurance_card(v_a.patient_id, v_p.timezone),
      'time', to_char(v_a.starts_at at time zone v_p.timezone, 'HH24:MI'));
  end if;
  if v_a.starts_at > now() + make_interval(mins => v_p.self_checkin_early_minutes) then
    return jsonb_build_object('result', 'zu_frueh', 'time', to_char(v_a.starts_at at time zone v_p.timezone, 'HH24:MI'),
      'ab', to_char((v_a.starts_at - make_interval(mins => v_p.self_checkin_early_minutes)) at time zone v_p.timezone, 'HH24:MI'));
  end if;

  update public.appointments set status = 'eingecheckt', self_checked_in = true where id = v_a.id returning * into v_a;
  return jsonb_build_object('result', 'ok', 'ticket', v_a.ticket_number, 'karte', private.needs_insurance_card(v_a.patient_id, v_p.timezone),
    'time', to_char(v_a.starts_at at time zone v_p.timezone, 'HH24:MI'));
end $$;
revoke execute on function public.self_check_in_by_token(uuid, uuid) from public;
grant execute on function public.self_check_in_by_token(uuid, uuid) to anon, authenticated;
