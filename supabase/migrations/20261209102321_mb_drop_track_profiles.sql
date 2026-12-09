-- Q.5 Song-Profile entfernen (OK Aladin 09.12.2026: «ja entfern das auch»). mb_track_profiles wurde nur von der
-- automatischen Jury (J.R entfernt) und vom Musik-Quiz (Q.4 entfernt) gelesen. Das Frontend ruft mb-track-profile
-- nicht mehr auf; die deployte Function löscht Aladin im Supabase-Dashboard.
drop table if exists public.mb_track_profiles;
