/**
 * Storage, 4-Section Data Model (Youth, Campus, Children, Adult),
 * Excel Headcount Structure, 2026 Program Outline, and Smart Merge
 */
const STORAGE_KEY = 'dclm_mampong_retreat_v4';
const DEFAULT_FIREBASE_URL = 'https://dclm-retreat-2026-default-rtdb.firebaseio.com';

const SECTIONS = [
  { id: 'youth', label: 'Youth Section', short: 'Youth' },
  { id: 'campus', label: 'Campus Section', short: 'Campus' },
  { id: 'children', label: "Children's Section", short: 'Children' },
  { id: 'adult', label: 'Adult Section', short: 'Adult' }
];

const REPORT_UNITS = [
  ...SECTIONS,
  { id: 'security', label: 'Security', short: 'Security' },
  { id: 'welfare', label: 'Welfare', short: 'Welfare' },
  { id: 'prayer_band', label: 'Prayer Band', short: 'Prayer Band' }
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

const PROGRAMME_2026_BY_SECTION = {
  youth: PROGRAMME_2026_DAYS,
  adult: [
    {
      dayName: 'THURSDAY, 24TH DECEMBER',
      dateLabel: 'Thu, Dec. 24',
      sessions: [
        { title: 'REVIVAL SESSION (5:30–7:00pm)', topic: 'Jesus, the perfect Saviour of perishing sinners - Matthew Chapters 1–3' }
      ]
    },
    {
      dayName: 'FRIDAY, 25TH DECEMBER',
      dateLabel: 'Fri, Dec. 25',
      sessions: [
        { title: 'FAITH CLINIC (7:00–8:30am)', topic: 'Triumph over the devil and all his works - Matthew Chapter 4' },
        { title: 'MORNING MESSAGE (8:45–9:45am)', topic: 'The transformed life through faith in Jesus our Saviour' },
        { title: 'BIBLE TEACHING (10:00–11:30am)', topic: "Christ's message as the perpetual King of saints - Matthew Chapters 5–7" },
        { title: 'BIBLE STUDY (11:45–12:30pm)', topic: "Christ's supplication for our sanctification" },
        { title: "BELIEVERS' MINISTRY (2:30–3:45pm)", topic: 'The tragedy of meeting Jesus empty-handed, without a saved soul' },
        { title: 'EVENING MESSAGE (4:00–5:15pm)', topic: 'Faith, faithfulness and fellowship in and through Jesus' },
        { title: 'REVIVAL SESSION (5:30–7:00pm)', topic: 'The dynamic and delegated healing power of Christ and His Apostles - Matthew Chapters 8–10' }
      ]
    },
    {
      dayName: 'SATURDAY, 26TH DECEMBER',
      dateLabel: 'Sat, Dec. 26',
      sessions: [
        { title: 'FAITH CLINIC (7:00–8:30am)', topic: 'Divine assurance and supernatural succour for the doubtful - Matthew Chapter 11' },
        { title: 'MORNING MESSAGE (8:45–9:45am)', topic: 'The unwavering consecration of trustworthy disciples' },
        { title: 'BIBLE TEACHING (10:00–11:30am)', topic: 'Deep, unsearchable teaching of the Kingdom of God - Matthew Chapters 12–14' },
        { title: 'BIBLE STUDY (11:45–12:30pm)', topic: 'The infidelity of friendship with the world' },
        { title: "BELIEVERS' MINISTRY (2:30–3:45pm)", topic: 'The strategic God-pleasing consecration: doubling each church, this coming year' },
        { title: 'EVENING MESSAGE (4:00–5:15pm)', topic: 'Personal, family and congregational sanctification' },
        { title: 'REVIVAL SESSION (5:30–7:00pm)', topic: 'The transforming power of our transfigured Prince - Matthew Chapters 15–18' }
      ]
    },
    {
      dayName: 'SUNDAY, 27TH DECEMBER',
      dateLabel: 'Sun, Dec. 27',
      sessions: [
        { title: 'FAITH CLINIC (7:00–8:30am)', topic: 'Redeeming love and the permanence of marriage - Matthew Chapter 19' },
        { title: 'MORNING MESSAGE (8:45–9:45am)', topic: 'The transparent love of Jesus in our heart and in our homes' },
        { title: 'BIBLE TEACHING (10:00–11:30am)', topic: 'The manifold ministry of our Messiah-King - Matthew Chapters 20–23' },
        { title: 'BIBLE STUDY (11:45–12:30pm)', topic: "The believer's life of godliness without worldliness" },
        { title: "BELIEVERS' MINISTRY (2:30–3:45pm)", topic: 'Presenting "A Holy Nation" of holy ministers and members to Jesus' },
        { title: 'EVENING MESSAGE (4:00–5:15pm)', topic: 'Seeking and sustaining Holy Ghost power in the Church' },
        { title: 'REVIVAL SESSION (5:30–7:00pm)', topic: "Prophetic signs and preparations for Christ's Second Coming - Matthew Chapters 24–25" }
      ]
    },
    {
      dayName: 'MONDAY, 28TH DECEMBER',
      dateLabel: 'Mon, Dec. 28',
      sessions: [
        { title: 'CLOSING / MORNING SESSIONS', topic: 'The crucifixion and resurrection, coronation and reign of Christ the King - Matthew Chapters 26–28' },
        { title: 'DEPARTURE / SERVICE CHARGE', topic: 'Serving the Lord with our best' }
      ]
    }
  ],
  campus: [
    {
      dayName: 'THURSDAY, 24TH DECEMBER',
      dateLabel: 'Thu, Dec. 24',
      sessions: [
        { title: 'REVIVAL SESSION (6:30–8:00pm)', topic: 'Jesus, the perfect Saviour of perishing sinners - Matthew Chapters 1–3' }
      ]
    },
    {
      dayName: 'FRIDAY, 25TH DECEMBER',
      dateLabel: 'Fri, Dec. 25',
      sessions: [
        { title: 'FAITH CLINIC (8:00–9:30am)', topic: 'Triumph over the devil and all his works - Matthew Chapter 4' },
        { title: 'MORNING MESSAGE (9:45–10:45am)', topic: 'The transformed life through faith in Jesus our Saviour' },
        { title: 'BIBLE TEACHING (11:00am–12:30pm)', topic: "Christ's message as the perpetual King of saints - Matthew Chapters 5–7" },
        { title: 'BIBLE STUDY (12:45–1:30pm)', topic: "Christ's supplication for our sanctification" },
        { title: 'APOLOGIA (3:30–4:20pm)', topic: 'Is genuine conversion still real?' },
        { title: 'REALITY (4:30–5:20pm)', topic: 'Evangelising in the fulness of the Spirit' },
        { title: 'VARIETY (5:30–6:20pm)', topic: 'Supplicating in the Spirit using the word' },
        { title: 'REVIVAL SESSION (6:30–8:00pm)', topic: 'The dynamic and delegated healing power of Christ and His Apostles - Matthew Chapters 8–10' }
      ]
    },
    {
      dayName: 'SATURDAY, 26TH DECEMBER',
      dateLabel: 'Sat, Dec. 26',
      sessions: [
        { title: 'FAITH CLINIC (8:00–9:30am)', topic: 'Divine assurance and supernatural succour for the doubtful - Matthew Chapter 11' },
        { title: 'MORNING MESSAGE (9:45–10:45am)', topic: 'The unwavering consecration of trustworthy disciples' },
        { title: 'BIBLE TEACHING (11:00am–12:30pm)', topic: 'Deep, unsearchable teaching of the Kingdom of God - Matthew Chapters 12–14' },
        { title: 'BIBLE STUDY (12:45–1:30pm)', topic: 'The infidelity of friendship with the world' },
        { title: 'APOLOGIA (3:30–4:20pm)', topic: 'Does the Great Commission still bring redemption?' },
        { title: 'REALITY (4:30–5:20pm)', topic: 'Practical evangelism for fellowship growth' },
        { title: 'VARIETY (5:30–6:20pm)', topic: 'Surveying the scriptures for strength and warfare' },
        { title: 'REVIVAL SESSION (6:30–8:00pm)', topic: 'The transforming power of our transfigured Prince - Matthew Chapters 15–18' }
      ]
    },
    {
      dayName: 'SUNDAY, 27TH DECEMBER',
      dateLabel: 'Sun, Dec. 27',
      sessions: [
        { title: 'FAITH CLINIC (8:00–9:30am)', topic: 'Redeeming love and the permanence of marriage - Matthew Chapter 19' },
        { title: 'MORNING MESSAGE (9:45–10:45am)', topic: 'The transparent love of Jesus in our heart and in our homes' },
        { title: 'BIBLE TEACHING (11:00am–12:30pm)', topic: 'The manifold ministry of our Messiah-King - Matthew Chapters 20–23' },
        { title: 'BIBLE STUDY (12:45–1:30pm)', topic: "The believer's life of godliness without worldliness" },
        { title: 'APOLOGIA (3:30–4:20pm)', topic: 'Is the glorious circumcision still relevant?' },
        { title: 'REALITY (4:30–5:20pm)', topic: 'Fruitfulness through total consecration' },
        { title: 'VARIETY (5:30–6:20pm)', topic: 'Singing: the scriptural way' },
        { title: 'REVIVAL SESSION (6:30–8:00pm)', topic: "Prophetic signs and preparations for Christ's Second Coming - Matthew Chapters 24–25" }
      ]
    },
    {
      dayName: 'MONDAY, 28TH DECEMBER',
      dateLabel: 'Mon, Dec. 28',
      sessions: [
        { title: 'CLOSING / MORNING SESSIONS', topic: 'The crucifixion and resurrection, coronation and reign of Christ the King - Matthew Chapters 26–28' },
        { title: 'DEPARTURE / SERVICE CHARGE', topic: 'Serving the Lord with our best' }
      ]
    }
  ],
  children: [
    {
      dayName: 'THURSDAY, 24TH DECEMBER',
      dateLabel: 'Thu, Dec. 24',
      sessions: [
        { title: 'EVENING MESSAGE', topic: 'Welcome Message' }
      ]
    },
    {
      dayName: 'FRIDAY, 25TH DECEMBER',
      dateLabel: 'Fri, Dec. 25',
      sessions: [
        { title: 'FAITH CLINIC', topic: 'Triumph over the devil and all his works' },
        { title: 'MORNING MESSAGE', topic: 'New life through faith in Christ' },
        { title: 'BIBLE TEACHING', topic: "Christ's message as the perpetual King of saints" },
        { title: 'BIBLE STUDY', topic: 'Bible Study 1' },
        { title: 'ACTIVITY', topic: 'Bible Games 1, Book Reading, Bible Spelling Bee, Special Prayers' },
        { title: 'EVENING MESSAGE', topic: 'Faith, Faithfulness and Fellowship among Friends of Jesus' },
        { title: 'REVIVAL SESSION', topic: 'The dynamic and delegated healing power of Christ and His Apostles' }
      ]
    },
    {
      dayName: 'SATURDAY, 26TH DECEMBER',
      dateLabel: 'Sat, Dec. 26',
      sessions: [
        { title: 'FAITH CLINIC', topic: 'Divine assurance and supernatural succour for the doubtful' },
        { title: 'MORNING MESSAGE', topic: 'Unchanging consecration of true disciples' },
        { title: 'BIBLE TEACHING', topic: 'Deep, unsearchable teaching of the Kingdom of God' },
        { title: 'BIBLE STUDY', topic: 'Bible Study 2' },
        { title: 'ACTIVITY', topic: 'Bible Games 2, Creative Activity, Bible Games 3, Special Prayers' },
        { title: 'EVENING MESSAGE', topic: "Sanctification of God's Children" },
        { title: 'REVIVAL SESSION', topic: 'The transforming power of our transfigured Prince' }
      ]
    },
    {
      dayName: 'SUNDAY, 27TH DECEMBER',
      dateLabel: 'Sun, Dec. 27',
      sessions: [
        { title: 'FAITH CLINIC', topic: 'Redeeming love and the permanence of marriage' },
        { title: 'MORNING MESSAGE', topic: 'Christlike love of Jesus in our hearts and our homes' },
        { title: 'BIBLE TEACHING', topic: 'The manifold ministry of our Messiah-King' },
        { title: 'BIBLE STUDY', topic: 'Bible Study 3' },
        { title: 'ACTIVITY', topic: "Bible Recitation, Teachers' Night, Musical Concert, Special Prayers" },
        { title: 'EVENING MESSAGE', topic: 'Seeking and Sustaining the Holy Ghost Power in the Church' },
        { title: 'REVIVAL SESSION', topic: "Prophetic signs and preparation for Christ's Second Coming" }
      ]
    },
    {
      dayName: 'MONDAY, 28TH DECEMBER',
      dateLabel: 'Mon, Dec. 28',
      sessions: [
        { title: 'CLOSING / MORNING SESSIONS', topic: 'The crucifixion and resurrection, coronation and reign of Christ the King' },
        { title: 'DEPARTURE / SERVICE CHARGE', topic: 'Serving the Lord with our best' }
      ]
    }
  ]
};

function createSectionDays(secId, districts) {
  const daysDef = PROGRAMME_2026_BY_SECTION[secId] || PROGRAMME_2026_DAYS;
  return daysDef.map((dayDef, i) => createEmptyDay(i + 1, dayDef, districts));
}

const DEFAULT_USERS = [
  {
    id: 'u_head_usher',
    name: 'Kelvyn Honora',
    email: 'kelvinhonorajunior@gmail.com',
    phone: '0000000000',
    password: 'admin123',
    role: 'head_usher',
    section: 'all',
    lastActive: ''
  }
];

function createEmptySectionObs() {
  return {
    achievements: '',
    challenges: '',
    conclusion: '',
    recommendations: '',
    genObsYouth: '',
    genObsService: ''
  };
}

function createEmptyCorpsReport(secId = 'general') {
  return {
    section: secId,
    reportTitle: '',
    preparedBy: '',
    activities: '',
    challenges: '',
    recommendations: '',
    remarks: '',
    updatedAt: 0
  };
}

function createDefaultCorpsReports() {
  return {
    general: createEmptyCorpsReport('general'),
    adult: createEmptyCorpsReport('adult'),
    youth: createEmptyCorpsReport('youth'),
    children: createEmptyCorpsReport('children'),
    campus: createEmptyCorpsReport('campus')
  };
}

function createDefaultPaReport() {
  return {
    subtitle: 'ACTIVITY AND FINANCIAL ACCOUNTABILITY REPORT',
    summary:
      'This report presents an account of the workers involved, the approved budget, items recorded as purchased, successes achieved, challenges encountered and recommendations for improving the performance of the P.A. section and future programmes.',
    introduction:
      "The purpose of this report is to document the programme's human-resource support, financial records and general performance. It also identifies areas that require attention to strengthen the planning and delivery of future activities.",
    workers: [],
    totalBudget: '',
    amountApproved: '',
    approvalNote: '',
    items: [],
    successes: '',
    challenges: '',
    recommendations: '',
    conclusion: '',
    finalRemarks: '',
    preparedBy: '',
    position: 'P.A. Section',
    reportDate: '',
    updatedAt: 0
  };
}

function createDefaultState() {
  const districts = [...DEFAULT_DISTRICTS];
  const sessions = [...DEFAULT_SESSIONS];

  const sectionsData = {};
  const sectionObservations = {};
  if (!merged.paReport) merged.paReport = createDefaultPaReport();
  if (incoming.paReport && typeof incoming.paReport === 'object') {
    const curPaTs = Number(merged.paReport.updatedAt || 0);
    const incPaTs = Number(incoming.paReport.updatedAt || 0);
    if (preferIncoming ? incPaTs >= curPaTs : incPaTs > curPaTs) {
      merged.paReport = { ...createDefaultPaReport(), ...incoming.paReport };
    }
  }

  if (!merged.corpsReports) merged.corpsReports = createDefaultCorpsReports();
  ['general', 'adult', 'youth', 'children', 'campus'].forEach((k) => {
    if (!merged.corpsReports[k]) merged.corpsReports[k] = createEmptyCorpsReport(k);
    const incC = incoming.corpsReports && incoming.corpsReports[k];
    if (incC && typeof incC === 'object') {
      const curTs = Number(merged.corpsReports[k].updatedAt || 0);
      const incTs = Number(incC.updatedAt || 0);
      if (preferIncoming ? incTs >= curTs : incTs > curTs) {
        merged.corpsReports[k] = { ...createEmptyCorpsReport(k), ...incC };
      }
    }
  });

  SECTIONS.forEach((sec) => {
    sectionsData[sec.id] = createSectionDays(sec.id, districts);
  });
  REPORT_UNITS.forEach((unit) => {
    sectionObservations[unit.id] = createEmptySectionObs();
  });

  return {
    version: 6,
    firebaseUrl: DEFAULT_FIREBASE_URL,
    users: [...DEFAULT_USERS],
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
    sectionObservations,
    paReport: createDefaultPaReport(),
    corpsReports: createDefaultCorpsReports(),
    overall: createEmptySectionObs()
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
    if (!parsed.firebaseUrl) {
      parsed.firebaseUrl = DEFAULT_FIREBASE_URL;
    }
    if (!Array.isArray(parsed.users) || !parsed.users.length) {
      parsed.users = [...DEFAULT_USERS];
    }
    if (!parsed.sectionObservations) {
      parsed.sectionObservations = {};
    }
    REPORT_UNITS.forEach((s) => {
      if (!parsed.sectionObservations[s.id]) parsed.sectionObservations[s.id] = createEmptySectionObs();
    });
    if (!parsed.paReport) {
      parsed.paReport = createDefaultPaReport();
    }
    if (!parsed.corpsReports) {
      parsed.corpsReports = createDefaultCorpsReports();
    } else {
      ['general', 'adult', 'youth', 'children', 'campus'].forEach((k) => {
        if (!parsed.corpsReports[k]) parsed.corpsReports[k] = createEmptyCorpsReport(k);
      });
    }
    return parsed;
  } catch (err) {
    console.error('Failed to load state:', err);
    return createDefaultState();
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('saveState failed (storage quota or private mode):', err);
  }
}

function mergeAppData(current, incoming, preferIncoming = false, dirtyKeys = null) {
  if (!incoming || !incoming.sectionsData) {
    throw new Error('Invalid retreat data file.');
  }

  const merged = JSON.parse(JSON.stringify(current));
  let addedParticipants = 0;

  if (preferIncoming && incoming.meta) {
    merged.meta = { ...merged.meta, ...incoming.meta };
  }
  if (preferIncoming && incoming.programId) {
    merged.programId = incoming.programId;
  }

  if (Array.isArray(incoming.districts)) {
    incoming.districts.forEach((d) => {
      if (d && !merged.districts.includes(d)) merged.districts.push(d);
    });
  }

  if (!Array.isArray(merged.users)) merged.users = [...DEFAULT_USERS];
  const incomingUsers = [
    ...(Array.isArray(incoming.users) ? incoming.users : []),
    ...(incoming.users_by_id && typeof incoming.users_by_id === 'object' ? Object.values(incoming.users_by_id) : [])
  ];
  incomingUsers.forEach((incU) => {
    if (!incU || !incU.email) return;
    const idx = merged.users.findIndex((u) => u.email.toLowerCase() === incU.email.toLowerCase());
    if (idx === -1) {
      merged.users.push(incU);
    } else {
      const curTs = Number(merged.users[idx].updatedAt || 0);
      const incTs = Number(incU.updatedAt || 0);
      if (incTs > curTs) {
        merged.users[idx] = { ...merged.users[idx], ...incU };
      } else if (incU.lastActive && (!merged.users[idx].lastActive || incU.lastActive > merged.users[idx].lastActive)) {
        merged.users[idx].lastActive = incU.lastActive;
      }
    }
  });
  if (!merged.users_by_id) merged.users_by_id = {};
  merged.users.forEach((u) => {
    if (u && u.id) merged.users_by_id[u.id] = u;
  });

  if (!merged.sectionObservations) merged.sectionObservations = {};
  REPORT_UNITS.forEach((unit) => {
    if (!merged.sectionObservations[unit.id]) merged.sectionObservations[unit.id] = createEmptySectionObs();
    const incObs = incoming.sectionObservations && incoming.sectionObservations[unit.id];
    if (incObs) {
      const curObs = merged.sectionObservations[unit.id];
      const incTs = Number(incObs.updatedAt || 0);
      const curTs = Number(curObs.updatedAt || 0);
      if (preferIncoming ? incTs >= curTs : incTs > curTs) {
        merged.sectionObservations[unit.id] = { ...curObs, ...incObs };
      }
    }
  });

  if (!merged.paReport) merged.paReport = createDefaultPaReport();
  if (incoming.paReport && typeof incoming.paReport === 'object') {
    const curPaTs = Number(merged.paReport.updatedAt || 0);
    const incPaTs = Number(incoming.paReport.updatedAt || 0);
    if (preferIncoming ? incPaTs >= curPaTs : incPaTs > curPaTs) {
      merged.paReport = { ...createDefaultPaReport(), ...incoming.paReport };
    }
  }

  if (!merged.corpsReports) merged.corpsReports = createDefaultCorpsReports();
  ['general', 'adult', 'youth', 'children', 'campus'].forEach((k) => {
    if (!merged.corpsReports[k]) merged.corpsReports[k] = createEmptyCorpsReport(k);
    const incC = incoming.corpsReports && incoming.corpsReports[k];
    if (incC && typeof incC === 'object') {
      const curTs = Number(merged.corpsReports[k].updatedAt || 0);
      const incTs = Number(incC.updatedAt || 0);
      if (preferIncoming ? incTs >= curTs : incTs > curTs) {
        merged.corpsReports[k] = { ...createEmptyCorpsReport(k), ...incC };
      }
    }
  });

  SECTIONS.forEach((sec) => {
    const curDays = merged.sectionsData[sec.id] || [];
    const incDays = incoming.sectionsData[sec.id] || [];

    for (let i = 0; i < 5; i++) {
      const curDay = curDays[i];
      const incDay = incDays[i];
      if (!curDay || !incDay) continue;

      const deletedSet = new Set([
        ...(Array.isArray(curDay.deletedIds) ? curDay.deletedIds : []),
        ...(Array.isArray(incDay.deletedIds) ? incDay.deletedIds : [])
      ]);
      curDay.deletedIds = Array.from(deletedSet);

      const partMap = new Map();
      const addPart = (p) => {
        if (!p || !p.id || deletedSet.has(p.id)) return;
        const prev = partMap.get(p.id);
        if (!prev) {
          partMap.set(p.id, p);
        } else {
          const prevTs = new Date(prev.updatedAt || prev.createdAt || 0).getTime();
          const newTs = new Date(p.updatedAt || p.createdAt || 0).getTime();
          if (newTs >= prevTs) partMap.set(p.id, p);
        }
      };
      (curDay.participants || []).forEach(addPart);
      if (curDay.participants_by_id && typeof curDay.participants_by_id === 'object') {
        Object.values(curDay.participants_by_id).forEach(addPart);
      }
      const beforeCount = partMap.size;
      (incDay.participants || []).forEach(addPart);
      if (incDay.participants_by_id && typeof incDay.participants_by_id === 'object') {
        Object.values(incDay.participants_by_id).forEach(addPart);
      }
      curDay.participants = Array.from(partMap.values());
      addedParticipants += Math.max(0, curDay.participants.length - beforeCount);

      const altarMap = new Map();
      const addAltar = (a) => {
        if (!a || !a.id || deletedSet.has(a.id)) return;
        altarMap.set(a.id, a);
      };
      (curDay.altarRecords || []).forEach(addAltar);
      if (curDay.altar_by_id && typeof curDay.altar_by_id === 'object') {
        Object.values(curDay.altar_by_id).forEach(addAltar);
      }
      (incDay.altarRecords || []).forEach(addAltar);
      if (incDay.altar_by_id && typeof incDay.altar_by_id === 'object') {
        Object.values(incDay.altar_by_id).forEach(addAltar);
      }
      curDay.altarRecords = Array.from(altarMap.values());

      // Merge headcounts (use headcountsUpdatedAt when available, otherwise take higher/non-zero)
      if (incDay.headcounts) {
        const incHcTs = Number(incDay.headcountsUpdatedAt || 0);
        const curHcTs = Number(curDay.headcountsUpdatedAt || 0);
        const takeIncHc = preferIncoming ? incHcTs >= curHcTs : incHcTs > curHcTs;
        ['members', 'visitors', 'workers', 'altarCall', 'waterBaptism'].forEach((k) => {
          const curH = curDay.headcounts[k] || { male: 0, female: 0 };
          const incH = incDay.headcounts[k] || { male: 0, female: 0 };
          if (takeIncHc && incHcTs > 0) {
            curH.male = Number(incH.male) || 0;
            curH.female = Number(incH.female) || 0;
          } else {
            if ((curH.male || 0) === 0 && (incH.male || 0) > 0) curH.male = incH.male;
            if ((curH.female || 0) === 0 && (incH.female || 0) > 0) curH.female = incH.female;
          }
          curDay.headcounts[k] = curH;
        });
        if (incHcTs > curHcTs) curDay.headcountsUpdatedAt = incHcTs;
      }

      // Attendance (merge by id/title with updatedAt timestamp so out-of-order responses never regress counts)
      if (!Array.isArray(curDay.attendance)) curDay.attendance = [];
      (incDay.attendance || []).forEach((incSess) => {
        const match = curDay.attendance.find(
          (s) => (s.id && incSess.id && s.id === incSess.id) || s.title.toLowerCase() === incSess.title.toLowerCase()
        );
        if (match) {
          const isDirty = (field) =>
            dirtyKeys && dirtyKeys.has(`${sec.id}|${i}|${match.id || match.title}|${field}`);
          const incTs = Number(incSess.updatedAt || 0);
          const curTs = Number(match.updatedAt || 0);
          const shouldTakeIncoming = preferIncoming ? incTs >= curTs : incTs > curTs;

          if (shouldTakeIncoming) {
            if (!isDirty('male') && incSess.male !== undefined && (incSess.male !== '' || incTs > curTs)) {
              match.male = incSess.male;
            }
            if (!isDirty('female') && incSess.female !== undefined && (incSess.female !== '' || incTs > curTs)) {
              match.female = incSess.female;
            }
            if (!isDirty('preacher') && incSess.preacher !== undefined && (incSess.preacher !== '' || incTs > curTs)) {
              match.preacher = incSess.preacher;
            }
            if (!isDirty('title') && incSess.title) match.title = incSess.title;
            if (incTs > curTs) match.updatedAt = incTs;
          } else {
            if (!isDirty('male') && match.male === '' && incSess.male !== '') match.male = incSess.male;
            if (!isDirty('female') && match.female === '' && incSess.female !== '') match.female = incSess.female;
            if (!isDirty('preacher') && !match.preacher && incSess.preacher) match.preacher = incSess.preacher;
          }
        } else {
          curDay.attendance.push({ ...incSess });
        }
      });
      if (preferIncoming && Array.isArray(incDay.attendance) && incDay.attendance.length) {
        const orderMap = new Map();
        incDay.attendance.forEach((s, idx) => {
          orderMap.set(s.id || s.title.toLowerCase(), idx);
        });
        // Remove empty local sessions that were deleted from the shared schedule
        curDay.attendance = curDay.attendance.filter((s) => {
          const k = s.id || s.title.toLowerCase();
          if (orderMap.has(k)) return true;
          return s.male !== '' || s.female !== '' || (s.preacher && s.preacher.trim());
        });
        curDay.attendance.sort((a, b) => {
          const ka = a.id || a.title.toLowerCase();
          const kb = b.id || b.title.toLowerCase();
          const ia = orderMap.has(ka) ? orderMap.get(ka) : 999;
          const ib = orderMap.has(kb) ? orderMap.get(kb) : 999;
          return ia - ib;
        });
      }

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
