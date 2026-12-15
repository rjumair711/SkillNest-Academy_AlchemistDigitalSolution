/** Public certificate verification — no sign-in required (GET /api/public/certificates/:id). */
import { api, ApiError } from './api';

export interface VerificationResult {
  id: string;
  studentName: string;
  courseTitle: string;
  instructorName: string;
  academy: string;
  issuedAt: string;
  grade: string;
  verifiedAt: string;
}

export const certificateService = {
  async verify(certificateId: string): Promise<VerificationResult | null> {
    try {
      return await api.public<VerificationResult>(`/certificates/${encodeURIComponent(certificateId.trim())}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
};
