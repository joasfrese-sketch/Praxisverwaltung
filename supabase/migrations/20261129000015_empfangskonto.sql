-- =====================================================================
-- Gemeinsames Empfangs-Konto: ein Login, den alle am Empfang nutzen.
-- Rolle 'empfang': Termine, Check-in, Patienten-Stammdaten, Warteliste, Aufgaben, Chat –
-- keine medizinischen Inhalte, keine Einstellungen/Personalverwaltung.
-- Angelegt und gepflegt vom Admin im Personalbereich (ohne E-Mail-Bestätigung).
-- =====================================================================

-- Online-Buchungen: Empfang bestätigt „gesehen“
alter table public.appointments add column online_reviewed_at timestamptz;

create or replace function private.create_login(p_email text, p_password text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := gen_random_uuid();
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current,
    phone_change, phone_change_token, reauthentication_token, is_sso_user, is_anonymous
  ) values (
    '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', p_email,
    extensions.crypt(p_password, extensions.gen_salt('bf', 10)), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('sub', v_uid::text, 'email', p_email, 'email_verified', true, 'phone_verified', false),
    now(), now(), '', '', '', '', '', '', '', '', false, false
  );
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_uid, v_uid::text, 'email',
    jsonb_build_object('sub', v_uid::text, 'email', p_email, 'email_verified', true, 'phone_verified', false), now(), now(), now());
  return v_uid;
end $$;
revoke execute on function private.create_login(text, text) from public, anon, authenticated;

-- Admin legt das Empfangs-Konto an. Ergebnis: 'ok' | 'kein_admin' | 'existiert' | 'email_ungueltig' | 'email_vergeben' | 'passwort_kurz'
create or replace function public.create_reception_account(p_practice uuid, p_email text, p_password text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_uid uuid;
begin
  if not private.is_admin(p_practice) then return 'kein_admin'; end if;
  if exists (select 1 from public.staff where practice_id = p_practice and role = 'empfang' and active) then return 'existiert'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return 'email_ungueltig'; end if;
  if length(coalesce(p_password, '')) < 10 then return 'passwort_kurz'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then return 'email_vergeben'; end if;
  v_uid := private.create_login(v_email, p_password);
  insert into public.staff (practice_id, user_id, role, is_admin, first_name, last_name, email, color, can_read_medical, online_bookable)
  values (p_practice, v_uid, 'empfang', false, 'Empfang', '(gemeinsam)', v_email, '#64748b', false, false);
  return 'ok';
end $$;

-- Admin setzt ein neues Passwort für das Empfangs-Konto (z. B. wenn jemand das Team verlässt)
create or replace function public.set_reception_password(p_staff uuid, p_password text)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.staff%rowtype;
begin
  select * into v from public.staff where id = p_staff;
  if not found or v.role <> 'empfang' or not private.is_admin(v.practice_id) then return 'kein_admin'; end if;
  if length(coalesce(p_password, '')) < 10 then return 'passwort_kurz'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now() where id = v.user_id;
  -- alle angemeldeten Geräte abmelden
  delete from auth.refresh_tokens where user_id::text = v.user_id::text;
  delete from auth.sessions where user_id = v.user_id;
  return 'ok';
end $$;

revoke execute on function public.create_reception_account(uuid, text, text) from public, anon;
revoke execute on function public.set_reception_password(uuid, text) from public, anon;
grant execute on function public.create_reception_account(uuid, text, text) to authenticated;
grant execute on function public.set_reception_password(uuid, text) to authenticated;

-- Absage → auch das Empfangs-Konto informieren (frei gewordener Slot)
create or replace function private.notify_reception_on_cancel()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tz text; v_pat text;
begin
  if new.status = 'abgesagt' and old.status is distinct from 'abgesagt' then
    select timezone into v_tz from public.practices where id = new.practice_id;
    select last_name || ', ' || first_name into v_pat from public.patients where id = new.patient_id;
    insert into public.notifications (practice_id, recipient_staff_id, kind, title, body, appointment_id)
    select new.practice_id, s.id, 'absage', 'Termin abgesagt: ' || v_pat,
           private.fmt_ts(new.starts_at, v_tz) || ' – Slot ist frei (Warteliste prüfen)', new.id
    from public.staff s
    where s.practice_id = new.practice_id and s.active and s.role = 'empfang'
      and s.id is distinct from private.my_staff_id(new.practice_id);
  end if;
  return new;
end $$;
create trigger appointments_notify_reception after update of status on public.appointments
  for each row execute function private.notify_reception_on_cancel();

-- Online-Buchung: Meldung auch an das Empfangs-Konto
create or replace function public.online_book(
  p_token uuid, p_type uuid, p_doctor uuid, p_starts timestamptz,
  p_first text, p_last text, p_birth date, p_phone text, p_email text, p_insurance text, p_note text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p public.practices%rowtype;
  v_t public.appointment_types%rowtype;
  v_first text := btrim(coalesce(p_first, ''));
  v_last text := btrim(coalesce(p_last, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_patient uuid;
  v_appt public.appointments%rowtype;
  v_doc text;
begin
  select * into v_p from public.practices where booking_token = p_token;
  if not found or not v_p.online_booking_enabled then return jsonb_build_object('result', 'deaktiviert'); end if;

  if v_first = '' or v_last = '' or v_phone = '' or length(v_first) > 100 or length(v_last) > 100 or length(v_phone) > 40
     or p_birth is null or p_birth < '1900-01-01' or p_birth > (now() at time zone v_p.timezone)::date
     or (v_email is not null and (length(v_email) > 200 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'))
     or length(coalesce(p_note, '')) > 500
     or coalesce(p_insurance, 'gesetzlich') not in ('gesetzlich', 'privat', 'selbstzahler') then
    return jsonb_build_object('result', 'eingabe');
  end if;

  select * into v_t from public.appointment_types
    where id = p_type and practice_id = v_p.id and active and online_bookable;
  if not found then return jsonb_build_object('result', 'ungueltig'); end if;

  -- Schutz: höchstens 30 Online-Buchungen pro Stunde je Praxis
  if (select count(*) from public.appointments where practice_id = v_p.id and booked_online and created_at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('result', 'limit');
  end if;

  -- gleichzeitige Buchungen desselben Behandlers nacheinander prüfen (kein Doppelbuchen)
  perform pg_advisory_xact_lock(hashtext(p_doctor::text));
  if not exists (
    select 1 from private.online_free_slots(v_p.id, p_type, p_doctor,
      (p_starts at time zone v_p.timezone)::date, (p_starts at time zone v_p.timezone)::date) f
    where f.doctor_id = p_doctor and f.starts_at = p_starts) then
    return jsonb_build_object('result', 'belegt');
  end if;

  -- Patient wiederfinden (Vorname + Nachname + Geburtsdatum) oder neu anlegen. Es wird nie verraten, ob er existiert.
  select id into v_patient from public.patients
    where practice_id = v_p.id and lower(btrim(first_name)) = lower(v_first) and lower(btrim(last_name)) = lower(v_last) and birth_date = p_birth
    order by created_at limit 1;
  if v_patient is null then
    insert into public.patients (practice_id, first_name, last_name, birth_date, phone, email, insurance_type, created_online, notes)
    values (v_p.id, v_first, v_last, p_birth, v_phone, v_email, coalesce(p_insurance, 'gesetzlich'), true, 'Online angelegt – Stammdaten beim ersten Besuch prüfen.')
    returning id into v_patient;
  else
    if (select count(*) from public.appointments where patient_id = v_patient and booked_online
          and status in ('geplant', 'bestaetigt') and starts_at > now()) >= 3 then
      return jsonb_build_object('result', 'limit');
    end if;
    update public.patients set phone = coalesce(phone, v_phone), email = coalesce(email, v_email) where id = v_patient;
  end if;

  insert into public.appointments (practice_id, patient_id, doctor_id, type_id, reason, starts_at, ends_at, location_kind, status, booked_online, notes)
  values (v_p.id, v_patient, p_doctor, v_t.id, v_t.name, p_starts, p_starts + make_interval(mins => v_t.default_minutes), 'praxis', 'geplant', true,
          nullif('Online gebucht. ' || coalesce('Hinweis des Patienten: ' || nullif(btrim(p_note), ''), ''), 'Online gebucht. '))
  returning * into v_appt;

  -- Empfang/Verwaltung/Admins informieren (der Behandler bekommt die normale „Neuer Termin“-Meldung)
  insert into public.notifications (practice_id, recipient_staff_id, kind, title, body, appointment_id)
  select v_p.id, s.id, 'online_buchung', 'Online-Buchung: ' || v_last || ', ' || v_first,
         private.fmt_ts(p_starts, v_p.timezone) || ' – ' || v_t.name || ' (bitte prüfen)', v_appt.id
  from public.staff s
  where s.practice_id = v_p.id and s.active and s.id <> p_doctor and (s.is_admin or s.role in ('mfa', 'verwaltung', 'empfang'));

  select concat_ws(' ', title, first_name, last_name) into v_doc from public.staff where id = p_doctor;
  return jsonb_build_object('result', 'ok', 'token', v_appt.public_token, 'starts_at', v_appt.starts_at, 'ends_at', v_appt.ends_at,
    'doctor', v_doc, 'type', v_t.name);
end $$;

