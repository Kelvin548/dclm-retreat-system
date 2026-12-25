/**
 * Storage, 4-Section Data Model (Youth, Campus, Children, Adult),
 * Excel Headcount Structure, 2026 Program Outline, and Smart Merge
 */
const STORAGE_KEY = 'dclm_mampong_retreat_v3';

const SECTIONS = [
  { id: 'youth', label: 'Youth Section', short: 'Youth' },
  { id: 'campus', label: 'Campus Section', short: 'Campus' },
  { id: 'children', label: "Children's Section", short: 'Children' },
  { id: 'adult', label: 'Adult Section', short: 'Adult' }
];

const DEFAULT_DISTRICTS = [
  'Adiemmra',
  'Wiamoasi',
  'Bepoase',
  'Kwamang',
  'Agona',
  'Nsuta',
  'Unity',
  'A.B.R',
  'Kyerenfaso'
];

const DEFAULT_SESSIONS = [
  'FAITH CLINIC (7:00–8:30am)',
  'MORNING MESSAGE (8:45–9:45am)',
  'BIBLE TEACHING (10:00–11:30am)',
  'BIBLE STUDY (11:45–12:30pm)',
  'VARIETY (2:30–3:45pm)',
  "BELIEVERS' LIFE AND MINISTRY (4:00–5:15pm)",
  'REVIVAL SESSION (5:30–7:00pm)'
];

const PROGRAMME_2026_DAYS = [
  {
    dayName: 'THURSDAY, 24TH DECEMBER',
    dateLabel: 'Thu, Dec. 24',
    sessions: [
      {
        title: 'REVIVAL SESSION (5:30–7:00pm)',
        topic: 'Jesus, the perfect Saviour of perishing sinners - Matthew Chapters 1–3'
      }
    ]
  },
  {
    dayName: 'FRIDAY, 25TH DECEMBER',
    dateLabel: 'Fri, Dec. 25',
    sessions: [
      { title: 'FAITH CLINIC (7:00–8:30am)', topic: 'Triumph over the devil and all his works - Matthew Chapter 4' },
      { title: 'MORNING MESSAGE (8:45–9:45am)', topic: 'Jesus, the Saviour of all People' },
      { title: 'BIBLE TEACHING (10:00–11:30am)', topic: "Christ's message as the perpetual King of saints - Matthew Chapters 5–7" },
      { title: 'BIBLE STUDY (11:45–12:30pm)', topic: "Christ's supplication for our sanctification" },
      { title: 'VARIETY (2:30–3:45pm)', topic: 'Variety I: Jesus on the Wheel' },
      { title: "BELIEVERS' LIFE AND MINISTRY (4:00–5:15pm)", topic: "Naaman's Maid: Ministry in Everyday Places" },
      { title: 'REVIVAL SESSION (5:30–7:00pm)', topic: 'The dynamic and delegated healing power of Christ and His Apostles - Matthew Chapters 8–10' }
    ]
  },
  {
    dayName: 'SATURDAY, 26TH DECEMBER',
    dateLabel: 'Sat, Dec. 26',
    sessions: [
      { title: 'FAITH CLINIC (7:00–8:30am)', topic: 'Divine assurance and supernatural succour for the doubtful - Matthew Chapter 11' },
      { title: 'MORNING MESSAGE (8:45–9:45am)', topic: 'Jesus, the Sanctifier of Believers' },
      { title: 'BIBLE TEACHING (10:00–11:30am)', topic: 'Deep, unsearchable teaching of the Kingdom of God - Matthew Chapters 12–14' },
      { title: 'BIBLE STUDY (11:45–12:30pm)', topic: 'The infidelity of friendship with the world' },
      { title: 'VARIETY (2:30–3:45pm)', topic: 'Variety II: Open Mic Concert' },
      { title: "BELIEVERS' LIFE AND MINISTRY (4:00–5:15pm)", topic: 'Faith, Faithfulness and Fellowship in the Christlike Walk' },
      { title: 'REVIVAL SESSION (5:30–7:00pm)', topic: 'The transforming power of our transfigured Prince - Matthew Chapters 15–18' }
    ]
  },
  {
    dayName: 'SUNDAY, 27TH DECEMBER',
    dateLabel: 'Sun, Dec. 27',
    sessions: [
      { title: 'FAITH CLINIC (7:00–8:30am)', topic: 'Redeeming love and the permanence of marriage - Matthew Chapter 19' },
      { title: 'MORNING MESSAGE (8:45–9:45am)', topic: 'Jesus, the Baptiser in the Holy Spirit and Fire' },
      { title: 'BIBLE TEACHING (10:00–11:30am)', topic: 'The manifold ministry of our Messiah-King - Matthew Chapters 20–23' },
      { title: 'BIBLE STUDY (11:45–12:30pm)', topic: "The believer's life of godliness without worldliness" },
      { title: 'PRAYER SESSION (3:30–4:00pm)', topic: '"Oh that thou wouldest bless me indeed..."' },
      { title: "DAVID'S HARP (4:00–5:15pm)", topic: 'Faithfully Serving others with our God-given Gifts' },
      { title: 'FIVE LOAVES, TWO FISH (5:15–6:15pm)', topic: 'Small Acts, Great Impacts' },
      { title: 'REVIVAL SESSION (5:30–7:00pm)', topic: "Prophetic signs and preparations for Christ's Second Coming - Matthew Chapters 24–25" }
    ]
  },
  {
    dayName: 'MONDAY, 28TH DECEMBER',
    dateLabel: 'Mon, Dec. 28',
    sessions: [
      {
        title: 'CLOSING / MORNING SESSIONS',
        topic: 'The crucifixion and resurrection, coronation and reign of Christ the King - Matthew Chapters 26–28'
      },
      {
        title: 'DEPARTURE / SERVICE CHARGE',
        topic: 'Serving the Lord with our best'
      }
    ]
  }
];

function createEmptyDay(dayNum, dayDef, districts) {
  const manualCounts = {};
  districts.forEach((d) => {
    manualCounts[d] = { male: 0, female: 0, nm: 0 };
  });

  const attendance = (dayDef.sessions || []).map((item, idx) => ({
    id: `d${dayNum}_s${idx + 1}`,
    title: typeof item === 'string' ? item : item.title,
    topic: typeof item === 'string' ? '' : item.topic || '',
    male: '',
    female: '',
    preacher: ''
  }));

  return {
    dayNumber: dayNum,
    dayName: dayDef.dayName,
    dateLabel: dayDef.dateLabel,
    visitors: 0,
    manualCounts,
    headcounts: {
      members: { male: 0, female: 0 },
      visitors: { male: 0, female: 0 },
      workers: { male: 0, female: 0 },
      altarCall: { male: 0, female: 0 },
      waterBaptism: { male: 0, female: 0 }
    },
    participants: [],
    altarRecords: [],
    attendance,
    goodThings: '',
    challenges: ''
  };
}

function createSectionDays(districts) {
  return PROGRAMME_2026_DAYS.map((dayDef, i) => createEmptyDay(i + 1, dayDef, districts));
}

function createDefaultState() {
  const districts = [...DEFAULT_DISTRICTS];
  const sessions = [...DEFAULT_SESSIONS];

  const sectionsData = {};
  SECTIONS.forEach((sec) => {
    sectionsData[sec.id] = createSectionDays(districts);
  });

  return {
    version: 3,
    firebaseUrl: '',
    meta: {
      ministry: 'DEEPER CHRISTIAN LIFE MINISTRY',
      division: 'MAMPONG DIVISION — 2026 DECEMBER RETREAT',
      programName: 'FRESH FOCUS ON JESUS OUR REDEEMER',
      venue: 'DEEPER CAMPGROUND, ASH-MAMPONG ADIEMMRA',
      dates: '24th to 28th December, 2026',
      officer: 'Kelvyn Honora',
      role: 'Attendance & Registration Officer',
      intro:
        'This report presents a summary of activities and events that took place during the five-day 2026 December Retreat. The report focuses on daily attendance, registration across all sections, altar calls, water baptisms, workers/leaders, achievements, and challenges encountered throughout the program.'
    },
    flyerDataUrl: '',
    districts,
    defaultSessions: sessions,
    sectionsData,
    overall: {
      achievements:
        'Proper registration of members, visitors, and workers across all sections\nAccurate attendance, altar call, and water baptism records for all five days\nOrderly participation throughout the program\nProgram ended successfully with positive spiritual impact',
      challenges: '',
      conclusion:
        'In conclusion, the five-day program was successful despite a few challenges. Attendance and registration were properly managed, and accurate records were kept throughout the program.',
      recommendations:
        'Emphasize punctuality to participants\nContinue using digital registration for faster compilation',
      genObsYouth: '',
      genObsService: ''
    }
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.sectionsData || !parsed.sectionsData.youth) {
      return createDefaultState();
    }
    return parsed;
  } catch (err) {
    console.error('Failed to load state:', err);
    return createDefaultState();
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function mergeAppData(current, incoming) {
  if (!incoming || !incoming.sectionsData) {
    throw new Error('Invalid retreat data file.');
  }

  const merged = JSON.parse(JSON.stringify(current));
  let addedParticipants = 0;

  if (Array.isArray(incoming.districts)) {
    incoming.districts.forEach((d) => {
      if (d && !merged.districts.includes(d)) merged.districts.push(d);
    });
  }

  SECTIONS.forEach((sec) => {
    const curDays = merged.sectionsData[sec.id] || [];
    const incDays = incoming.sectionsData[sec.id] || [];

    for (let i = 0; i < 5; i++) {
      const curDay = curDays[i];
      const incDay = incDays[i];
      if (!curDay || !incDay) continue;

      const existingIds = new Set((curDay.participants || []).map((p) => p.id));
      (incDay.participants || []).forEach((p) => {
        if (p && p.id && !existingIds.has(p.id)) {
          curDay.participants.push(p);
          existingIds.add(p.id);
          addedParticipants++;
        }
      });

      if (!curDay.altarRecords) curDay.altarRecords = [];
      const existingAltarIds = new Set(curDay.altarRecords.map((a) => a.id));
      (incDay.altarRecords || []).forEach((a) => {
        if (a && a.id && !existingAltarIds.has(a.id)) {
          curDay.altarRecords.push(a);
          existingAltarIds.add(a.id);
        }
      });

      // Merge headcounts (take higher/non-zero)
      if (incDay.headcounts) {
        ['members', 'visitors', 'workers', 'altarCall', 'waterBaptism'].forEach((k) => {
          const curH = curDay.headcounts[k] || { male: 0, female: 0 };
          const incH = incDay.headcounts[k] || { male: 0, female: 0 };
          if ((curH.male || 0) === 0 && (incH.male || 0) > 0) curH.male = incH.male;
          if ((curH.female || 0) === 0 && (incH.female || 0) > 0) curH.female = incH.female;
          curDay.headcounts[k] = curH;
        });
      }

      // Attendance
      (incDay.attendance || []).forEach((incSess) => {
        const match = (curDay.attendance || []).find(
          (s) => s.title.toLowerCase() === incSess.title.toLowerCase()
        );
        if (match) {
          if (match.male === '' && incSess.male !== '') match.male = incSess.male;
          if (match.female === '' && incSess.female !== '') match.female = incSess.female;
          if (!match.preacher && incSess.preacher) match.preacher = incSess.preacher;
        }
      });

      if (incDay.goodThings && !curDay.goodThings.includes(incDay.goodThings)) {
        curDay.goodThings = [curDay.goodThings, incDay.goodThings].filter(Boolean).join('\n');
      }
      if (incDay.challenges && !curDay.challenges.includes(incDay.challenges)) {
        curDay.challenges = [curDay.challenges, incDay.challenges].filter(Boolean).join('\n');
      }
    }
  });

  return { merged, addedParticipants };
}
