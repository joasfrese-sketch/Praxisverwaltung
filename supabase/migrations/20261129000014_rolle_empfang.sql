-- Neue Rolle für das gemeinsame Empfangs-Konto (eigene Datei: neue Enum-Werte müssen vor ihrer Verwendung festgeschrieben sein)
alter type public.staff_role add value if not exists 'empfang';
