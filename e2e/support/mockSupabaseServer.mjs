import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const DEFAULT_MOCK_SUPABASE_PORT = 54325;

const PERSONAS = {
  'e2e-new-user': {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'newlearner@kalima.test',
    fullName: 'New Learner',
    initialLevel: null,
    initialDialect: 'gulf',
    initialTrack: 'expat',
    initialGccCountry: 'AE',
    initialTimezone: 'Asia/Dubai',
    initialGoals: [],
  },
  'e2e-onboarded-user': {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'nora@kalima.test',
    fullName: 'Nora Hassan',
    initialLevel: 'beginner',
    initialDialect: 'gulf',
    initialTrack: 'expat',
    initialGccCountry: 'AE',
    initialTimezone: 'Asia/Dubai',
    initialGoals: ['Travel & everyday conversation'],
  },
};

const SEED_CURRICULA = [
  {
    id: '00000000-0000-4000-9000-000000000001',
    slug: 'everyday-arabic-basics',
    name: 'Everyday Arabic Basics',
    description: 'Master greetings, introductions, and polite everyday phrases.',
    target_level: 'beginner',
    dialect_scope: 'gcc_shared',
    audience_track: 'visitor',
    order_index: 1,
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-9000-000000000002',
    slug: 'levantine-cafe-conversation',
    name: 'Levantine Cafe Conversation',
    description: 'Order coffee, chat naturally, and handle bills in Levantine Arabic.',
    target_level: 'intermediate',
    dialect_scope: 'gulf',
    audience_track: 'expat',
    order_index: 2,
    is_active: true,
    created_at: '2026-01-02T00:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-9000-000000000003',
    slug: 'omani-everyday',
    name: 'Everyday Omani Arabic',
    description: 'Warm Muscat greetings, Omani daily expressions, and Muttrah souq phrases.',
    target_level: 'beginner',
    dialect_scope: 'omani',
    audience_track: 'both',
    order_index: 3,
    is_active: true,
    created_at: '2026-01-03T00:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-9000-000000000099',
    slug: null,
    name: 'Hidden Legacy MSA Track',
    description: 'Archived placeholder curriculum.',
    target_level: 'beginner',
    dialect_scope: 'msa_bridge',
    audience_track: 'both',
    order_index: 99,
    is_active: false,
    created_at: '2026-01-04T00:00:00.000Z',
  },
];

const SEED_LESSONS = [
  {
    id: '00000000-0000-4000-9100-000000000001',
    curriculum_id: '00000000-0000-4000-9000-000000000001',
    order: 1,
    title: 'Greetings & Introductions',
    objective: 'Greet someone warmly and ask how they are doing.',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-9100-000000000002',
    curriculum_id: '00000000-0000-4000-9000-000000000001',
    order: 2,
    title: 'Polite Requests',
    objective: 'Say thank you and ask politely for help.',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-9100-000000000003',
    curriculum_id: '00000000-0000-4000-9000-000000000002',
    order: 1,
    title: 'Ordering at a Cafe',
    objective: 'Ask for tea or coffee naturally.',
    created_at: '2026-01-02T00:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-9100-000000000004',
    curriculum_id: '00000000-0000-4000-9000-000000000003',
    order: 1,
    title: 'Muscat Greetings & Politeness',
    objective: 'Start natural Omani small talk warmly.',
    created_at: '2026-01-03T00:00:00.000Z',
  },
];

const SEED_LESSON_ITEMS = [
  {
    id: '00000000-0000-4000-9200-000000000001',
    lesson_id: '00000000-0000-4000-9100-000000000001',
    order: 1,
    content_arabic: 'مرحبا',
    content_arabic_vocalized: 'مَرْحَبًا',
    content_english: 'Hello',
    content_transliteration: 'Marhaban',
    dialect: 'shared',
    audio_url: null,
    cultural_note: 'Warm, friendly welcome used across the GCC.',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-9200-000000000002',
    lesson_id: '00000000-0000-4000-9100-000000000001',
    order: 2,
    content_arabic: 'كيف الحال',
    content_arabic_vocalized: 'كَيْفَ الْحَال',
    content_english: 'How are you?',
    content_transliteration: 'Kayf al-hal?',
    dialect: 'shared',
    audio_url: null,
    cultural_note: 'Follow up with a relaxed greeting before asking about plans.',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-9200-000000000003',
    lesson_id: '00000000-0000-4000-9100-000000000002',
    order: 1,
    content_arabic: 'شكرا',
    content_arabic_vocalized: 'شُكْرًا',
    content_english: 'Thank you',
    content_transliteration: 'Shukran',
    dialect: 'shared',
    audio_url: null,
    cultural_note: 'Pair with Ya‘tik al-afiyah for extra warmth.',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-9200-000000000004',
    lesson_id: '00000000-0000-4000-9100-000000000003',
    order: 1,
    content_arabic: 'ممكن قهوة لو سمحت',
    content_arabic_vocalized: 'مُمْكِنْ قَهْوَة لَوْ سَمَحْت',
    content_english: 'Could I have a coffee, please?',
    content_transliteration: 'Mumkin qahwa law samaht?',
    dialect: 'gulf',
    audio_url: null,
    cultural_note: 'Everyday café ordering across Gulf coffee spots.',
    created_at: '2026-01-02T00:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-9200-000000000005',
    lesson_id: '00000000-0000-4000-9100-000000000004',
    order: 1,
    content_arabic: 'مو أخبارك؟',
    content_arabic_vocalized: 'مُو أَخْبَارَك؟',
    content_english: 'How are things?',
    content_transliteration: 'Mo akhbarak?',
    dialect: 'omani',
    audio_url: null,
    cultural_note: 'Signature Muscat & Omani warm greeting.',
    created_at: '2026-01-03T00:00:00.000Z',
  },
];

function createInitialState() {
  const profiles = Object.values(PERSONAS).map((persona) => ({
    id: persona.id,
    name: persona.initialLevel === null ? 'Anonymous' : persona.fullName,
    email: persona.email,
    level: persona.initialLevel,
    dialect: persona.initialDialect,
    track: persona.initialTrack,
    gcc_country: persona.initialGccCountry,
    timezone: persona.initialTimezone,
    goals: [...persona.initialGoals],
    created_at: '2026-01-01T00:00:00.000Z',
  }));

  return {
    profiles,
    curricula: SEED_CURRICULA.map((c) => ({ ...c })),
    lessons: SEED_LESSONS.map((l) => ({ ...l })),
    lesson_items: SEED_LESSON_ITEMS.map((item) => ({ ...item })),
    user_enrollments: [],
    user_lesson_progress: [],
    conversation_sessions: [],
    conversation_turns: [],
    daily_usage_quotas: [],
    user_mission_progress: [],
    user_listening_reviews: [],
    user_events: [],
    beta_waitlist: [],
    revokedTokens: new Set(),
  };
}

function base64Url(input) {
  return Buffer.from(JSON.stringify(input)).toString('base64url');
}

function makeJwt(user) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const header = base64Url({ alg: 'HS256', typ: 'JWT' });
  const payload = base64Url({
    aud: 'authenticated',
    exp,
    sub: user.id,
    email: user.email,
    role: 'authenticated',
    aal: 'aal1',
    session_id: `e2e-session-${user.id}`,
  });
  return { token: `${header}.${payload}.e2e-signature`, exp };
}

function buildAuthUser(persona) {
  return {
    id: persona.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: persona.email,
    user_metadata: { full_name: persona.fullName, name: persona.fullName },
    app_metadata: { provider: 'google', providers: ['google'] },
    created_at: '2026-01-01T00:00:00.000Z',
  };
}

function parseBearerUser(req, state) {
  const authHeader = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match) return null;

  const token = match[1];
  if (state.revokedTokens.has(token)) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (!payload?.sub) return null;
    const persona = Object.values(PERSONAS).find((p) => p.id === payload.sub);
    return persona ? { persona, token } : null;
  } catch {
    return null;
  }
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function sendJson(res, statusCode, payload, extraHeaders = {}, reqHeaders = {}) {
  const requestedHeaders = reqHeaders['access-control-request-headers'];
  const allowHeaders = requestedHeaders
    ? requestedHeaders
    : 'apikey, authorization, content-type, x-client-info, x-supabase-api-version, prefer, range, accept-profile, content-profile';
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': allowHeaders,
    ...extraHeaders,
  });
  if (statusCode === 204) {
    res.end();
    return;
  }
  res.end(JSON.stringify(payload));
}

function applyPostgrestFilters(rows, searchParams) {
  let result = [...rows];
  for (const [key, value] of searchParams.entries()) {
    if (key === 'select' || key === 'order' || key === 'limit' || key === 'on_conflict' || key === 'offset') {
      continue;
    }
    if (value.startsWith('eq.')) {
      const expected = value.slice(3);
      result = result.filter((row) => String(row[key] ?? '') === expected);
    } else if (value.startsWith('neq.')) {
      const disallowed = value.slice(4);
      result = result.filter((row) => String(row[key] ?? '') !== disallowed);
    } else if (value.startsWith('lte.')) {
      const bound = value.slice(4);
      result = result.filter((row) => String(row[key] ?? '') <= bound);
    } else if (value.startsWith('in.(') && value.endsWith(')')) {
      const allowed = new Set(
        value
          .slice(4, -1)
          .split(',')
          .map((item) => item.replace(/^"|"$/g, '').trim())
      );
      result = result.filter((row) => allowed.has(String(row[key] ?? '')));
    }
  }
  return result;
}

function applyOrderAndLimit(rows, searchParams) {
  const result = [...rows];
  const orderParam = searchParams.get('order');
  if (orderParam) {
    const clauses = orderParam
      .split(',')
      .map((part) => {
        const [column, direction = 'asc'] = part.trim().split('.');
        return { column, dir: direction === 'desc' ? -1 : 1 };
      })
      .filter((c) => c.column);

    result.sort((a, b) => {
      for (const { column, dir } of clauses) {
        const av = a[column];
        const bv = b[column];
        const cmp =
          typeof av === 'number' && typeof bv === 'number'
            ? av - bv
            : String(av ?? '').localeCompare(String(bv ?? ''));
        if (cmp !== 0) return cmp * dir;
      }
      return 0;
    });
  }
  const limitParam = searchParams.get('limit');
  if (limitParam) {
    const limit = Number.parseInt(limitParam, 10);
    if (Number.isFinite(limit) && limit >= 0) {
      return result.slice(0, limit);
    }
  }
  return result;
}

function computeDashboardData(state, userId) {
  return state.user_enrollments
    .filter((enr) => enr.user_id === userId)
    .map((enr) => {
      const curriculum = state.curricula.find((c) => c.id === enr.curriculum_id);
      const lessons = state.lessons.filter((l) => l.curriculum_id === enr.curriculum_id);
      const completed = state.user_lesson_progress.filter(
        (p) => p.enrollment_id === enr.id && p.status === 'completed'
      );
      return {
        enrollment_id: enr.id,
        curriculum_id: enr.curriculum_id,
        curriculum_name: curriculum?.name || '',
        curriculum_description: curriculum?.description || '',
        total_lessons: lessons.length,
        completed_lessons: completed.length,
      };
    });
}

function toLocalDayKey(isoOrDate, timeZone) {
  const d = typeof isoOrDate === 'string' || typeof isoOrDate === 'number' ? new Date(isoOrDate) : isoOrDate;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function computeActivityStats(state, requestedUserId, callerId) {
  if (!callerId || requestedUserId !== callerId) {
    return [{ current_streak: 0, recent_lessons: [] }];
  }

  const profile = state.profiles.find((p) => p.id === callerId);
  const userTz = profile?.timezone || 'Asia/Dubai';

  const ownedEnrollmentIds = new Set(
    state.user_enrollments.filter((e) => e.user_id === callerId).map((e) => e.id)
  );

  const completed = state.user_lesson_progress
    .filter((p) => ownedEnrollmentIds.has(p.enrollment_id) && p.status === 'completed' && p.completed_at)
    .map((p) => {
      const lesson = state.lessons.find((l) => l.id === p.lesson_id);
      return {
        title: lesson?.title || 'Lesson',
        completed_at: p.completed_at,
        day: toLocalDayKey(p.completed_at, userTz),
      };
    })
    .sort((a, b) => b.completed_at.localeCompare(a.completed_at));

  const distinctDays = Array.from(new Set(completed.map((c) => c.day))).sort((a, b) => b.localeCompare(a));
  let streak = 0;
  if (distinctDays.length > 0) {
    const today = toLocalDayKey(new Date(), userTz);
    const yesterday = toLocalDayKey(new Date(Date.now() - 86_400_000), userTz);
    let cursor = distinctDays[0] === today ? today : distinctDays[0] === yesterday ? yesterday : null;
    const daySet = new Set(distinctDays);
    while (cursor && daySet.has(cursor)) {
      streak += 1;
      const prevMs = Date.parse(`${cursor}T12:00:00.000Z`) - 86_400_000;
      cursor = new Date(prevMs).toISOString().slice(0, 10);
    }
  }

  return [
    {
      current_streak: streak,
      recent_lessons: completed.slice(0, 3).map(({ title, completed_at }) => ({ title, completed_at })),
    },
  ];
}

function computeNextLessonForEnrollment(state, enrollmentId, callerId) {
  const enrollment = state.user_enrollments.find(
    (e) => e.id === enrollmentId && e.user_id === callerId
  );
  if (!enrollment) return [];

  const completedIds = new Set(
    state.user_lesson_progress
      .filter((p) => p.enrollment_id === enrollmentId && p.status === 'completed')
      .map((p) => p.lesson_id)
  );

  const nextLesson = state.lessons
    .filter((l) => l.curriculum_id === enrollment.curriculum_id && !completedIds.has(l.id))
    .sort((a, b) => a.order - b.order)[0];

  if (!nextLesson) return [];

  const content = state.lesson_items
    .filter((item) => item.lesson_id === nextLesson.id)
    .sort((a, b) => a.order - b.order)
    .map((item) => item.content_arabic);

  return [
    {
      lesson_id: nextLesson.id,
      lesson_order: nextLesson.order,
      lesson_title: nextLesson.title,
      content,
    },
  ];
}

export function createMockSupabaseServer() {
  let state = createInitialState();

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        sendJson(res, 204, {}, {}, req.headers);
        return;
      }

      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const path = url.pathname;

      if (req.method === 'GET' && path === '/health') {
        sendJson(res, 200, { ok: true });
        return;
      }

      if (req.method === 'POST' && path === '/__e2e__/reset') {
        state = createInitialState();
        sendJson(res, 200, { ok: true });
        return;
      }

      // --- Auth routes ---
      if (req.method === 'POST' && path === '/auth/v1/token') {
        const body = await readJsonBody(req);
        const grantType = url.searchParams.get('grant_type');

        let persona = null;
        if (grantType === 'pkce') {
          persona = PERSONAS[body.auth_code] || null;
        } else if (grantType === 'refresh_token' && typeof body.refresh_token === 'string') {
          const key = body.refresh_token.replace(/^refresh:/, '');
          persona = PERSONAS[key] || null;
        }

        if (!persona) {
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid E2E auth code' });
          return;
        }

        const { token, exp } = makeJwt(persona);
        const personaKey = Object.entries(PERSONAS).find(([, value]) => value.id === persona.id)?.[0];
        sendJson(res, 200, {
          access_token: token,
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: exp,
          refresh_token: `refresh:${personaKey}`,
          user: buildAuthUser(persona),
        });
        return;
      }

      if (req.method === 'GET' && path === '/auth/v1/user') {
        const auth = parseBearerUser(req, state);
        if (!auth) {
          sendJson(res, 401, { message: 'Invalid JWT' });
          return;
        }
        sendJson(res, 200, buildAuthUser(auth.persona));
        return;
      }

      if (req.method === 'POST' && path === '/auth/v1/logout') {
        const auth = parseBearerUser(req, state);
        if (auth) state.revokedTokens.add(auth.token);
        sendJson(res, 204, {});
        return;
      }

      // --- RPC routes ---
      if (req.method === 'POST' && path.startsWith('/rest/v1/rpc/')) {
        const auth = parseBearerUser(req, state);
        if (!auth) {
          sendJson(res, 401, { message: 'Authentication required' });
          return;
        }

        const rpcName = path.replace('/rest/v1/rpc/', '');
        const body = await readJsonBody(req);

        if (rpcName === 'get_user_dashboard_data') {
          sendJson(res, 200, computeDashboardData(state, auth.persona.id));
          return;
        }
        if (rpcName === 'get_user_activity_stats') {
          sendJson(res, 200, computeActivityStats(state, body.p_user_id, auth.persona.id));
          return;
        }
        if (rpcName === 'get_next_lesson_for_enrollment') {
          sendJson(res, 200, computeNextLessonForEnrollment(state, body.enrollment_id_param, auth.persona.id));
          return;
        }
        if (rpcName === 'consume_ai_quota' || rpcName === 'consume_ai_quota_for_user') {
          const targetUserId =
            rpcName === 'consume_ai_quota_for_user' && typeof body.p_user_id === 'string'
              ? body.p_user_id
              : auth.persona.id;
          const today = new Date().toISOString().slice(0, 10);
          const hasAudio = Boolean(body.p_has_audio);
          const aiLimit = Math.min(Math.max(Number(body.p_max_ai_turns || 15), 1), 100);
          const sttLimit = Math.min(Math.max(Number(body.p_max_stt_turns || 15), 1), 100);
          let quotaRow = state.daily_usage_quotas.find(
            (q) => q.user_id === targetUserId && q.quota_date === today
          );
          if (!quotaRow) {
            quotaRow = { user_id: targetUserId, quota_date: today, ai_turns: 0, stt_turns: 0 };
            state.daily_usage_quotas.push(quotaRow);
          }
          const allowed =
            quotaRow.ai_turns < aiLimit && (!hasAudio || quotaRow.stt_turns < sttLimit);
          if (allowed) {
            quotaRow.ai_turns += 1;
            if (hasAudio) quotaRow.stt_turns += 1;
          }
          sendJson(res, 200, [
            {
              allowed,
              remaining_ai: Math.max(0, aiLimit - quotaRow.ai_turns),
              remaining_stt: Math.max(0, sttLimit - quotaRow.stt_turns),
              daily_limit: aiLimit,
            },
          ]);
          return;
        }

        sendJson(res, 404, { message: `Unknown RPC: ${rpcName}` });
        return;
      }

      // --- PostgREST table routes ---
      if (path.startsWith('/rest/v1/')) {
        const table = path.replace('/rest/v1/', '');
        const auth = parseBearerUser(req, state);
        const rows = state[table];

        if (!Array.isArray(rows)) {
          sendJson(res, 404, { message: `Unknown table: ${table}` });
          return;
        }

        // beta_waitlist allows write-only INSERT for anon and authenticated callers
        if (table === 'beta_waitlist') {
          if (req.method !== 'POST') {
            sendJson(res, 403, { code: '42501', message: 'permission denied for table beta_waitlist' });
            return;
          }
          const payload = await readJsonBody(req);
          const entries = Array.isArray(payload) ? payload : [payload];
          for (const entry of entries) {
            const email = typeof entry.email === 'string' ? entry.email.trim().toLowerCase() : '';
            if (!email || !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
              sendJson(res, 400, { code: '23514', message: 'beta_waitlist_email_format check violated' });
              return;
            }
            if (rows.some((r) => r.email === email)) {
              sendJson(res, 409, {
                code: '23505',
                details: 'Key (email) already exists.',
                hint: null,
                message: 'duplicate key value violates unique constraint "beta_waitlist_email_key"',
              });
              return;
            }
            rows.push({
              id: crypto.randomUUID(),
              email,
              name: typeof entry.name === 'string' ? entry.name : null,
              source: typeof entry.source === 'string' ? entry.source : 'landing-beta',
              created_at: new Date().toISOString(),
            });
          }
          sendJson(res, 201, []);
          return;
        }

        // Enforce authenticated RLS behavior across all remaining app tables
        if (!auth) {
          sendJson(res, 200, []);
          return;
        }

        const wantsSingleObject = (req.headers.accept || '').includes('application/vnd.pgrst.object+json');

        if (req.method === 'GET') {
          let scoped = rows;
          if (table === 'profiles') scoped = rows.filter((r) => r.id === auth.persona.id);
          if (table === 'user_enrollments') scoped = rows.filter((r) => r.user_id === auth.persona.id);
          if (table === 'conversation_sessions') scoped = rows.filter((r) => r.user_id === auth.persona.id);
          if (table === 'conversation_turns') scoped = rows.filter((r) => r.user_id === auth.persona.id);
          if (table === 'daily_usage_quotas') scoped = rows.filter((r) => r.user_id === auth.persona.id);
          if (table === 'user_mission_progress') scoped = rows.filter((r) => r.user_id === auth.persona.id);
          if (table === 'user_listening_reviews') scoped = rows.filter((r) => r.user_id === auth.persona.id);
          if (table === 'user_events') scoped = rows.filter((r) => r.user_id === auth.persona.id);
          if (table === 'user_lesson_progress') {
            const ownedEnrollments = new Set(
              state.user_enrollments.filter((e) => e.user_id === auth.persona.id).map((e) => e.id)
            );
            scoped = rows.filter((r) => ownedEnrollments.has(r.enrollment_id));
          }

          const filtered = applyOrderAndLimit(applyPostgrestFilters(scoped, url.searchParams), url.searchParams);
          if (wantsSingleObject) {
            if (filtered.length !== 1) {
              sendJson(res, 406, {
                code: 'PGRST116',
                details: `The result contains ${filtered.length} rows`,
                hint: null,
                message: 'JSON object requested, multiple (or no) rows returned',
              });
              return;
            }
            sendJson(res, 200, filtered[0]);
            return;
          }

          sendJson(res, 200, filtered);
          return;
        }

        if (req.method === 'POST') {
          if (table === 'daily_usage_quotas') {
            sendJson(res, 403, { code: '42501', message: 'permission denied for table daily_usage_quotas' });
            return;
          }
          const payload = await readJsonBody(req);
          const items = Array.isArray(payload) ? payload : [payload];
          const conflictParam = url.searchParams.get('on_conflict') || '';
          const conflictKeys = conflictParam
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean);

          const saved = items.map((entry) => {
            const existingIndex =
              conflictKeys.length > 0
                ? rows.findIndex((row) => conflictKeys.every((k) => String(row[k] ?? '') === String(entry[k] ?? '')))
                : -1;

            if (existingIndex >= 0) {
              const updated = { ...rows[existingIndex], ...entry };
              rows[existingIndex] = updated;
              return updated;
            }

            const created = {
              id: entry.id || crypto.randomUUID(),
              created_at: entry.created_at || new Date().toISOString(),
              enrolled_at: entry.enrolled_at || new Date().toISOString(),
              ...entry,
            };
            rows.push(created);
            return created;
          });

          if (wantsSingleObject) {
            sendJson(res, 201, saved[0]);
            return;
          }
          sendJson(res, 201, saved);
          return;
        }

        if (req.method === 'PATCH') {
          const patch = await readJsonBody(req);
          const targets = applyPostgrestFilters(rows, url.searchParams);
          const targetIds = new Set(targets.map((t) => t.id));
          const updatedRows = [];
          for (let i = 0; i < rows.length; i += 1) {
            if (targetIds.has(rows[i].id)) {
              rows[i] = { ...rows[i], ...patch };
              updatedRows.push(rows[i]);
            }
          }
          sendJson(res, 200, wantsSingleObject ? updatedRows[0] ?? null : updatedRows);
          return;
        }

        if (req.method === 'DELETE') {
          if (table === 'daily_usage_quotas') {
            sendJson(res, 403, { code: '42501', message: 'permission denied for table daily_usage_quotas' });
            return;
          }
          let scoped = rows;
          if (
            table === 'user_enrollments' ||
            table === 'conversation_sessions' ||
            table === 'conversation_turns' ||
            table === 'user_listening_reviews'
          ) {
            scoped = rows.filter((r) => r.user_id === auth.persona.id);
          }
          const targets = applyPostgrestFilters(scoped, url.searchParams);
          const targetIds = new Set(targets.map((t) => t.id));
          for (let i = rows.length - 1; i >= 0; i -= 1) {
            if (targetIds.has(rows[i].id)) {
              rows.splice(i, 1);
            }
          }
          if (table === 'conversation_sessions') {
            for (let i = state.conversation_turns.length - 1; i >= 0; i -= 1) {
              if (targetIds.has(state.conversation_turns[i].session_id)) {
                state.conversation_turns.splice(i, 1);
              }
            }
          }
          sendJson(res, 200, wantsSingleObject ? targets[0] ?? null : targets);
          return;
        }
      }

      sendJson(res, 404, { message: `Unhandled mock route: ${req.method} ${path}` });
    } catch (err) {
      sendJson(res, 500, { message: err instanceof Error ? err.message : String(err) });
    }
  });

  return server;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const port = Number(process.env.MOCK_SUPABASE_PORT || DEFAULT_MOCK_SUPABASE_PORT);
  const server = createMockSupabaseServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`Mock Supabase server listening on http://127.0.0.1:${port}`);
  });
}
