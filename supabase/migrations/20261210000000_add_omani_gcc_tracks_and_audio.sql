-- Migration: Add Omani dialect, GCC visitor/expat profile fields, timezone-aware
-- activity streaks, active/scoped curricula metadata, Harakat/cultural_note columns,
-- guarded lesson-audio Storage bucket, hide 10 legacy MSA placeholders, and seed
-- 5 starter GCC/Omani/Office curricula (14 lessons, 56 phrases).

-- 1. Expand profiles for GCC expats & visitors (dialect default -> 'gulf', add 'omani')
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS track text NOT NULL DEFAULT 'expat',
  ADD COLUMN IF NOT EXISTS gcc_country text NOT NULL DEFAULT 'AE',
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Dubai';

ALTER TABLE public.profiles
  ALTER COLUMN dialect SET DEFAULT 'gulf';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_dialect_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_dialect_check
  CHECK (dialect IN ('gulf', 'omani', 'msa', 'egyptian', 'levantine'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass AND conname = 'profiles_track_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_track_check CHECK (track IN ('visitor', 'expat'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass AND conname = 'profiles_gcc_country_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_gcc_country_check
      CHECK (gcc_country IN ('AE', 'SA', 'OM', 'QA', 'KW', 'BH', 'OTHER'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass AND conname = 'profiles_timezone_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_timezone_check
      CHECK (timezone IN ('Asia/Dubai', 'Asia/Muscat', 'Asia/Riyadh', 'Asia/Qatar', 'Asia/Kuwait', 'Asia/Bahrain', 'UTC'));
  END IF;
END $$;

-- Update new-user signup trigger to initialize GCC defaults
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  BEGIN
    INSERT INTO public.profiles (id, name, email, level, dialect, track, gcc_country, timezone, goals)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', NEW.email, 'Anonymous'),
      COALESCE(NEW.email, 'unknown@example.com'),
      NULL,
      'gulf',
      'expat',
      'AE',
      'Asia/Dubai',
      ARRAY[]::TEXT[]
    );
    RETURN NEW;
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.auth_errors (error_message, error_details)
    VALUES (
      SQLERRM,
      jsonb_build_object(
        'state', SQLSTATE,
        'user_id', NEW.id,
        'email', NEW.email,
        'raw_user_meta_data', NEW.raw_user_meta_data
      )
    );
    RAISE EXCEPTION 'Failed to create profile: %', SQLERRM;
  END;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Fix GCC midnight streaks & return UTC-offset timestamps from completed_at
-- Note: user_lesson_progress.completed_at is timestamp without time zone storing UTC.
CREATE OR REPLACE FUNCTION public.get_user_activity_stats(p_user_id uuid)
RETURNS TABLE(current_streak integer, recent_lessons json)
LANGUAGE sql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
  WITH tz_param AS (
    SELECT COALESCE(
      (
        SELECT p.timezone
        FROM public.profiles p
        WHERE p.id = p_user_id
          AND p.id = (select auth.uid())
      ),
      'Asia/Dubai'
    ) AS tz
  ),
  completed AS (
    SELECT
      l.title,
      (ulp.completed_at AT TIME ZONE 'UTC') AS completed_at_utc,
      ((ulp.completed_at AT TIME ZONE 'UTC') AT TIME ZONE (SELECT tz FROM tz_param))::date AS completion_date
    FROM public.user_lesson_progress ulp
    JOIN public.user_enrollments ue ON ulp.enrollment_id = ue.id
    JOIN public.lessons l ON ulp.lesson_id = l.id
    WHERE ue.user_id = p_user_id
      AND ue.user_id = (select auth.uid())
      AND ulp.status = 'completed'
      AND ulp.completed_at IS NOT NULL
  ),
  distinct_days AS (
    SELECT DISTINCT completion_date
    FROM completed
  ),
  numbered_days AS (
    SELECT
      completion_date,
      ROW_NUMBER() OVER (ORDER BY completion_date DESC) AS rn
    FROM distinct_days
  ),
  today_local AS (
    SELECT (now() AT TIME ZONE (SELECT tz FROM tz_param))::date AS d
  ),
  streak_calc AS (
    SELECT COUNT(*)::integer AS streak
    FROM numbered_days
    WHERE completion_date = (SELECT d FROM today_local) - ((rn - 1)::integer)
       OR (
         NOT EXISTS (SELECT 1 FROM distinct_days WHERE completion_date = (SELECT d FROM today_local))
         AND completion_date = ((SELECT d FROM today_local) - 1) - ((rn - 1)::integer)
       )
  ),
  recent_lessons_data AS (
    SELECT title, completed_at_utc AS completed_at
    FROM completed
    ORDER BY completed_at_utc DESC
    LIMIT 3
  )
  SELECT
    COALESCE((SELECT streak FROM streak_calc), 0)::integer AS current_streak,
    COALESCE(
      (SELECT json_agg(json_build_object('title', rld.title, 'completed_at', rld.completed_at)) FROM recent_lessons_data rld),
      '[]'::json
    ) AS recent_lessons;
$function$;

REVOKE ALL ON FUNCTION public.get_user_activity_stats(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_activity_stats(uuid) TO authenticated, service_role;

-- 2. Extend curricula & lesson_items; preserve existing enrollments while hiding legacy MSA placeholders
ALTER TABLE public.curricula
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS dialect_scope text NOT NULL DEFAULT 'gulf',
  ADD COLUMN IF NOT EXISTS audience_track text NOT NULL DEFAULT 'both',
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS order_index integer NOT NULL DEFAULT 100;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.curricula'::regclass AND conname = 'curricula_dialect_scope_check'
  ) THEN
    ALTER TABLE public.curricula
      ADD CONSTRAINT curricula_dialect_scope_check
      CHECK (dialect_scope IN ('gulf', 'omani', 'gcc_shared', 'msa_bridge'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.curricula'::regclass AND conname = 'curricula_audience_track_check'
  ) THEN
    ALTER TABLE public.curricula
      ADD CONSTRAINT curricula_audience_track_check
      CHECK (audience_track IN ('visitor', 'expat', 'both'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.curricula'::regclass AND conname = 'curricula_slug_key'
  ) THEN
    ALTER TABLE public.curricula
      ADD CONSTRAINT curricula_slug_key UNIQUE (slug);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_curricula_active_order
  ON public.curricula (is_active, order_index);

-- Hide the 10 legacy generic MSA placeholder curricula from the main catalog without breaking existing FKs
UPDATE public.curricula
SET is_active = false
WHERE slug IS NULL;

ALTER TABLE public.lesson_items
  ADD COLUMN IF NOT EXISTS content_arabic_vocalized text,
  ADD COLUMN IF NOT EXISTS dialect text NOT NULL DEFAULT 'gulf',
  ADD COLUMN IF NOT EXISTS audio_url text,
  ADD COLUMN IF NOT EXISTS cultural_note text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.lesson_items'::regclass AND conname = 'lesson_items_dialect_check'
  ) THEN
    ALTER TABLE public.lesson_items
      ADD CONSTRAINT lesson_items_dialect_check
      CHECK (dialect IN ('gulf', 'omani', 'msa', 'shared'));
  END IF;
END $$;

-- 3. Safely create public CDN-cached lesson-audio bucket (owned by supabase_storage_admin in managed Storage)
DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES (
    'lesson-audio',
    'lesson-audio',
    true,
    2097152,
    ARRAY['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/mp4']
  )
  ON CONFLICT (id) DO NOTHING;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'Skipping storage.buckets insert due to privilege boundary; seed CLI creates bucket via API.';
END $$;

-- 4. Seed 5 GCC & Omani Starter Curricula (14 lessons, 56 phrases, idempotent upserts)
INSERT INTO public.curricula (id, slug, name, description, target_level, dialect_scope, audience_track, order_index, is_active)
VALUES
  (
    'c2000000-0000-4000-8000-000000000001',
    'gcc-visitor-survival',
    'GCC Visitor Survival — 7-Day Pack',
    'Essential greetings, taxi/Careem directions, and karak/cafe ordering used every day across the UAE, Saudi Arabia, Oman, Qatar, Kuwait, and Bahrain.',
    'beginner',
    'gcc_shared',
    'visitor',
    1,
    true
  ),
  (
    'c2000000-0000-4000-8000-000000000002',
    'omani-everyday',
    'Everyday Omani Arabic',
    'Warm Muscat greetings, signature Omani vocabulary (mo, wajid, baghayt, hayn), and Muttrah souq phrases.',
    'beginner',
    'omani',
    'both',
    2,
    true
  ),
  (
    'c2000000-0000-4000-8000-000000000003',
    'gcc-expat-daily',
    'GCC Expat Daily Life',
    'Practical spoken Gulf Arabic for building security, deliveries, home AC/water maintenance, and clinic or pharmacy visits.',
    'beginner',
    'gulf',
    'expat',
    3,
    true
  ),
  (
    'c2000000-0000-4000-8000-000000000004',
    'gcc-office-workplace',
    'GCC Office & Workplace Conversations',
    'Navigate GCC meetings, morning hospitality, report updates, deadlines, and polite client requests naturally in Arabic.',
    'intermediate',
    'gcc_shared',
    'expat',
    4,
    true
  ),
  (
    'c2000000-0000-4000-8000-000000000005',
    'gcc-signs-menus-bridge',
    'Reading GCC Signs & Menus',
    'Decode airport exits, parking signs, restaurant bills, VAT lines, and shop timings written in public Modern Standard Arabic across the Gulf.',
    'intermediate',
    'msa_bridge',
    'both',
    5,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  slug = EXCLUDED.slug,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  target_level = EXCLUDED.target_level,
  dialect_scope = EXCLUDED.dialect_scope,
  audience_track = EXCLUDED.audience_track,
  order_index = EXCLUDED.order_index,
  is_active = EXCLUDED.is_active;

INSERT INTO public.lessons (id, curriculum_id, "order", title, objective)
VALUES
  -- Track 1: GCC Visitor Survival
  ('c2000000-0000-4000-8100-000000000001', 'c2000000-0000-4000-8000-000000000001', 1, 'Greetings & Warm Replies', 'Greet locals warmly, welcome people politely, and use everyday cultural replies.'),
  ('c2000000-0000-4000-8100-000000000002', 'c2000000-0000-4000-8000-000000000001', 2, 'Taxi, Careem & Directions', 'Direct taxi, Careem, or Otaxi drivers straight, left, right, and where to stop.'),
  ('c2000000-0000-4000-8100-000000000003', 'c2000000-0000-4000-8000-000000000001', 3, 'Cafe, Karak & Ordering', 'Order karak tea or coffee politely, customize sugar, and ask for the bill.'),
  -- Track 2: Everyday Omani Arabic
  ('c2000000-0000-4000-8100-000000000004', 'c2000000-0000-4000-8000-000000000002', 1, 'Muscat Greetings & Politeness', 'Start natural Omani small talk using warm local greetings.'),
  ('c2000000-0000-4000-8100-000000000005', 'c2000000-0000-4000-8000-000000000002', 2, 'Daily Omani Words', 'Use signature everyday Omani expressions including wajid, baghayt, hayn, and taw.'),
  ('c2000000-0000-4000-8100-000000000006', 'c2000000-0000-4000-8000-000000000002', 3, 'Muttrah Souq & Shopping', 'Ask prices, negotiate politely, and thank Omani shopkeepers warmly.'),
  -- Track 3: GCC Expat Daily Life
  ('c2000000-0000-4000-8100-000000000007', 'c2000000-0000-4000-8000-000000000003', 1, 'Building Security & Deliveries', 'Coordinate courier drop-offs, location pins, and building gate access.'),
  ('c2000000-0000-4000-8100-000000000008', 'c2000000-0000-4000-8000-000000000003', 2, 'Home Maintenance & Errands', 'Report AC or water issues clearly and ask technicians when they will arrive.'),
  ('c2000000-0000-4000-8100-000000000009', 'c2000000-0000-4000-8000-000000000003', 3, 'Clinic, Pharmacy & Essentials', 'Handle clinic appointments, pharmacy requests, and health insurance checks.'),
  -- Track 4: GCC Office & Workplace Conversations
  ('c2000000-0000-4000-8100-00000000000a', 'c2000000-0000-4000-8000-000000000004', 1, 'Morning Greetings & Office Hospitality', 'Build rapport with colleagues, offer tea or coffee, and welcome office visitors.'),
  ('c2000000-0000-4000-8100-00000000000b', 'c2000000-0000-4000-8000-000000000004', 2, 'Meetings, Deadlines & Updates', 'Coordinate meeting times, report completed tasks, and share diplomatic ETAs.'),
  ('c2000000-0000-4000-8100-00000000000c', 'c2000000-0000-4000-8000-000000000004', 3, 'Teamwork, Clients & Polite Requests', 'Ask for team help, propose reviewing later, and close client meetings smoothly.'),
  -- Track 5: Reading GCC Signs & Menus
  ('c2000000-0000-4000-8100-00000000000d', 'c2000000-0000-4000-8000-000000000005', 1, 'Street, Airport & Mall Signage', 'Recognize entrance, exit, no-parking, and free-parking signs instantly.'),
  ('c2000000-0000-4000-8100-00000000000e', 'c2000000-0000-4000-8000-000000000005', 2, 'Receipts, Dining & Hours', 'Read bill totals, tax lines, card payment notices, and open/closed signs.')
ON CONFLICT (id) DO UPDATE SET
  curriculum_id = EXCLUDED.curriculum_id,
  "order" = EXCLUDED."order",
  title = EXCLUDED.title,
  objective = EXCLUDED.objective;

INSERT INTO public.lesson_items (
  id, lesson_id, "order", content_arabic, content_arabic_vocalized, content_english, content_transliteration, dialect, cultural_note
)
VALUES
  -- Lesson 1: Greetings & Warm Replies
  ('c2000000-0000-4000-8200-000000000001', 'c2000000-0000-4000-8100-000000000001', 1, 'السلام عليكم', 'اَلسَّلَامُ عَلَيْكُمْ', 'Peace be upon you (standard greeting)', 'As-salāmu ʿalaykum', 'shared', 'Universal respectful greeting across every GCC country; reply with "Wa ʿalaykum as-salām".'),
  ('c2000000-0000-4000-8200-000000000002', 'c2000000-0000-4000-8100-000000000001', 2, 'حياك الله', 'حَيَّاكَ اللَّهُ', 'Welcome / May God greet you', 'Ḥayyāk Allāh', 'shared', 'Warm GCC welcome used in shops, offices, and homes (use "ḥayyāch Allāh" when speaking to a woman).'),
  ('c2000000-0000-4000-8200-000000000003', 'c2000000-0000-4000-8100-000000000001', 3, 'يعطيك العافية', 'يَعْطِيكَ الْعَافِيَة', 'Thank you for your hard work', 'Yaʿṭīk al-ʿāfiyah', 'shared', 'Said daily to drivers, baristas, security staff, and teammates to show warm appreciation.'),
  ('c2000000-0000-4000-8200-000000000004', 'c2000000-0000-4000-8100-000000000001', 4, 'إن شاء الله', 'إِنْ شَاءَ اللَّهُ', 'God willing / Hopefully', 'In shāʾ Allāh', 'shared', 'Heard constantly for plans, arrivals, and polite future commitments across the Gulf.'),

  -- Lesson 2: Taxi, Careem & Directions
  ('c2000000-0000-4000-8200-000000000005', 'c2000000-0000-4000-8100-000000000002', 1, 'روح سيدة', 'رُوحْ سِيدَة', 'Go straight ahead', 'Rūḥ sīdah', 'shared', '"Sīdah" means straight ahead across the UAE, Oman, Saudi Arabia, Qatar, Kuwait, and Bahrain.'),
  ('c2000000-0000-4000-8200-000000000006', 'c2000000-0000-4000-8100-000000000002', 2, 'لف يمين', 'لُفّْ يَمِين', 'Turn right', 'Luff yamīn', 'shared', 'Clear, fast direction to give taxi, Careem, or Otaxi drivers at intersections.'),
  ('c2000000-0000-4000-8200-000000000007', 'c2000000-0000-4000-8100-000000000002', 3, 'لف يسار', 'لُفّْ يَسَار', 'Turn left', 'Luff yasār', 'shared', 'Combine with "baʿd al-ishārah" (after the traffic light) for precise drop-offs.'),
  ('c2000000-0000-4000-8200-000000000008', 'c2000000-0000-4000-8100-000000000002', 4, 'وقف هنا لو سمحت', 'وَقِّفْ هِنَا لَوْ سَمَحْت', 'Stop here, please', 'Waqqif hinā law samaḥt', 'shared', 'Polite way to ask any driver to pull over safely.'),

  -- Lesson 3: Cafe, Karak & Ordering
  ('c2000000-0000-4000-8200-000000000009', 'c2000000-0000-4000-8100-000000000003', 1, 'أبغي شاي كرك', 'أَبْغِي شَاي كَرَك', 'I want a karak tea', 'Abghī shāy karak', 'gulf', '"Abghī" (I want) is polite everyday Gulf speech for ordering at tea stalls and cafes.'),
  ('c2000000-0000-4000-8200-000000000010', 'c2000000-0000-4000-8100-000000000003', 2, 'بدون سكر لو سمحت', 'بِدُون سُكَّر لَوْ سَمَحْت', 'Without sugar, please', 'Bidūn sukkar law samaḥt', 'shared', 'Essential customization since karak tea and juices often default to sweet.'),
  ('c2000000-0000-4000-8200-000000000011', 'c2000000-0000-4000-8100-000000000003', 3, 'كم الحساب؟', 'كَمْ الْحِسَاب؟', 'How much is the bill?', 'Kam al-ḥisāb?', 'shared', 'Standard polite phrase when asking to settle the check.'),
  ('c2000000-0000-4000-8200-000000000012', 'c2000000-0000-4000-8100-000000000003', 4, 'بالعافية', 'بِالْعَافِيَة', 'Enjoy your meal / To your health', 'Bil-ʿāfiyah', 'shared', 'Servers and friends say this when bringing food; reply warmly with "Allāh yuʿāfīk".'),

  -- Lesson 4: Muscat Greetings & Politeness (Omani)
  ('c2000000-0000-4000-8200-000000000013', 'c2000000-0000-4000-8100-000000000004', 1, 'هلا والله', 'هَلَا وَاللَّه', 'Hello there (warm greeting)', 'Halā wallāh', 'omani', 'Friendly Omani greeting heard in Muscat cafes, offices, and neighborhoods.'),
  ('c2000000-0000-4000-8200-000000000014', 'c2000000-0000-4000-8100-000000000004', 2, 'مو أخبارك؟', 'مُو أَخْبَارَك؟', 'What is your news? / How are you?', 'Mū akhbārak?', 'omani', 'Signature Omani phrasing using "mū" (what); use "mū akhbārich?" when addressing a woman.'),
  ('c2000000-0000-4000-8200-000000000015', 'c2000000-0000-4000-8100-000000000004', 3, 'الحمد لله تمام', 'الْحَمْدُ لِلَّهِ تَمَام', 'Doing great, praise God', 'Al-ḥamdu lillāh tamām', 'omani', 'Classic polite reply before asking the other person how they are doing.'),
  ('c2000000-0000-4000-8200-000000000016', 'c2000000-0000-4000-8100-000000000004', 4, 'حياكم الله', 'حَيَّاكُمُ اللَّه', 'You are most welcome', 'Ḥayyākum Allāh', 'omani', 'Deeply rooted in Omani hospitality when welcoming visitors for coffee and halwa.'),

  -- Lesson 5: Daily Omani Words
  ('c2000000-0000-4000-8200-000000000017', 'c2000000-0000-4000-8100-000000000005', 1, 'واجد زين', 'وَاجِد زَيْن', 'Very good', 'Wājid zayn', 'omani', '"Wājid" (very / a lot) is a hallmark of Omani Arabic where many Gulf neighbors say "wāyid".'),
  ('c2000000-0000-4000-8200-000000000018', 'c2000000-0000-4000-8100-000000000005', 2, 'بغيت هذا', 'بَغَيْتْ هٰذَا', 'I would like this', 'Baghayt hādhā', 'omani', '"Baghayt" uses the polite past-tense form to express present "I would like".'),
  ('c2000000-0000-4000-8200-000000000019', 'c2000000-0000-4000-8100-000000000005', 3, 'هين المطعم؟', 'هَيْن الْـمَطْعَم؟', 'Where is the restaurant?', 'Hayn al-maṭʿam?', 'omani', '"Hayn" (or "wayn") means "where?" in everyday Omani speech.'),
  ('c2000000-0000-4000-8200-000000000020', 'c2000000-0000-4000-8100-000000000005', 4, 'تو رايح', 'تَوّْ رَايِح', 'Going right now', 'Taw rāyiḥ', 'omani', '"Taw" means "now / right now" in Oman — short and heard constantly.'),

  -- Lesson 6: Muttrah Souq & Shopping
  ('c2000000-0000-4000-8200-000000000021', 'c2000000-0000-4000-8100-000000000006', 1, 'بكم هذا؟', 'بِكَمْ هٰذَا؟', 'How much is this?', 'Bikam hādhā?', 'omani', 'Clear, polite way to ask item prices in Muttrah Souq or local stores.'),
  ('c2000000-0000-4000-8200-000000000022', 'c2000000-0000-4000-8100-000000000006', 2, 'غالي واجد', 'غَالِي وَاجِد', 'That is very expensive', 'Ghālī wājid', 'omani', 'Gentle Omani phrasing for negotiating in traditional souqs.'),
  ('c2000000-0000-4000-8200-000000000023', 'c2000000-0000-4000-8100-000000000006', 3, 'كم آخر سعر؟', 'كَمْ آخِر سِعْر؟', 'What is the best price?', 'Kam ākhir siʿr?', 'omani', 'Polite bargain opener — maintain a relaxed, friendly tone in Oman.'),
  ('c2000000-0000-4000-8200-000000000024', 'c2000000-0000-4000-8100-000000000006', 4, 'مشكور ما قصرت', 'مَشْكُورْ مَا قَصَّرْت', 'Thanks, you have been very generous', 'Mashkūr mā qaṣṣart', 'omani', 'High-warmth Gulf & Omani phrase expressing sincere gratitude for good help.'),

  -- Lesson 7: Building Security & Deliveries
  ('c2000000-0000-4000-8200-000000000025', 'c2000000-0000-4000-8100-000000000007', 1, 'أنا عند الباب', 'أَنَا عِنْد الْبَاب', 'I am at the door / gate', 'Anā ʿind al-bāb', 'gulf', 'Handy when meeting courier drivers or confirming compound entrance arrival.'),
  ('c2000000-0000-4000-8200-000000000026', 'c2000000-0000-4000-8100-000000000007', 2, 'خله عند الاستقبال', 'خَلُّه عِنْد الْاسْتِقْبَال', 'Leave it at reception', 'Khalluh ʿind al-istiqbāl', 'gulf', 'Essential phrase for delivery drivers when you are away or in a call.'),
  ('c2000000-0000-4000-8200-000000000027', 'c2000000-0000-4000-8100-000000000007', 3, 'برسل لك اللوكيشن', 'بَرْسِلْ لَك الْـلُوكِيشِن', 'I will send you the location pin', 'Barsil lak al-lokayshan', 'gulf', 'Gulf speech naturally blends modern terms like "location" when sharing WhatsApp pins.'),
  ('c2000000-0000-4000-8200-000000000028', 'c2000000-0000-4000-8100-000000000007', 4, 'ممكن تفتح الباب؟', 'مُمْكِنْ تِفْتَحْ الْبَاب؟', 'Could you open the gate/door?', 'Mumkin tiftaḥ al-bāb?', 'gulf', 'Direct and courteous request at building gates and security desks.'),

  -- Lesson 8: Home Maintenance & Errands
  ('c2000000-0000-4000-8200-000000000029', 'c2000000-0000-4000-8100-000000000008', 1, 'المكيف خربان', 'الْـمُكَيِّفْ خَرْبَان', 'The AC is broken', 'Al-mukayyif kharbān', 'gulf', 'In the GCC summer, this is one of the highest-utility expat apartment phrases.'),
  ('c2000000-0000-4000-8200-000000000030', 'c2000000-0000-4000-8100-000000000008', 2, 'متى بتجي؟', 'مَتَى بْتِجِي؟', 'When are you coming?', 'Matā btijī?', 'gulf', 'Quick way to confirm a technician or repair crew arrival window.'),
  ('c2000000-0000-4000-8200-000000000031', 'c2000000-0000-4000-8100-000000000008', 3, 'الماي مقطوع', 'الْـمَايْ مَقْطُوع', 'The water is shut off', 'Al-māy maqṭūʿ', 'gulf', '"Al-māy" is everyday Gulf spoken Arabic for water.'),
  ('c2000000-0000-4000-8200-000000000032', 'c2000000-0000-4000-8100-000000000008', 4, 'شكرا على المساعدة', 'شُكْراً عَلَى الْـمُسَاعَدَة', 'Thank you for the help', 'Shukran ʿalā al-musāʿadah', 'gulf', 'Polite closing after maintenance staff finish a repair.'),

  -- Lesson 9: Clinic, Pharmacy & Essentials
  ('c2000000-0000-4000-8200-000000000033', 'c2000000-0000-4000-8100-000000000009', 1, 'عندي موعد', 'عِنْدِي مَوْعِد', 'I have an appointment', 'ʿIndī mawʿid', 'shared', 'Useful at clinic reception desks, banks, and service centers.'),
  ('c2000000-0000-4000-8200-000000000034', 'c2000000-0000-4000-8100-000000000009', 2, 'أبغي دواء للصداع', 'أَبْغِي دَوَاء لِلصُّدَاع', 'I need medicine for a headache', 'Abghī dawā liṣ-ṣudāʿ', 'gulf', 'Clear template when asking a local pharmacist for symptomatic relief.'),
  ('c2000000-0000-4000-8200-000000000035', 'c2000000-0000-4000-8100-000000000009', 3, 'عندكم تأمين صحي؟', 'عِنْدْكُمْ تَأْمِين صِحِّي؟', 'Do you accept health insurance?', 'ʿIndakum taʾmīn ṣiḥḥī?', 'shared', 'Handy at private clinics and pharmacies across the Gulf.'),
  ('c2000000-0000-4000-8200-000000000036', 'c2000000-0000-4000-8100-000000000009', 4, 'سلامتك', 'سَلَامْتَك', 'Wishing you well / Get well soon', 'Salāmtak', 'shared', 'Friendly empathy phrase whenever a friend or colleague mentions feeling unwell.'),

  -- Lesson 10: Morning Greetings & Office Hospitality
  ('c2000000-0000-4000-8200-000000000037', 'c2000000-0000-4000-8100-00000000000a', 1, 'صباح النور، شلون الشغل؟', 'صَبَاح النُّور، شْلُونْ الشُّغْل؟', 'Good morning, how is work going?', 'Ṣabāḥ an-nūr, shlōn ash-shughl?', 'gulf', 'Brief, warm morning check-in builds rapport before jumping into tasks in GCC offices.'),
  ('c2000000-0000-4000-8200-000000000038', 'c2000000-0000-4000-8100-00000000000a', 2, 'تفضل قهوة ولا شاي؟', 'تْفَضَّلْ قَهْوَة وَلَّا شَاي؟', 'Please, would you like coffee or tea?', 'Tfaḍḍal qahwah wallā shāy?', 'gulf', 'Hospitality comes before business — offering refreshments welcomes guests graciously.'),
  ('c2000000-0000-4000-8200-000000000039', 'c2000000-0000-4000-8100-00000000000a', 3, 'حياك الله في مكتبنا', 'حَيَّاكَ اللَّهُ فِي مَكْتَبْنَا', 'Welcome to our office', 'Ḥayyāk Allāh fī maktabnā', 'shared', 'Warm GCC greeting when hosting visiting clients, partners, or new hires.'),
  ('c2000000-0000-4000-8200-000000000040', 'c2000000-0000-4000-8100-00000000000a', 4, 'نشوفك باكر', 'نْشُوفَكْ بَاكِر', 'See you tomorrow', 'Nshūfak bākir', 'gulf', '"Bākir" means tomorrow across most Gulf workplaces.'),

  -- Lesson 11: Meetings, Deadlines & Updates
  ('c2000000-0000-4000-8200-000000000041', 'c2000000-0000-4000-8100-00000000000b', 1, 'عندنا اجتماع الساعة عشرة', 'عِنْدَنَا اجْتِمَاع السَّاعَة عَشَرَة', 'We have a meeting at 10 o''clock', 'ʿIndanā ijtimāʿ as-sāʿah ʿasharah', 'shared', 'Practical template for coordinating daily standups or client calls.'),
  ('c2000000-0000-4000-8200-000000000042', 'c2000000-0000-4000-8100-00000000000b', 2, 'خلصت التقرير', 'خَلَّصْت التَّقْرِير', 'I finished the report', 'Khallaṣt at-taqrīr', 'shared', '"Khallaṣt" (I finished) is clear spoken Arabic for work status updates.'),
  ('c2000000-0000-4000-8200-000000000043', 'c2000000-0000-4000-8100-00000000000b', 3, 'برسل لك الإيميل الحين', 'بَرْسِلْ لَك الْإِيمِيلْ الْحِين', 'I will send you the email right now', 'Barsil lak al-īmīl al-ḥīn', 'gulf', '"Al-ḥīn" means "now" across the UAE, Saudi Arabia, and Qatar; Omanis often say "taw".'),
  ('c2000000-0000-4000-8200-000000000044', 'c2000000-0000-4000-8100-00000000000b', 4, 'إن شاء الله باكر جاهز', 'إِنْ شَاءَ اللَّهُ بَاكِرْ جَاهِز', 'Hopefully it will be ready tomorrow', 'In shāʾ Allāh bākir jāhiz', 'shared', 'Polite, natural phrasing for sharing delivery estimates in GCC offices.'),

  -- Lesson 12: Teamwork, Clients & Polite Requests
  ('c2000000-0000-4000-8200-000000000045', 'c2000000-0000-4000-8100-00000000000c', 1, 'ممكن نشوفه بعدين؟', 'مُمْكِنْ نْشُوفُه بَعْدَيْن؟', 'Can we review it later?', 'Mumkin nshūfuh baʿdayn?', 'shared', 'Respectful way to defer a discussion without sounding dismissive.'),
  ('c2000000-0000-4000-8200-000000000046', 'c2000000-0000-4000-8100-00000000000c', 2, 'يعطيكم العافية يا شباب', 'يَعْطِيكُمْ الْعَافِيَة يَا شَبَاب', 'Great job everyone / team', 'Yaʿṭīkum al-ʿāfiyah yā shabāb', 'shared', 'Warm appreciation spoken after team meetings or project milestones.'),
  ('c2000000-0000-4000-8200-000000000047', 'c2000000-0000-4000-8100-00000000000c', 3, 'أبغي مساعدتكم في الموضوع', 'أَبْغِي مُسَاعَدَتْكُمْ فِي الْـمَوْضُوع', 'I would like your help with this topic', 'Abghī musāʿadatkum fī al-mawḍūʿ', 'shared', 'Polite team framing ("-kum") when asking colleagues or another department to assist.'),
  ('c2000000-0000-4000-8200-000000000048', 'c2000000-0000-4000-8100-00000000000c', 4, 'تشرفنا باللقاء', 'تَشَرَّفْنَا بِاللِّقَاء', 'Pleased / Honored to meet with you', 'Tasharrafnā bil-liqāʾ', 'shared', 'Polite professional closing after a client meeting or introduction.'),

  -- Lesson 13: Street, Airport & Mall Signage
  ('c2000000-0000-4000-8200-000000000049', 'c2000000-0000-4000-8100-00000000000d', 1, 'مخرج', 'مَخْرَج', 'Exit', 'Makhraj', 'msa', 'Found on airport gates, mall doors, and every highway exit sign across the GCC.'),
  ('c2000000-0000-4000-8200-000000000050', 'c2000000-0000-4000-8100-00000000000d', 2, 'مدخل', 'مَدْخَل', 'Entrance', 'Madkhal', 'msa', 'Paired with Makhraj (Exit) on parking ramps, clinics, and commercial buildings.'),
  ('c2000000-0000-4000-8200-000000000051', 'c2000000-0000-4000-8100-00000000000d', 3, 'ممنوع الوقوف', 'مَمْنُوع الْوُقُوف', 'No parking / No stopping', 'Mamnūʿ al-wuqūf', 'msa', 'Common traffic and building-frontage sign worth recognizing immediately.'),
  ('c2000000-0000-4000-8200-000000000052', 'c2000000-0000-4000-8100-00000000000d', 4, 'مواقف مجانية', 'مَوَاقِفْ مَجَّانِيَّة', 'Free parking', 'Mawāqif majjāniyyah', 'msa', '"Mawāqif" indicates parking areas at malls, souqs, and transit stations.'),

  -- Lesson 14: Receipts, Dining & Hours
  ('c2000000-0000-4000-8200-000000000053', 'c2000000-0000-4000-8100-00000000000e', 1, 'المجموع', 'الْـمَجْمُوع', 'Total', 'Al-majmūʿ', 'msa', 'Appears near the bottom of cafe bills, supermarket receipts, and invoices.'),
  ('c2000000-0000-4000-8200-000000000054', 'c2000000-0000-4000-8100-00000000000e', 2, 'الضريبة', 'الضَّرِيبَة', 'Tax / VAT', 'Aḍ-ḍarībah', 'msa', 'Identifies tax or VAT lines on official GCC receipts.'),
  ('c2000000-0000-4000-8200-000000000055', 'c2000000-0000-4000-8100-00000000000e', 3, 'الدفع بالبطاقة', 'الدَّفْع بِالْبِطَاقَة', 'Card payment', 'Ad-dafʿ bil-biṭāqah', 'msa', 'Printed at register counters alongside "Naqdan" (cash).'),
  ('c2000000-0000-4000-8200-000000000056', 'c2000000-0000-4000-8100-00000000000e', 4, 'مفتوح', 'مَفْتُوح', 'Open', 'Maftūḥ', 'msa', 'Notice on shop doors; the opposite is "Mughlaq" (مغلق — Closed).')
ON CONFLICT (id) DO UPDATE SET
  lesson_id = EXCLUDED.lesson_id,
  "order" = EXCLUDED."order",
  content_arabic = EXCLUDED.content_arabic,
  content_arabic_vocalized = EXCLUDED.content_arabic_vocalized,
  content_english = EXCLUDED.content_english,
  content_transliteration = EXCLUDED.content_transliteration,
  dialect = EXCLUDED.dialect,
  cultural_note = EXCLUDED.cultural_note;
