// SRP's two parts of a person's record (cluster-notebook's SrpRecordSection), as SRP's own pages name them (#613).
export type SrpRecordSection = 'BOOKS_AND_COURSES' | 'ACTIVITY_HISTORY';
export const SECTION_NAMES: Record<SrpRecordSection, string> = { BOOKS_AND_COURSES: 'Books and Courses', ACTIVITY_HISTORY: 'Activity history' };
export const sectionName = (s: SrpRecordSection): string => SECTION_NAMES[s] ?? s;
