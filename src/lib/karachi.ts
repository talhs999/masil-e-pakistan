import type { EmergencyContact, IssueType, KarachiArea } from './types';

export const ISSUE_TYPES: IssueType[] = [
  'Garbage pile',
  'Standing water',
  'Water leak',
  'Fire incident',
  'Ambulance request',
];

export const EMERGENCY_TYPES: IssueType[] = ['Fire incident', 'Ambulance request'];
export const WATER_TYPES: IssueType[] = ['Standing water', 'Water leak'];

export const KARACHI_CENTER = { lat: 24.921, lon: 67.092 };

/** Geographic bounding box covering Pakistan (including Gilgit-Baltistan, AJK, Balochistan & Sindh coast) */
export const PAKISTAN_BOUNDS = {
  minLat: 23.5,
  maxLat: 37.2,
  minLon: 60.8,
  maxLon: 77.9,
} as const;

export function isValidCoordinatePair(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  );
}

export function isWithinPakistanBounds(lat: number, lon: number): boolean {
  if (!isValidCoordinatePair(lat, lon)) return false;
  return (
    lat >= PAKISTAN_BOUNDS.minLat &&
    lat <= PAKISTAN_BOUNDS.maxLat &&
    lon >= PAKISTAN_BOUNDS.minLon &&
    lon <= PAKISTAN_BOUNDS.maxLon
  );
}

export const PAKISTAN_CITIES = [
  'Karachi',
  'Lahore',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Peshawar',
  'Quetta',
  'Hyderabad',
  'Sialkot',
  'Gujranwala',
  'Bahawalpur',
  'Sargodha',
  'Sukkur',
  'Abbottabad',
  'Mardan',
  'Gwadar',
  'Muzaffarabad',
  'Gilgit',
] as const;

export type PakistanCity = (typeof PAKISTAN_CITIES)[number];

export const KARACHI_AREAS: KarachiArea[] = [
  // ==================== KARACHI ====================
  {
    city: 'Karachi',
    name: 'Gulshan-e-Iqbal',
    lat: 24.921,
    lon: 67.092,
    heatWarning: {
      level: 'High',
      headline: '39°',
      advisory: 'Dhoop zyada hai — safai ka kaam subah ya shaam karein aur chaon mein waqfa lein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'gi-w1', kind: 'Water', name: 'Community centre sabeel', lat: 24.9225, lon: 67.0938, verifiedDate: '2026-12-10', sample: true },
      { id: 'gi-s1', kind: 'Shade', name: 'Block 13 park chaon', lat: 24.9182, lon: 67.0895, verifiedDate: '2026-12-12', sample: true },
    ],
  },
  {
    city: 'Karachi',
    name: 'Gulistan-e-Johar',
    lat: 24.9207,
    lon: 67.1344,
    heatWarning: {
      level: 'High',
      headline: '39°',
      advisory: 'Garmi zyada hai — paani saath rakhein aur shade points par aaram karein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'gj-w1', kind: 'Water', name: 'Johar Chowrangi water cooler', lat: 24.9214, lon: 67.1351, verifiedDate: '2026-12-10', sample: true },
      { id: 'gj-s1', kind: 'Shade', name: 'Block 15 Masjid courtyard', lat: 24.9198, lon: 67.1332, verifiedDate: '2026-12-11', sample: true },
    ],
  },
  {
    city: 'Karachi',
    name: 'Bahadurabad & Tariq Road',
    lat: 24.8824,
    lon: 67.0674,
    heatWarning: {
      level: 'Moderate',
      headline: '36°',
      advisory: 'Commercial avenues par subah ya shaam safai behtar hai.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'bh-w1', kind: 'Water', name: 'Bahadurabad Chowrangi sabeel', lat: 24.8828, lon: 67.0679, verifiedDate: '2026-12-10', sample: true },
      { id: 'bh-s1', kind: 'Shade', name: 'Char Minar park shade', lat: 24.8819, lon: 67.0668, verifiedDate: '2026-12-10', sample: true },
    ],
  },
  {
    city: 'Karachi',
    name: 'Civic Centre',
    lat: 24.901,
    lon: 67.074,
    heatWarning: {
      level: 'Severe',
      headline: '41°',
      advisory: 'University Road par shadeed garmi — har 30 minute baad team badlein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'cc-w1', kind: 'Water', name: 'Civic Centre drinking kiosk', lat: 24.9018, lon: 67.0749, verifiedDate: '2026-12-14', sample: true },
      { id: 'cc-s1', kind: 'Shade', name: 'Civic Centre shaded walkway', lat: 24.9001, lon: 67.0728, verifiedDate: '2026-12-11', sample: true },
    ],
  },
  {
    city: 'Karachi',
    name: 'PECHS Block 2',
    lat: 24.8719,
    lon: 67.0598,
    heatWarning: {
      level: 'Moderate',
      headline: '36°',
      advisory: 'Safai ke dauran gloves aur paani ki bottle saath rakhein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'pe-w1', kind: 'Water', name: 'Tariq Road water dispenser', lat: 24.8726, lon: 67.0608, verifiedDate: '2026-12-05', sample: true },
      { id: 'pe-s1', kind: 'Shade', name: 'Kashmir Park shaded pavilion', lat: 24.8705, lon: 67.0585, verifiedDate: '2026-12-09', sample: true },
    ],
  },
  {
    city: 'Karachi',
    name: 'Clifton & DHA',
    lat: 24.8138,
    lon: 67.03,
    heatWarning: {
      level: 'Moderate',
      headline: '35°',
      advisory: 'Samandari hawa hai lekin dhoop mein paani peete rahein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'cl-w1', kind: 'Water', name: 'Teen Talwar community sabeel', lat: 24.8148, lon: 67.0312, verifiedDate: '2026-12-09', sample: true },
      { id: 'cl-s1', kind: 'Shade', name: 'Clifton Block 4 park shade', lat: 24.8129, lon: 67.0288, verifiedDate: '2026-12-09', sample: true },
    ],
  },
  {
    city: 'Karachi',
    name: 'Saddar',
    lat: 24.8569,
    lon: 67.0265,
    heatWarning: {
      level: 'High',
      headline: '38°',
      advisory: 'Traffic aur garmi zyada hai — subah ke waqt cleanup behtar hai.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'sd-w1', kind: 'Water', name: 'Empress Market water point', lat: 24.8576, lon: 67.0273, verifiedDate: '2026-12-07', sample: true },
      { id: 'sd-s1', kind: 'Shade', name: 'Jehangir Park shaded seating', lat: 24.8561, lon: 67.0254, verifiedDate: '2026-12-07', sample: true },
    ],
  },
  {
    city: 'Karachi',
    name: 'Nazimabad & North Nazimabad',
    lat: 24.927,
    lon: 67.037,
    heatWarning: {
      level: 'High',
      headline: '40°',
      advisory: 'Hyderi aur Gol Market ke qareeb shade points par waqfa zaroor lein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'nz-w1', kind: 'Water', name: 'Hyderi Market sabeel', lat: 24.928, lon: 67.038, verifiedDate: '2026-12-06', sample: true },
      { id: 'nz-s1', kind: 'Shade', name: 'Nazimabad Park tree canopy', lat: 24.926, lon: 67.036, verifiedDate: '2026-12-03', sample: true },
    ],
  },
  {
    city: 'Karachi',
    name: 'Federal B Area',
    lat: 24.9333,
    lon: 67.0717,
    heatWarning: {
      level: 'High',
      headline: '39°',
      advisory: 'Dopehar 12 se 4 baje tak bhari safai ka kaam avoid karein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'fb-w1', kind: 'Water', name: 'Water Pump welfare cooler', lat: 24.9341, lon: 67.0725, verifiedDate: '2026-12-08', sample: true },
      { id: 'fb-s1', kind: 'Shade', name: 'Block 10 Masjid courtyard', lat: 24.9324, lon: 67.0706, verifiedDate: '2026-12-08', sample: true },
    ],
  },
  {
    city: 'Karachi',
    name: 'Korangi & Malir',
    lat: 24.855,
    lon: 67.16,
    heatWarning: {
      level: 'Severe',
      headline: '41°',
      advisory: 'Garmi zyada hai — ORS aur thanda paani saath rakhein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'kr-w1', kind: 'Water', name: 'Korangi No. 4 water kiosk', lat: 24.856, lon: 67.161, verifiedDate: '2026-12-05', sample: true },
      { id: 'kr-s1', kind: 'Shade', name: 'Community ground shade', lat: 24.854, lon: 67.159, verifiedDate: '2026-12-05', sample: true },
    ],
  },
  {
    city: 'Karachi',
    name: 'Lyari & Orangi Town',
    lat: 24.905,
    lon: 66.995,
    heatWarning: {
      level: 'High',
      headline: '38°',
      advisory: 'Galiyon mein safai ke waqt paani aur mask zaroor rakhein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'ly-w1', kind: 'Water', name: 'Community sabeel point', lat: 24.906, lon: 66.996, verifiedDate: '2026-12-04', sample: true },
      { id: 'ly-s1', kind: 'Shade', name: 'Ground shaded seating', lat: 24.904, lon: 66.994, verifiedDate: '2026-12-04', sample: true },
    ],
  },

  // ==================== LAHORE ====================
  {
    city: 'Lahore',
    name: 'Gulberg & Liberty',
    lat: 31.5105,
    lon: 74.3441,
    heatWarning: {
      level: 'High',
      headline: '38°',
      advisory: 'Lahore mein dhoop tez hai — subah ke waqt cleanup karein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'lh-w1', kind: 'Water', name: 'Liberty Market water filtration', lat: 31.5112, lon: 74.3448, verifiedDate: '2026-12-10', sample: true },
      { id: 'lh-s1', kind: 'Shade', name: 'Main Boulevard green belt', lat: 31.5098, lon: 74.3432, verifiedDate: '2026-12-10', sample: true },
    ],
  },
  {
    city: 'Lahore',
    name: 'Model Town & Johar Town',
    lat: 31.4697,
    lon: 74.2728,
    heatWarning: {
      level: 'High',
      headline: '39°',
      advisory: 'Model Town Park ke qareeb shade aur paani available hai.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'lm-w1', kind: 'Water', name: 'Block C filtration plant', lat: 31.4704, lon: 74.2735, verifiedDate: '2026-12-08', sample: true },
      { id: 'lm-s1', kind: 'Shade', name: 'Model Town Park canopy', lat: 31.4689, lon: 74.272, verifiedDate: '2026-12-08', sample: true },
    ],
  },
  {
    city: 'Lahore',
    name: 'DHA & Bahria Town Lahore',
    lat: 31.4715,
    lon: 74.4052,
    heatWarning: {
      level: 'Moderate',
      headline: '37°',
      advisory: 'Safai teams ke liye water points sectors ke kareeb hain.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'ld-w1', kind: 'Water', name: 'Y-Block commercial cooler', lat: 31.4722, lon: 74.4059, verifiedDate: '2026-12-09', sample: true },
      { id: 'ld-s1', kind: 'Shade', name: 'Sector park shaded bench', lat: 31.4709, lon: 74.4044, verifiedDate: '2026-12-09', sample: true },
    ],
  },

  // ==================== ISLAMABAD ====================
  {
    city: 'Islamabad',
    name: 'F-10 & F-11 Markaz',
    lat: 33.6912,
    lon: 73.0145,
    heatWarning: {
      level: 'Moderate',
      headline: '33°',
      advisory: 'Markaz aur green belts mein dry waste alag rakhein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'if10-w1', kind: 'Water', name: 'F-10 Markaz public filtration', lat: 33.6918, lon: 73.0151, verifiedDate: '2026-12-11', sample: true },
      { id: 'if10-s1', kind: 'Shade', name: 'Fatima Jinnah (F-9) Park gate shade', lat: 33.6935, lon: 73.021, verifiedDate: '2026-12-11', sample: true },
    ],
  },
  {
    city: 'Islamabad',
    name: 'F-6 / F-7 & Blue Area',
    lat: 33.7215,
    lon: 73.0561,
    heatWarning: {
      level: 'Moderate',
      headline: '33°',
      advisory: 'Mausam behtar hai — recycling bins ka istemal karein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'is-w1', kind: 'Water', name: 'Jinnah Super water dispenser', lat: 33.7222, lon: 73.0568, verifiedDate: '2026-12-11', sample: true },
      { id: 'is-s1', kind: 'Shade', name: 'F-7 green belt trees', lat: 33.7209, lon: 73.0553, verifiedDate: '2026-12-11', sample: true },
    ],
  },
  {
    city: 'Islamabad',
    name: 'G-9 / G-10 & I-8',
    lat: 33.6844,
    lon: 73.0479,
    heatWarning: {
      level: 'Moderate',
      headline: '34°',
      advisory: 'Markaz ke qareeb shade aur drinking water maujood hai.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'ig-w1', kind: 'Water', name: 'Karachi Company water point', lat: 33.6851, lon: 73.0486, verifiedDate: '2026-12-11', sample: true },
      { id: 'ig-s1', kind: 'Shade', name: 'G-9 Park shaded benches', lat: 33.6838, lon: 73.0471, verifiedDate: '2026-12-11', sample: true },
    ],
  },

  // ==================== RAWALPINDI ====================
  {
    city: 'Rawalpindi',
    name: 'Saddar & Satellite Town',
    lat: 33.6007,
    lon: 73.0679,
    heatWarning: {
      level: 'Moderate',
      headline: '35°',
      advisory: 'Commercial market ke qareeb subah cleanup karein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'rw-w1', kind: 'Water', name: 'Commercial Market sabeel', lat: 33.6014, lon: 73.0686, verifiedDate: '2026-12-09', sample: true },
      { id: 'rw-s1', kind: 'Shade', name: 'Nawaz Sharif Park shade', lat: 33.6, lon: 73.0671, verifiedDate: '2026-12-09', sample: true },
    ],
  },

  // ==================== SIALKOT ====================
  {
    city: 'Sialkot',
    name: 'Cantt, Paris Road & Saddar Bazar',
    lat: 32.4945,
    lon: 74.5229,
    heatWarning: {
      level: 'High',
      headline: '37°',
      advisory: 'Bazar aur industrial lanes mein subah safai behtar hai.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'sk-w1', kind: 'Water', name: 'Paris Road filtration cooler', lat: 32.4952, lon: 74.5236, verifiedDate: '2026-12-08', sample: true },
      { id: 'sk-s1', kind: 'Shade', name: 'Garrison Park shaded canopy', lat: 32.4938, lon: 74.5218, verifiedDate: '2026-12-08', sample: true },
    ],
  },

  // ==================== GUJRANWALA ====================
  {
    city: 'Gujranwala',
    name: 'Satellite Town & GT Road',
    lat: 32.1877,
    lon: 74.1945,
    points: [],
  },

  // ==================== PESHAWAR ====================
  {
    city: 'Peshawar',
    name: 'Hayatabad & University Town',
    lat: 34.008,
    lon: 71.482,
    heatWarning: {
      level: 'High',
      headline: '37°',
      advisory: 'Dhoop mein paani aur topi ka istemal karein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'ps-w1', kind: 'Water', name: 'Phase 3 Market cooler', lat: 34.0088, lon: 71.4829, verifiedDate: '2026-12-07', sample: true },
      { id: 'ps-s1', kind: 'Shade', name: 'Tatara Park shade', lat: 34.0072, lon: 71.4812, verifiedDate: '2026-12-07', sample: true },
    ],
  },

  // ==================== QUETTA ====================
  {
    city: 'Quetta',
    name: 'Jinnah Road & Satellite Town',
    lat: 30.1798,
    lon: 66.975,
    heatWarning: {
      level: 'Moderate',
      headline: '30°',
      advisory: 'Khushk mausam hai — safai ke waqt mask aur paani rakhein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'qt-w1', kind: 'Water', name: 'Jinnah Road drinking point', lat: 30.1805, lon: 66.9757, verifiedDate: '2026-12-06', sample: true },
      { id: 'qt-s1', kind: 'Shade', name: 'Liaquat Park trees', lat: 30.1791, lon: 66.9742, verifiedDate: '2026-12-06', sample: true },
    ],
  },

  // ==================== MULTAN ====================
  {
    city: 'Multan',
    name: 'Cantt & Gulgasht Colony',
    lat: 30.1978,
    lon: 71.4697,
    heatWarning: {
      level: 'Severe',
      headline: '42°',
      advisory: 'Multan mein shadeed garmi — sirf subah ya maghrib ke baad cleanup karein.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'mn-w1', kind: 'Water', name: 'Gulgasht water filtration', lat: 30.1985, lon: 71.4704, verifiedDate: '2026-12-05', sample: true },
      { id: 'mn-s1', kind: 'Shade', name: 'Shah Shams Park shade', lat: 30.1971, lon: 71.4689, verifiedDate: '2026-12-05', sample: true },
    ],
  },

  // ==================== FAISALABAD ====================
  {
    city: 'Faisalabad',
    name: 'D-Ground & Peoples Colony',
    lat: 31.418,
    lon: 73.112,
    heatWarning: {
      level: 'High',
      headline: '39°',
      advisory: 'Garmi se bachao ke liye waqfe waqfe se paani piyen.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'fs-w1', kind: 'Water', name: 'D-Ground community cooler', lat: 31.4188, lon: 73.1128, verifiedDate: '2026-12-05', sample: true },
      { id: 'fs-s1', kind: 'Shade', name: 'D-Ground park trees', lat: 31.4172, lon: 73.1112, verifiedDate: '2026-12-05', sample: true },
    ],
  },

  // ==================== HYDERABAD ====================
  {
    city: 'Hyderabad',
    name: 'Latifabad & Qasimabad',
    lat: 25.3792,
    lon: 68.3683,
    heatWarning: {
      level: 'Severe',
      headline: '41°',
      advisory: 'Tez dhoop hai — shaam ki thandi hawa mein safai behtar hai.',
      source: 'Sample forecast',
      updatedAt: 'Updated 10:00 am',
      sample: true,
    },
    points: [
      { id: 'hy-w1', kind: 'Water', name: 'Unit 7 community sabeel', lat: 25.38, lon: 68.369, verifiedDate: '2026-12-04', sample: true },
      { id: 'hy-s1', kind: 'Shade', name: 'Rani Bagh shaded seating', lat: 25.3784, lon: 68.3675, verifiedDate: '2026-12-04', sample: true },
    ],
  },

  // ==================== ADDITIONAL MAJOR CITIES ====================
  { city: 'Bahawalpur', name: 'Model Town & Farid Gate', lat: 29.3956, lon: 71.6836, points: [] },
  { city: 'Sargodha', name: 'University Road & Satellite Town', lat: 32.0836, lon: 72.6711, points: [] },
  { city: 'Sukkur', name: 'Barrage Road & Military Road', lat: 27.7052, lon: 68.8574, points: [] },
  { city: 'Abbottabad', name: 'Mandian & Supply Bazar', lat: 34.1688, lon: 73.2215, points: [] },
  { city: 'Mardan', name: 'Sheikh Maltoon & Bank Road', lat: 34.1986, lon: 72.0404, points: [] },
  { city: 'Gwadar', name: 'Marine Drive & New Town', lat: 25.1264, lon: 62.3225, points: [] },
  { city: 'Muzaffarabad', name: 'Upper Plate & Secretariat Road', lat: 34.37, lon: 73.4711, points: [] },
  { city: 'Gilgit', name: 'Jutial & River View Road', lat: 35.9208, lon: 74.3144, points: [] },
];

export function getAreasForCity(city: string): KarachiArea[] {
  if (!city || city === 'All Pakistan') return KARACHI_AREAS;
  return KARACHI_AREAS.filter((a) => a.city.toLowerCase() === city.toLowerCase());
}

export const EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    id: 'fire-pk',
    serviceType: 'Fire brigade',
    title: 'Fire brigade',
    number: '16',
    telUri: 'tel:16',
    secondaryNumber: '1122',
    secondaryTelUri: 'tel:1122',
    coverageArea: 'Pakistan Municipal Fire & Rescue 1122',
    officialSource: 'Rescue 1122 / Municipal Directory',
    verifiedDate: '2026-12-01',
    demoPreviewNote:
      'Opens your phone dialler directly. Confirm the number on your device before calling; logging a web ticket does not dispatch vehicles.',
  },
  {
    id: 'ambulance-pk',
    serviceType: 'Ambulance',
    title: 'Ambulance',
    number: '1122',
    telUri: 'tel:1122',
    secondaryNumber: '115',
    secondaryTelUri: 'tel:115',
    coverageArea: 'Rescue 1122 & Edhi (115) Emergency Response',
    officialSource: 'Rescue 1122 & Edhi Public Helplines',
    verifiedDate: '2026-12-01',
    demoPreviewNote:
      'Opens your phone dialler directly. Confirm the number on your device before calling; logging a web ticket does not dispatch vehicles.',
  },
];

export function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}
