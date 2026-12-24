export type IssueType =
  | 'Garbage pile'
  | 'Standing water'
  | 'Water leak'
  | 'Fire incident'
  | 'Ambulance request';

export type ReportStage = 'Open' | 'In progress' | 'Under review' | 'Resolved';

export interface StatusHistoryItem {
  stage: string;
  actorRole: string;
  note: string;
  at: number;
}

export interface ReportRecord {
  id: string;
  type: IssueType;
  title: string;
  description: string;
  city: string;
  area: string;
  place: string;
  lat: number;
  lon: number;
  stage: ReportStage;
  assignedTeam: string | null;
  reporter: string;
  reporterName?: string;
  reporterPhone?: string;
  owner: string | null;
  claimantName?: string;
  claimantPhone?: string;
  seen: string[];
  before: string;
  beforeHash: string;
  after: string;
  afterHash: string;
  afterUploadedBy: string | null;
  afterUploadedAt: number | null;
  reviewNote: string;
  reuseFlagged: boolean;
  reuseReason: string;
  fakeFlags?: number;
  fakeReasons?: string[];
  aiVerdict: string;
  aiReason: string;
  recyclingTip: string;
  history: StatusHistoryItem[];
  sample: boolean;
  created: number;
}

export interface ClientReport
  extends Omit<
    ReportRecord,
    'seen' | 'owner' | 'reporter' | 'beforeHash' | 'afterHash'
  > {
  confirmations: number;
  confirmed: boolean;
  mine: boolean;
  reportedByMe: boolean;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  service: 'Sanitation' | 'Water' | 'Emergency support';
  area: string;
  contact: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  created: number;
}

export interface KarachiArea {
  city: string;
  name: string;
  lat: number;
  lon: number;
  heatWarning?: {
    level: 'Moderate' | 'High' | 'Severe';
    headline: string;
    advisory: string;
    source: string;
    updatedAt: string;
    sample: boolean;
  };
  points: {
    id: string;
    kind: 'Water' | 'Shade';
    name: string;
    lat: number;
    lon: number;
    verifiedDate: string;
    sample: boolean;
  }[];
}

export interface EmergencyContact {
  id: string;
  serviceType: 'Fire brigade' | 'Ambulance';
  title: string;
  number: string;
  telUri: string;
  secondaryNumber?: string;
  secondaryTelUri?: string;
  coverageArea: string;
  officialSource: string;
  verifiedDate: string;
  demoPreviewNote: string;
}
