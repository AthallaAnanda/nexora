export type RouteId =
  | 'overview'
  | 'opportunities'
  | 'trends'
  | 'conversations'
  | 'ai-analyst'
  | 'catalog'
  | 'decisions'
  | 'monitors'
  | 'segments'
  | 'sources'
  | 'metrics'
  | 'settings';

export interface NavFocus {
  tab?: string;
  sku?: string;
  conversationId?: string;
  decisionId?: string;
  opportunityId?: string;
  trendId?: string;
}

export interface DecisionPrefill {
  title?: string;
  action?: string;
  opportunityId?: string;
  indicator?: string;
  sources?: string[];
}

export type PermissionState = 'Verified' | 'Restricted' | 'Revoked' | 'Expired';

export type PlatformId =
  | 'shopee'
  | 'tiktok_shop'
  | 'tokopedia'
  | 'tiktok'
  | 'instagram'
  | 'youtube'
  | 'x';

export type BillingPlanId = 'starter' | 'growth' | 'scale';

export interface WorkspaceSummary {
  id: string;
  name: string;
  timezone: string;
  planId: BillingPlanId;
  billingKind: 'pilot' | 'subscription';
  role: 'owner' | 'member';
  dataCoveragePct: number;
}

export interface DataSource {
  id: string;
  profileId: string;
  platform: PlatformId;
  name: string;
  accountRef: string;
  channelType: 'Marketplace' | 'Social Media' | 'CSV Import';
  owner: string;
  importMethod: 'Scheduled API' | 'CSV Upload' | 'Webhook Stream';
  columns: string[];
  commercialPermission: PermissionState;
  accessMatrix: {
    reviews: PermissionState;
    transactions: PermissionState;
    comments: PermissionState;
  };
  retentionDays: number;
  historyRange: string;
  usageUsed: number;
  usageLimit: number;
  lastSync: string;
  failedRows: number;
  statusNote: string;
}

export interface SocialReference {
  id: string;
  platform: 'tiktok' | 'instagram' | 'youtube' | 'x';
  kind: 'Account' | 'Hashtag' | 'Channel' | 'Search query';
  value: string;
  addedBy: string;
  addedAt: string;
  active: boolean;
}

export interface CsvImportRecord {
  id: string;
  kind: 'Sales CSV' | 'Social CSV';
  storeOrPlatform: string;
  fileName: string;
  uploadedAt: string;
  rowsTotal: number;
  failedRows: number;
  status: 'Confirmed' | 'Awaiting validation' | 'Needs SKU mapping';
}

export interface BillingPlanLimits {
  brands: number;
  products: number;
  stores: number;
  monitoring_terms: number;
  social_accounts: number;
  competitors: number;
  competitor_products: number;
  members: number;
  analysis_runs: number;
}

export interface BillingPlan {
  id: BillingPlanId;
  name: string;
  description: string;
  monthlyPriceIdr: number;
  limits: BillingPlanLimits;
}

export interface BillingInvoice {
  id: string;
  code: string;
  planId: BillingPlanId;
  period: string;
  amountIdr: number;
  status: 'paid' | 'open' | 'expired';
  provider: 'DOKU';
  createdAt: string;
  paidAt?: string;
}

export interface WorkspaceMember {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'member';
  taskOnly: boolean;
  exportAllowed: boolean;
  storeGrants: string[];
  active: boolean;
}

export interface WorkspaceInvitation {
  id: string;
  email: string;
  role: 'owner' | 'member';
  taskOnly: boolean;
  sentAt: string;
}

export interface StoreRecord {
  id: string;
  name: string;
  platform: 'shopee' | 'tiktok_shop' | 'tokopedia';
  storeHandle: string;
  listingsCount: number;
  active: boolean;
  createdAt: string;
}

export interface BrandRecord {
  id: string;
  name: string;
  category: string;
  productsCount: number;
}

export interface CompetitorProduct {
  id: string;
  name: string;
  platform: 'shopee' | 'tiktok_shop' | 'tokopedia';
  priceIdr: number;
  comparedToProduct?: string;
}

export interface CompetitorRecord {
  id: string;
  name: string;
  category: string;
  products: CompetitorProduct[];
}

export interface MonitorCheckLog {
  id: string;
  checkedAt: string;
  status: 'Completed' | 'Alert triggered' | 'Cancelled';
  matchesFound: number;
  summary: string;
}

export interface MonitorRecord {
  id: string;
  name: string;
  term: string;
  platforms: ('tiktok' | 'instagram' | 'youtube' | 'x' | 'shopee' | 'tiktok_shop' | 'tokopedia')[];
  competitorTargets: string[];
  cadence: 'Every 6h' | 'Daily' | 'Weekly';
  state: 'Active' | 'Paused';
  emailEnabled: boolean;
  lastCheck: string;
  checks: MonitorCheckLog[];
}

export interface NotificationItem {
  id: string;
  feed: 'monitor' | 'reminder' | 'sales';
  kind: 'monitor_notification' | 'decision_review' | 'sales_task' | 'renewal' | 'analysis_quota';
  title: string;
  detail: string;
  time: string;
  route: RouteId;
  read: boolean;
}

export interface AnalysisRun {
  id: string;
  periodLabel: string;
  status: 'Completed' | 'Running' | 'Failed';
  startedAt: string;
  evidenceCount: number;
  sourcesCount: number;
}

export interface StoreComparisonRow {
  storeId: string;
  storeName: string;
  platform: 'shopee' | 'tiktok_shop' | 'tokopedia';
  orders: number;
  demandSharePct: number;
  returnRatePct: number;
  repeatRatePct: number | null;
  medianReplyMin: number;
}

export interface SavedInsight {
  id: string;
  title: string;
  summary: string;
  metric: string;
  createdBy: string;
  createdAt: string;
  runId: string;
}

export interface ConversationNote {
  id: string;
  author: string;
  text: string;
  mentions: string[];
  createdAt: string;
}

export interface LiveMentionItem {
  id: string;
  platform: PlatformId;
  contentType: 'Tweet' | 'Video' | 'Reel' | 'Post' | 'Review' | 'Comment';
  sourceKind: 'Organic' | 'Brand Account' | 'Paid Ad' | 'Creator' | 'Verified Buyer';
  campaignName?: string;
  authorHandle: string;
  authorName: string;
  followersLabel?: string;
  publishedAgo: string;
  text: string;
  matchedUnit: string;
  linkedSku?: string;
  signalTag: 'Active Demand' | 'Concentrated' | 'Competitor Mention' | 'Product Issue' | 'Verified Review';
  sourceUrl: string;
  video?: {
    duration: string;
    orientation: 'vertical' | 'landscape';
    accentFrom: string;
    accentTo: string;
    transcriptExcerpt: string;
    keyMoments: { time: string; text: string }[];
    topComments: { author: string; text: string; likes: number }[];
  };
  metrics: {
    likes?: number;
    comments?: number;
    shares?: number;
    views?: number;
    engagementRatePct?: number;
    rating?: number;
    helpfulVotes?: number;
  };
}

export interface CommerceSkuMonitor {
  id: string;
  productName: string;
  variant: string;
  sku: string;
  category: string;
  unitsSold: number;
  unitsDeltaPct: number;
  avgRating: number;
  ratingDelta: number;
  totalReviews: number;
  newComments24h: number;
  flaggedIssues: number;
  returnRatePct: number;
  status: 'Demand spike' | 'Healthy' | 'Rating dip';
  activeCampaigns: string[];
  ratingBreakdown: { stars: 5 | 4 | 3 | 2 | 1; pct: number }[];
  ratingDrivers?: {
    aspect: string;
    impactStars: number;
    mentions: number;
    sentimentPct: number;
  }[];
  returnDrivers?: {
    reason: string;
    sharePct: number;
    returnsCount: number;
  }[];
  storeBreakdown: {
    storeName: string;
    platform: 'shopee' | 'tiktok_shop' | 'tokopedia';
    unitsSold: number;
    avgRating: number;
    comments: number;
  }[];
  recentReviews: {
    id: string;
    storeName: string;
    author: string;
    rating: number;
    time: string;
    text: string;
  }[];
}

export type WatchlistUnitType =
  | 'Brand account'
  | 'Campaign / Ad'
  | 'Keyword'
  | 'Hashtag'
  | 'Competitor'
  | 'Store / SKU';

export interface WatchlistUnit {
  id: string;
  type: WatchlistUnitType;
  label: string;
  queryOrRef: string;
  platforms: PlatformId[];
  signals24h: number;
  emailEnabled: boolean;
  state: 'Active' | 'Paused';
  lastTriggered: string;
  recentTriggers: { id: string; time: string; matches: number; summary: string }[];
}

export type MappingStatus = 'Confirmed' | 'Ambiguous' | 'Unmapped' | 'Bundle Excluded';

export interface StoreListingAlias {
  id: string;
  storeName: string;
  platform: 'shopee' | 'tiktok_shop' | 'tokopedia';
  listingId: string;
  listingTitle: string;
  priceIdr: number;
  mappingStatus: MappingStatus;
}

export interface CatalogItem {
  id: string;
  parentProduct: string;
  variant: string;
  category: string;
  store: string;
  listingId: string;
  sku: string;
  attributes: string;
  mappingStatus: MappingStatus;
  listingActive: boolean;
  storeListings?: StoreListingAlias[];
  lastCorrection?: {
    by: string;
    date: string;
    note: string;
  };
}

export interface TrendRecord {
  id: string;
  topic: string;
  category: string;
  source: string;
  region: string;
  periodA: string;
  periodB: string;
  uniqueA: number;
  denomA: number;
  uniqueB: number;
  denomB: number;
  threadCount: number | null;
  topThreadCount: number | null;
  topThreadDenom: number | null;
  status: 'Verified Lift' | 'Single-Thread Concentrated' | 'Volume Up · Share Down' | 'Insufficient Data' | 'New Signal';
  note: string;
}

export type OpportunityStage = 'New' | 'Reviewed' | 'Monitored' | 'Rejected' | 'Testing' | 'Evaluated';
export type EvaluationOutcome = 'Continue' | 'Modify' | 'Stop';

export interface Opportunity {
  id: string;
  listType: 'ready' | 'monitor';
  title: string;
  need: string;
  segment: string;
  category: string;
  skuMatch: 'Confirmed SKU' | 'No Matching SKU' | 'Ambiguous SKU';
  linkedProduct: string;
  proEvidenceCount: number;
  conEvidenceCount: number;
  independentSources: number;
  effort: 'Low' | 'Medium' | 'High';
  priorityRank: number;
  scope: string;
  analysisVersion: string;
  rationale: string;
  recommendedAction: string;
  stage: OpportunityStage;
  owner?: string;
  reviewDate?: string;
  rejectionReason?: string;
  evaluationOutcome?: EvaluationOutcome;
  freshnessDate: string;
  demandSharePct: number;
  aspectSatisfactionPct: number | null; // null => Insufficient Data
  benchmarkSatisfactionPct: number | null;
}

export type IntentType =
  | 'Active Demand'
  | 'Service / Order Issue'
  | 'Usage Context'
  | 'Incentivized / Excluded';

export type ConversationStatus =
  | 'New'
  | 'Assigned'
  | 'Replied'
  | 'Resolved'
  | 'Not Relevant'
  | 'Escalated to Support';

export interface ConversationItem {
  id: string;
  evidenceId: string;
  source: string;
  threadId: string;
  timestamp: string;
  ageHours: number;
  quote: string;
  permissioned: boolean;
  intent: IntentType;
  rationale: string;
  candidateSku: string;
  assignee: string | null;
  status: ConversationStatus;
  responseOrigin?: 'Platform Synced' | 'Manual Admin Log';
  responseMinutes?: number;
  correctionLog?: string;
}

export interface DecisionEvaluationEntry {
  id: string;
  outcome: EvaluationOutcome;
  date: string;
  reviewer: string;
  note: string;
}

export interface DecisionRecord {
  id: string;
  opportunityId: string;
  title: string;
  action: string;
  owner: string;
  ownerInitials: string;
  plannedDate: string;
  effectiveDate: string;
  reviewDate: string;
  indicator: string;
  baselineLabel: string;
  baselineNum: number;
  baselineDenom: number;
  currentNum: number;
  currentDenom: number;
  sources: string[];
  scopeChanged: boolean;
  scopeWarning?: string;
  status: 'Active Test' | 'Awaiting Review' | 'Evaluated' | 'Paused';
  outcome?: EvaluationOutcome;
  evaluations?: DecisionEvaluationEntry[];
  progressPct: number;
  accentColor: string;
  startOffsetPct: number;
  widthPct: number;
}

export interface AudienceSegment {
  id: string;
  name: string;
  statedNeed: string;
  usageContext: string;
  uniqueEvidenceCount: number;
  sharedEvidenceIds: string[];
  topCategory: string;
  repeatPurchaseAvailable: boolean;
  repeatRatePct: number | null;
  identityBasis: string;
}

export interface AttentionInsight {
  id: string;
  tag: 'Concentration' | 'Ready to Test' | 'Scope Alert' | 'Mapping Queue' | 'Response SLA';
  tagTone: 'warning' | 'success' | 'danger' | 'violet' | 'neutral';
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetRoute: RouteId;
}

export interface ActionQueueItem {
  id: string;
  title: string;
  context: string;
  contextColor: string;
  dueLabel: string;
  done: boolean;
  targetRoute: RouteId;
}

export interface AnalystBriefing {
  id: string;
  prompt: string;
  timestamp: string;
  scope: string;
  observations: { text: string; metric: string; evidenceRef: string }[];
  hypotheses: string[];
  proposedTests: { action: string; ownerRole: string; metric: string }[];
  withheldNote?: string;
}
