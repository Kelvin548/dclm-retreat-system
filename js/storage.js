/**
 * Storage, Data Model, 2025 Sample Data, and Multi-Leader Smart Merge
 */
const STORAGE_KEY = 'dclm_mampong_retreat_v2';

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
    dateLabel: 'Thu, Dec. 24',
    sessions: [
      {
        title: 'REVIVAL SESSION (5:30–7:00pm)',
        topic: 'Jesus, the perfect Saviour of perishing sinners - Matthew Chapters 1–3'
      }
    ]
  },
  {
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

function createEmptyDay(dayNum, dateLabel, districts, sessions) {
  const manualCounts = {};
  districts.forEach((d) => {
    manualCounts[d] = { boys: 0, girls: 0, nm: 0 };
  });

  const attendance = sessions.map((item, idx) => {
    const title = typeof item === 'string' ? item : item.title;
    const topic = typeof item === 'string' ? '' : item.topic || '';
    return {
      id: `d${dayNum}_s${idx + 1}`,
      title,
      topic,
      boys: '',
      girls: '',
      preacher: ''
    };
  });

  return {
    dayNumber: dayNum,
    dateLabel,
    visitors: 0,
    manualCounts,
    participants: [],
    attendance,
    goodThings: '',
    challenges: ''
  };
}

function createDefaultState() {
  const districts = [...DEFAULT_DISTRICTS];
  const sessions = [...DEFAULT_SESSIONS];

  return {
    version: 2,
    meta: {
      ministry: 'DEEPER CHRISTIAN LIFE MINISTRY',
      division: 'MAMPONG DIVISION — 2026 DECEMBER RETREAT (YOUTHS)',
      programName: 'FRESH FOCUS ON JESUS OUR REDEEMER',
      venue: 'ADIEMMRA',
      dates: '24th to 28th December, 2026',
      officer: 'Kelvyn Honora',
      role: 'Attendance & Registration Officer',
      intro:
        'This report presents a summary of activities and events that took place during the five-day 2026 December Retreat (Youths). The report focuses on daily attendance, registration, major activities, achievements, and challenges encountered throughout the program.'
    },
    flyerDataUrl: '',
    districts,
    defaultSessions: sessions,
    days: PROGRAMME_2026_DAYS.map((d, i) => createEmptyDay(i + 1, d.dateLabel, districts, d.sessions)),
    overall: {
      achievements:
        'Proper registration of members and visitors\nAccurate attendance records for all five days\nOrderly participation throughout the program\nProgram ended successfully with positive spiritual impact',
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
    if (!parsed || !Array.isArray(parsed.days) || parsed.days.length !== 5) {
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
  if (!incoming || !Array.isArray(incoming.days) || incoming.days.length !== 5) {
    throw new Error('Invalid retreat data file.');
  }

  const merged = JSON.parse(JSON.stringify(current));
  let addedParticipants = 0;

  // Ensure any new districts from incoming are included
  if (Array.isArray(incoming.districts)) {
    incoming.districts.forEach((d) => {
      if (d && !merged.districts.includes(d)) {
        merged.districts.push(d);
      }
    });
  }

  for (let i = 0; i < 5; i++) {
    const curDay = merged.days[i];
    const incDay = incoming.days[i];
    if (!incDay) continue;

    // Merge participants without duplicating by id
    const existingIds = new Set(curDay.participants.map((p) => p.id));
    (incDay.participants || []).forEach((p) => {
      if (p && p.id && !existingIds.has(p.id)) {
        curDay.participants.push(p);
        existingIds.add(p.id);
        addedParticipants++;
      }
    });

    // Merge manual counts by adding if current is 0 (or summing if incoming has entries)
    Object.keys(incDay.manualCounts || {}).forEach((dist) => {
      if (!curDay.manualCounts[dist]) {
        curDay.manualCounts[dist] = { boys: 0, girls: 0, nm: 0 };
      }
      const incC = incDay.manualCounts[dist];
      const curC = curDay.manualCounts[dist];
      if (curC.boys === 0 && incC.boys > 0) curC.boys = incC.boys;
      if (curC.girls === 0 && incC.girls > 0) curC.girls = incC.girls;
      if (curC.nm === 0 && incC.nm > 0) curC.nm = incC.nm;
    });

    // Visitors: take higher or non-zero
    if ((incDay.visitors || 0) > (curDay.visitors || 0)) {
      curDay.visitors = incDay.visitors;
    }

    // Attendance: fill empty sessions from incoming
    (incDay.attendance || []).forEach((incSess) => {
      const match = curDay.attendance.find(
        (s) => s.title.toLowerCase() === incSess.title.toLowerCase()
      );
      if (match) {
        if (match.boys === '' && incSess.boys !== '') match.boys = incSess.boys;
        if (match.girls === '' && incSess.girls !== '') match.girls = incSess.girls;
        if (!match.preacher && incSess.preacher) match.preacher = incSess.preacher;
      } else {
        curDay.attendance.push({ ...incSess });
      }
    });

    // Notes
    if (incDay.goodThings && !curDay.goodThings.includes(incDay.goodThings)) {
      curDay.goodThings = [curDay.goodThings, incDay.goodThings].filter(Boolean).join('\n');
    }
    if (incDay.challenges && !curDay.challenges.includes(incDay.challenges)) {
      curDay.challenges = [curDay.challenges, incDay.challenges].filter(Boolean).join('\n');
    }
  }

  return { merged, addedParticipants };
}

function get2025SampleData() {
  const sample = createDefaultState();
  sample.meta.dates = '24th to 28th December, 2025';
  sample.meta.division = 'MAMPONG DIVISION DECEMBER RETREAT, 2025 (YOUTH)';

  const reg2025 = [
    // Day 1
    {
      date: '24th',
      visitors: 2,
      counts: {
        Adiemmra: [5, 5, 0], Wiamoasi: [6, 2, 0], Bepoase: [11, 5, 0],
        Kwamang: [1, 0, 0], Agona: [14, 4, 0], Nsuta: [2, 25, 0],
        Unity: [0, 7, 0], 'A.B.R': [4, 3, 0], Kyerenfaso: [8, 4, 0]
      },
      att: [
        ['FAITH CLINIC', '', '', ''],
        ['MORNING MESSAGE', '', '', ''],
        ['BIBLE TEACHING', '', '', ''],
        ['BIBLE STUDY', '', '', ''],
        ["BELIEVER'S MINISTRY", '', '', ''],
        ['EVENING MESSAGE', '', '', ''],
        ['REVIVAL SESSION', 53, 59, '']
      ],
      good: 'High turnout on the first day\nParticipants were cooperative during registration',
      bad: 'Some participants arrived late\nLong queues during registration'
    },
    // Day 2
    {
      date: '25th',
      visitors: 2,
      counts: {
        Adiemmra: [7, 1, 0], Wiamoasi: [0, 0, 0], Bepoase: [0, 2, 0],
        Kwamang: [4, 7, 0], Agona: [2, 4, 0], Nsuta: [4, 10, 0],
        Unity: [2, 4, 0], 'A.B.R': [3, 1, 0], Kyerenfaso: [5, 5, 0]
      },
      att: [
        ['FAITH CLINIC', 93, 62, ''],
        ['MORNING MESSAGE', 52, 27, 'Pastor Boakye (Zonal Coordinator)'],
        ['BIBLE TEACHING', 52, 57, ''],
        ['BIBLE STUDY', 145, 76, ''],
        ["BELIEVER'S MINISTRY", 87, 75, 'Anokye Isaac (Agona Y.L)'],
        ['EVENING MESSAGE', 67, 72, 'Bra Parley (Kwamang Y.L)'],
        ['REVIVAL SESSION', 91, 91, '']
      ],
      good: '',
      bad: ''
    },
    // Day 3
    {
      date: '26th',
      visitors: 1,
      counts: {
        Adiemmra: [6, 4, 0], Wiamoasi: [0, 0, 0], Bepoase: [0, 1, 0],
        Kwamang: [2, 2, 0], Agona: [3, 0, 0], Nsuta: [2, 5, 0],
        Unity: [0, 4, 0], 'A.B.R': [2, 1, 0], Kyerenfaso: [1, 1, 0]
      },
      att: [
        ['FAITH CLINIC', 82, 73, ''],
        ['MORNING MESSAGE', 93, 92, 'Arthur Ebenezer (Regional Youth Coordinator)'],
        ['BIBLE TEACHING', 97, 84, ''],
        ['BIBLE STUDY', 102, 106, ''],
        ["BELIEVER'S MINISTRY", 84, 98, 'Sarfo Yurif (Wiamoase Y.L)'],
        ['EVENING MESSAGE', 79, 89, 'Bra Collins Atta (Mampong Y.L)'],
        ['REVIVAL SESSION', 95, 92, '']
      ],
      good: 'Improved registration process\nBetter time management',
      bad: 'Some participants forgot to register\nMinor confusion with names or details'
    },
    // Day 4
    {
      date: '27th',
      visitors: 0,
      counts: {
        Adiemmra: [0, 0, 0], Wiamoasi: [0, 0, 0], Bepoase: [0, 0, 0],
        Kwamang: [0, 0, 0], Agona: [0, 0, 0], Nsuta: [0, 0, 0],
        Unity: [0, 0, 0], 'A.B.R': [0, 0, 0], Kyerenfaso: [0, 0, 0]
      },
      att: [
        ['FAITH CLINIC', 83, 76, ''],
        ['MORNING MESSAGE', 117, 97, 'Pastor Ek Tumsiah (Regional Youth Coordinator)'],
        ['BIBLE TEACHING', 78, 88, ''],
        ['BIBLE STUDY', 91, 82, ''],
        ["BELIEVER'S MINISTRY", 89, 88, ''],
        ['EVENING MESSAGE', 61, 73, ''],
        ['REVIVAL SESSION', 87, 90, '']
      ],
      good: 'Smooth attendance recording\nParticipants became more familiar with the process',
      bad: 'Reduced attendance compared to previous days\nA few incomplete records'
    },
    // Day 5
    {
      date: '28th',
      visitors: 0,
      counts: {
        Adiemmra: [6, 1, 0], Wiamoasi: [0, 1, 0], Bepoase: [0, 0, 0],
        Kwamang: [2, 1, 0], Agona: [0, 1, 0], Nsuta: [3, 2, 0],
        Unity: [0, 0, 0], 'A.B.R': [0, 0, 0], Kyerenfaso: [0, 0, 0]
      },
      att: [
        ['MORNING MESSAGE', 66, 76, ''],
        ['FAITH CLINIC', 102, 107, '']
      ],
      good: '',
      bad: ''
    }
  ];

  reg2025.forEach((d, idx) => {
    const day = sample.days[idx];
    day.dateLabel = d.date;
    day.visitors = d.visitors;
    Object.keys(d.counts).forEach((dist) => {
      const [boys, girls, nm] = d.counts[dist];
      day.manualCounts[dist] = { boys, girls, nm };
    });
    day.attendance = d.att.map(([title, boys, girls, preacher], sIdx) => ({
      id: `d${idx + 1}_s${sIdx + 1}`,
      title,
      boys,
      girls,
      preacher
    }));
    day.goodThings = d.good;
    day.challenges = d.bad;
  });

  sample.overall.challenges =
    'The registration sheet space was too small\nLack of registration pens\nLate arrival of participants\nSome participants failed to register on time';
  sample.overall.genObsYouth =
    'New measures/modalities put in place uplifted the general performance of the December 2025 Retreat at the youth camp (cups for porridge, wooden boxes for carrying food, etc.). The preachers, choristers, teachers, and other auxiliary workers performed remarkably.';
  sample.overall.genObsService =
    'On Day 3 & 4 (26th & 27th), the porridge released to the camp was insufficient. Food preparation on the last day was late and served bit by bit, creating rush and tension. Security: no incident was recorded, though the few security personnel were not strategically positioned.';

  return sample;
}
