-- Migration: Phase F content expansion (+5 lessons, +20 GCC/Omani/Office/Signs phrases -> 19 lessons / 76 phrases),
-- locked-down user_events funnel tracking table, and service-role-only consume_ai_quota_for_user RPC
-- (zero-downtime step 1 for clearing Supabase lint 0029).

-- 1. Phase F: 1 new lesson + 4 new vocalized phrases on each of the 5 active tracks
INSERT INTO public.lessons (id, curriculum_id, "order", title, objective)
VALUES
  (
    'c2000000-0000-4000-8100-00000000000f',
    'c2000000-0000-4000-8000-000000000001',
    4,
    'Airport, Hotel & Check-In',
    'Find baggage claim, confirm hotel bookings, flag Wi-Fi issues, and request early breakfast politely.'
  ),
  (
    'c2000000-0000-4000-8100-000000000010',
    'c2000000-0000-4000-8000-000000000002',
    4,
    'Omani Weekend & Hospitality',
    'Accept coffee and halwa invitations, chat about Muscat weather, compliment places, and share beach plans.'
  ),
  (
    'c2000000-0000-4000-8100-000000000011',
    'c2000000-0000-4000-8000-000000000003',
    4,
    'Groceries, Tailoring & Errands',
    'Buy produce by the kilo, ask for bags, request quick tailoring adjustments, and flag missing delivery items.'
  ),
  (
    'c2000000-0000-4000-8100-000000000012',
    'c2000000-0000-4000-8000-000000000004',
    4,
    'Scheduling, Calls & Follow-Ups',
    'Flag choppy call audio, reschedule meetings tactfully, request WhatsApp details, and commit to following up.'
  ),
  (
    'c2000000-0000-4000-8100-000000000013',
    'c2000000-0000-4000-8000-000000000005',
    3,
    'Government, Clinics & Public Notices',
    'Read maintenance closures, family-only signs, waiting notices, and emergency department markers across the GCC.'
  )
ON CONFLICT (id) DO UPDATE SET
  curriculum_id = EXCLUDED.curriculum_id,
  "order" = EXCLUDED."order",
  title = EXCLUDED.title,
  objective = EXCLUDED.objective;

INSERT INTO public.lesson_items (
  id, lesson_id, "order", content_arabic, content_arabic_vocalized, content_english, content_transliteration, dialect, cultural_note
)
VALUES
  -- Lesson 15: Airport, Hotel & Check-In
  ('c2000000-0000-4000-8200-000000000057', 'c2000000-0000-4000-8100-00000000000f', 1, 'وين استلام الشنط؟', 'وَيْن اسْتِلَام الشُّنَط؟', 'Where is baggage claim?', 'Wayn istilām ash-shunaṭ?', 'gulf', 'Handy immediately after passport control at Dubai, Doha, Riyadh, and Muscat airports (in Oman you can also say "hayn").'),
  ('c2000000-0000-4000-8200-000000000058', 'c2000000-0000-4000-8100-00000000000f', 2, 'عندي حجز باسمي', 'عِنْدِي حَجْز بِاسْمِي', 'I have a reservation under my name', 'ʿIndī ḥajz bi-ismī', 'shared', 'Works smoothly at hotels, car rentals, and dinner tables across every GCC country.'),
  ('c2000000-0000-4000-8200-000000000059', 'c2000000-0000-4000-8100-00000000000f', 3, 'الواي فاي مو شغال', 'الْوَاي فَاي مُو شَغَّال', 'The Wi-Fi is not working', 'Al-wāy fāy mū shaghghāl', 'gulf', '"Mū shaghghāl" (not working) is super versatile — swap in TV, card, or AC anytime.'),
  ('c2000000-0000-4000-8200-000000000060', 'c2000000-0000-4000-8100-00000000000f', 4, 'أبغي فطور بدري', 'أَبْغِي فَطُور بَدْرِي', 'I would like an early breakfast', 'Abghī faṭūr badrī', 'gulf', 'Useful when catching morning flights or desert tours from your hotel.'),

  -- Lesson 16: Omani Weekend & Hospitality
  ('c2000000-0000-4000-8200-000000000061', 'c2000000-0000-4000-8100-000000000010', 1, 'حياك على قهوة وحلوى', 'حَيَّاك عَلَى قَهْوَة وَحَلْوَى', 'Come over for coffee and halwa', 'Ḥayyāk ʿalā qahwah wa ḥalwā', 'omani', 'Qahwa and Omani halwa are the classic centerpiece of Muscat hospitality — even a short visit is warmly appreciated.'),
  ('c2000000-0000-4000-8200-000000000062', 'c2000000-0000-4000-8100-000000000010', 2, 'كيف الجو في مسقط؟', 'كَيْف الْجَوّ فِي مَسْقَط؟', 'How is the weather in Muscat?', 'Kayf al-jaww fī Masqaṭ?', 'omani', 'Easy weekend small-talk opener — expect enthusiastic talk about cooler evenings or winter breezes.'),
  ('c2000000-0000-4000-8200-000000000063', 'c2000000-0000-4000-8100-000000000010', 3, 'ما شاء الله المكان غاوي', 'مَا شَاءَ اللَّهُ الْمَكَان غَاوِي', 'Wow, this place is lovely', 'Mā shāʾ Allāh al-makān ghāwī', 'omani', '"Ghāwī" is a beloved Omani word meaning lovely, charming, or stylish.'),
  ('c2000000-0000-4000-8200-000000000064', 'c2000000-0000-4000-8100-000000000010', 4, 'بنسير البحر العصر', 'بَنْسِير الْبَحْر الْعَصْر', 'We are heading to the beach in the afternoon', 'Bansīr al-baḥr al-ʿaṣr', 'omani', '"Bansīr" (we will go) and "al-ʿaṣr" (late afternoon) fit classic Qurum Corniche weekend plans.'),

  -- Lesson 17: Groceries, Tailoring & Errands
  ('c2000000-0000-4000-8200-000000000065', 'c2000000-0000-4000-8100-000000000011', 1, 'أبغي كيلو طماطم', 'أَبْغِي كِيلُو طَمَاطِم', 'I want a kilo of tomatoes', 'Abghī kīlū ṭamāṭim', 'gulf', 'Swap "ṭamāṭim" for any fruit or veg at neighborhood baqālahs or souqs.'),
  ('c2000000-0000-4000-8200-000000000066', 'c2000000-0000-4000-8100-000000000011', 2, 'عندكم كيس لو سمحت؟', 'عِنْدْكُمْ كِيس لَوْ سَمَحْت؟', 'Do you have a bag, please?', 'ʿIndakum kīs law samaḥt?', 'shared', 'Polite phrase at supermarkets, bakeries, and pharmacies across the Gulf.'),
  ('c2000000-0000-4000-8200-000000000067', 'c2000000-0000-4000-8100-000000000011', 3, 'ممكن تقصر هذا شوي؟', 'مُمْكِنْ تْقَصِّر هَذَا شْوَيّ؟', 'Can you shorten this a little?', 'Mumkin tqaṣṣir hādhā shwayy?', 'gulf', 'Super handy at local GCC tailors for trousers, sleeves, or traditional wear.'),
  ('c2000000-0000-4000-8200-000000000068', 'c2000000-0000-4000-8100-000000000011', 4, 'الطلب ناقص', 'الطَّلَب نَاقِص', 'Something is missing from the order', 'Aṭ-ṭalab nāqiṣ', 'shared', 'Clear, calm way to notify delivery drivers, restaurants, or customer support.'),

  -- Lesson 18: Scheduling, Calls & Follow-Ups
  ('c2000000-0000-4000-8200-000000000069', 'c2000000-0000-4000-8100-000000000012', 1, 'الصوت يقطع شوي', 'الصَّوْت يِقَطِّع شْوَيّ', 'The audio is cutting out a bit', 'Aṣ-ṣawt yiqaṭṭiʿ shwayy', 'gulf', 'Natural phrase for Zoom, Teams, or phone calls when the connection drops.'),
  ('c2000000-0000-4000-8200-000000000070', 'c2000000-0000-4000-8100-000000000012', 2, 'ممكن نأجل الاجتماع؟', 'مُمْكِنْ نْأَجِّل الْاجْتِمَاع؟', 'Can we postpone the meeting?', 'Mumkin nʾajjil al-ijtimāʿ?', 'shared', 'Soft, respectful phrasing when shifting a call or standup to another slot.'),
  ('c2000000-0000-4000-8200-000000000071', 'c2000000-0000-4000-8100-000000000012', 3, 'أرسل لي التفاصيل واتساب', 'أَرْسِلْ لِي التَّفَاصِيل وَاتْسَاب', 'Send me the details on WhatsApp', 'Arsil lī at-tafāṣīl Wātsāb', 'gulf', 'WhatsApp is the everyday hub for GCC vendor quotes, pins, and quick follow-ups.'),
  ('c2000000-0000-4000-8200-000000000072', 'c2000000-0000-4000-8100-000000000012', 4, 'نتأكد ونرجع لك', 'نِتْأَكَّد وَنِرْجَع لَك', 'We will check and get back to you', 'Nitʾakkad wa nirjaʿ lak', 'shared', 'Diplomatic, dependable response when confirming numbers or approvals internally.'),

  -- Lesson 19: Government, Clinics & Public Notices
  ('c2000000-0000-4000-8200-000000000073', 'c2000000-0000-4000-8100-000000000013', 1, 'مغلق للصيانة', 'مُغْلَق لِلصِّيَانَة', 'Closed for maintenance', 'Mughlaq liṣ-ṣiyānah', 'msa', 'Seen on elevators, ATMs, petrol stations, and mall restrooms across the Gulf.'),
  ('c2000000-0000-4000-8200-000000000074', 'c2000000-0000-4000-8100-000000000013', 2, 'للعائلات فقط', 'لِلْعَائِلَات فَقَط', 'Families only', 'Lil-ʿāʾilāt faqaṭ', 'msa', 'Common sign at restaurant seating areas, parks, and beach sections in GCC cities.'),
  ('c2000000-0000-4000-8200-000000000075', 'c2000000-0000-4000-8100-000000000013', 3, 'يرجى الانتظار', 'يُرْجَى الْانْتِظَار', 'Please wait', 'Yurjā al-intiẓār', 'msa', 'Displayed on bank/clinic queue screens and reception desks everywhere.'),
  ('c2000000-0000-4000-8200-000000000076', 'c2000000-0000-4000-8100-000000000013', 4, 'قسم الطوارئ', 'قِسْم الطَّوَارِئ', 'Emergency department', 'Qism aṭ-ṭawāriʾ', 'msa', 'Critical hospital sign to recognize immediately while driving or visiting clinics.')
ON CONFLICT (id) DO UPDATE SET
  lesson_id = EXCLUDED.lesson_id,
  "order" = EXCLUDED."order",
  content_arabic = EXCLUDED.content_arabic,
  content_arabic_vocalized = EXCLUDED.content_arabic_vocalized,
  content_english = EXCLUDED.content_english,
  content_transliteration = EXCLUDED.content_transliteration,
  dialect = EXCLUDED.dialect,
  cultural_note = EXCLUDED.cultural_note;

-- 2. Lightweight beta funnel events (strict auth.uid() RLS, zero anon/PUBLIC exposure)
CREATE TABLE IF NOT EXISTS public.user_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_name text NOT NULL CHECK (
    event_name IN (
      'warmup_started',
      'warmup_completed',
      'listen_round_completed',
      'mission_started',
      'mission_completed',
      'flashcards_flipped',
      'offline_audio_cached'
    )
  ),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_events_user_created
  ON public.user_events (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_events_name_created
  ON public.user_events (event_name, created_at DESC);

ALTER TABLE public.user_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.user_events TO authenticated;

DROP POLICY IF EXISTS "Users can view own events" ON public.user_events;
CREATE POLICY "Users can view own events"
  ON public.user_events
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own events" ON public.user_events;
CREATE POLICY "Users can insert own events"
  ON public.user_events
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

-- 3. Service-role-only monotonic quota RPC (step 1 of zero-downtime lint 0029 remediation)
CREATE OR REPLACE FUNCTION public.consume_ai_quota_for_user(
  p_user_id uuid,
  p_has_audio boolean DEFAULT false,
  p_max_ai_turns integer DEFAULT 15,
  p_max_stt_turns integer DEFAULT 15
)
RETURNS TABLE(
  allowed boolean,
  remaining_ai integer,
  remaining_stt integer,
  daily_limit integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_today date := (timezone('UTC', now()))::date;
  v_ai_limit integer := LEAST(GREATEST(COALESCE(p_max_ai_turns, 15), 1), 100);
  v_stt_limit integer := LEAST(GREATEST(COALESCE(p_max_stt_turns, 15), 1), 100);
  v_ai_turns integer;
  v_stt_turns integer;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'p_user_id is required';
  END IF;

  INSERT INTO public.daily_usage_quotas (user_id, quota_date, ai_turns, stt_turns, updated_at)
  VALUES (p_user_id, v_today, 1, CASE WHEN p_has_audio THEN 1 ELSE 0 END, now())
  ON CONFLICT (user_id, quota_date)
  DO UPDATE SET
    ai_turns = public.daily_usage_quotas.ai_turns + 1,
    stt_turns = public.daily_usage_quotas.stt_turns + CASE WHEN p_has_audio THEN 1 ELSE 0 END,
    updated_at = now()
  WHERE public.daily_usage_quotas.ai_turns < v_ai_limit
    AND (NOT p_has_audio OR public.daily_usage_quotas.stt_turns < v_stt_limit)
  RETURNING public.daily_usage_quotas.ai_turns, public.daily_usage_quotas.stt_turns
  INTO v_ai_turns, v_stt_turns;

  IF FOUND THEN
    RETURN QUERY SELECT
      true,
      GREATEST(0, v_ai_limit - v_ai_turns),
      GREATEST(0, v_stt_limit - v_stt_turns),
      v_ai_limit;
    RETURN;
  END IF;

  SELECT q.ai_turns, q.stt_turns
  INTO v_ai_turns, v_stt_turns
  FROM public.daily_usage_quotas q
  WHERE q.user_id = p_user_id
    AND q.quota_date = v_today;

  v_ai_turns := COALESCE(v_ai_turns, v_ai_limit);
  v_stt_turns := COALESCE(v_stt_turns, v_stt_limit);

  RETURN QUERY SELECT
    false,
    GREATEST(0, v_ai_limit - v_ai_turns),
    GREATEST(0, v_stt_limit - v_stt_turns),
    v_ai_limit;
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_ai_quota_for_user(uuid, boolean, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota_for_user(uuid, boolean, integer, integer) TO service_role;
