export type Role = 'LEARNER' | 'ORGANIZATION' | 'INTERPRETER';

export interface Profile {
  id: string;
  userId: string;
  role: Role;
  fullName: string;
  email: string;
  orgName: string;
  orgType: string;
  city: string;
  country: string;
  preferredSignLanguage: string;
  listingId: string;
}

export interface Question {
  id: string;
  question: string;
  options: string[];
  correctIndex?: number;
}

export interface Lesson {
  id: string;
  title: string;
  durationMin: number;
  videoUrl: string;
  videoPath?: string;
  transcript: string;
  keySigns: string[];
}

export interface Module {
  id: string;
  title: string;
  lessons: Lesson[];
  mcqs: Question[];
}

export interface CourseSummary {
  id: string;
  title: string;
  shortDesc: string;
  category: string;
  level: string;
  signLanguage: string;
  orgName: string;
  isCohort: boolean;
  maxCohortSize: number;
  cohortNumber: number;
  cohortStart: string;
  moduleCount: number;
  lessonCount: number;
  totalMinutes: number;
  enrolledCount: number;
  waitlistCount: number;
  certifiedCount: number;
  status: 'draft' | 'published';
  demo: boolean;
  library?: boolean;
  ratingAvg?: number;
  ratingCount?: number;
  createdAt: number;
}

export interface Catalogue {
  courses: CourseSummary[];
  total: number;
  page: number;
  pages: number;
  size: number;
  categories: { name: string; count: number }[];
  levels: string[];
}

export interface CommunityPost {
  id: string;
  name: string;
  role: string;
  topic: string;
  text: string;
  likes: number;
  liked: boolean;
  replyCount: number;
  mine: boolean;
  createdAt: number;
}

export interface CommunityReply {
  id: string;
  name: string;
  role: string;
  text: string;
  createdAt: number;
}

export interface Translation {
  language: string;
  source: string;
  english: string;
  gloss: string[];
}

export interface PublicCourse extends CourseSummary {
  detailedDesc: string;
  preCount: number;
  midCount: number;
  finalCount: number;
  modules: { id: string; title: string; mcqCount: number; lessons: { id: string; title: string; durationMin: number }[] }[];
}

export interface LearnerCourse extends CourseSummary {
  detailedDesc: string;
  preEval: Question[];
  midEval: Question[];
  finalEval: Question[];
  finalCount: number;
  modules: Module[];
}

export interface AuthorCourse {
  id?: string;
  title: string;
  shortDesc: string;
  detailedDesc: string;
  category: string;
  level: string;
  signLanguage: string;
  isCohort: boolean;
  maxCohortSize: number;
  waitlistTrigger: number;
  cohortStart: string;
  cohortNumber?: number;
  status?: 'draft' | 'published';
  preEval: Question[];
  midEval: Question[];
  finalEval: Question[];
  modules: Module[];
}

export interface ModuleScore {
  best: number;
  last: number;
  attempts: number;
}

export interface Enrollment {
  id: string;
  learnerId: string;
  learnerName: string;
  courseId: string;
  status: 'STARTED' | 'WAITLIST' | 'COMPLETED' | 'CERTIFIED' | 'WITHDRAWN';
  cohort: number;
  lessonsDone: string[];
  modules: Record<string, ModuleScore>;
  pre: { score: number; at: number } | null;
  mid: { score: number; at: number } | null;
  finalAttempts: { score: number; at: number }[];
  certificateId: string;
  progressPct: number;
  createdAt: number;
}

export interface Gates {
  unlocked: boolean[];
  done: boolean[];
  midReady: boolean;
  finalReady: boolean;
  passMark: number;
  nextFinalAt?: number;
}

export interface MyEnrollment {
  id: string;
  status: Enrollment['status'];
  cohort: number;
  progressPct: number;
  certificateId: string;
  doneModules: number;
  finalBest: number | null;
  course: CourseSummary;
}

export interface Interpreter {
  id: string;
  name: string;
  city: string;
  country: string;
  languages: string[];
  specialties: string[];
  hourlyRate: number;
  bio: string;
  yearsExperience: number;
  certifications: string[];
  availability: string[];
  remote: boolean;
  onsite: boolean;
  rating: number;
  ratingCount: number;
  completedJobs: number;
  responseRate: number | null;
  profileCompleteness: number;
  vettingScore: number;
  verified: boolean;
  demo: boolean;
}

export interface Booking {
  id: string;
  listingId: string;
  interpreterUserId: string;
  interpreterName: string;
  requesterId: string;
  requesterName: string;
  requesterRole: Role;
  date: string;
  startTime: string;
  hours: number;
  topic: string;
  mode: 'remote' | 'onsite';
  location: string;
  notes: string;
  rate: number;
  total: number;
  status: 'pending' | 'accepted' | 'declined' | 'completed' | 'cancelled';
  stars: number;
  review: string;
  createdAt: number;
  side: 'interpreter' | 'requester';
}

export interface ModuleRow {
  id: string;
  title: string;
  reached: number;
  completed: number;
  completionRate: number;
  avgBest: number | null;
  avgFirst: number | null;
  avgAttempts: number | null;
  lessons: number;
  questions: number;
}

export interface Analytics {
  courseId: string;
  title: string;
  orgName: string;
  isCohort: boolean;
  cohortNumber: number;
  maxCohortSize: number;
  waitlistTrigger: number;
  enrolled: number;
  waitlist: number;
  withdrawn: number;
  certified: number;
  completedContent: number;
  completionRate: number;
  certificationRate: number;
  avgProgress: number | null;
  avgPre: number | null;
  avgMid: number | null;
  avgFinalBest: number | null;
  avgUplift: number | null;
  pairedLearners: number;
  firstAttemptPassRate: number | null;
  avgAttemptsToPass: number | null;
  preBuckets: number[];
  finalBuckets: number[];
  moduleMatrix: ModuleRow[];
  cohorts: { cohort: number; learners: number; certified: number }[];
  waitlistTriggered: boolean;
  passMark: number;
  totalMinutes: number;
  moduleCount: number;
  lessonCount: number;
  learners: {
    enrollmentId: string;
    name: string;
    status: string;
    cohort: number;
    progressPct: number;
    pre: number | null;
    mid: number | null;
    finalAttempts: number;
    finalBest: number | null;
    joinedAt: number;
  }[];
}

export interface Report {
  id: string;
  format: 'internal' | 'external';
  funder: string;
  period: string;
  orgName: string;
  generatedAt: number;
  narrative: string;
  aiUsed: boolean;
  analytics: Analytics;
}

export interface Certificate {
  id: string;
  learnerName: string;
  courseId: string;
  courseTitle: string;
  orgName: string;
  score: number;
  issuedAt: number;
}

export interface ChatMessage {
  userId: string;
  name: string;
  role: string;
  text: string;
  createdAt: number;
}
