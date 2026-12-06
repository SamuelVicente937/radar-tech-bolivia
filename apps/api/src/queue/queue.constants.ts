export const QUEUE = {
  PROCESS_RAW_JOB: 'process-raw-job',
} as const;

export interface ProcessRawJobPayload {
  rawJobId: string;
}
