import { supabase } from '../lib/supabase';
import { formatBorrowerNoteMessage } from '../lib/vestaConditions';
import type { VestaLoanPayload } from '../types';

const FUNCTIONS_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;

/** Signed, short-lived session for loan-number sign-in; the server binds it to one loan. */
const BORROWER_SESSION_TOKEN_KEY = 'borrowerSessionToken';

export function clearBorrowerSessionToken() {
  try {
    sessionStorage.removeItem(BORROWER_SESSION_TOKEN_KEY);
  } catch {
    // sessionStorage unavailable
  }
}

function getBorrowerSessionToken(): string | null {
  try {
    return sessionStorage.getItem(BORROWER_SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${session?.access_token || import.meta.env.VITE_SUPABASE_ANON_KEY}`,
    'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
  };
  const borrowerSession = getBorrowerSessionToken();
  if (borrowerSession) headers['X-Borrower-Session'] = borrowerSession;
  return headers;
}

export interface BorrowerLoginResult {
  success: boolean;
  loan: any | null;
  error: string | null;
  originatorEmail: string | null;
  zipMismatch: boolean;
}

/** Load full Vesta loan by GUID (for portal display after email login). */
export async function fetchVestaLoanById(
  vestaLoanId: string
): Promise<Record<string, unknown> | null> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${FUNCTIONS_BASE}/vesta-integration`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'getLoan', vestaLoanId }),
    });
    const data = await response.json();
    if (!response.ok || !data.loan) return null;
    return data.loan;
  } catch {
    return null;
  }
}

export async function borrowerLogin(
  loanNumber: string,
  zipCode?: string,
  phoneLast4?: string
): Promise<BorrowerLoginResult> {
  try {
    const headers = await getAuthHeaders();
    const body: Record<string, string> = { action: 'borrowerLogin', loanNumber };
    if (zipCode) body.zipCode = zipCode;
    if (phoneLast4) body.phoneLast4 = phoneLast4;

    const response = await fetch(`${FUNCTIONS_BASE}/vesta-integration`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        loan: null,
        error: data.message || 'Unable to verify loan information.',
        originatorEmail: data.originatorEmail || null,
        zipMismatch: data.zipMismatch || false,
      };
    }

    if (data.sessionToken) {
      try {
        sessionStorage.setItem(BORROWER_SESSION_TOKEN_KEY, data.sessionToken);
      } catch {
        // sessionStorage unavailable
      }
    }

    return {
      success: true,
      loan: data.loan,
      error: null,
      originatorEmail: null,
      zipMismatch: false,
    };
  } catch (err: any) {
    return {
      success: false,
      loan: null,
      error: err.message || 'Network error connecting to Vesta',
      originatorEmail: null,
      zipMismatch: false,
    };
  }
}

export async function createLoanInVesta(payload: VestaLoanPayload): Promise<{ vestaLoanId: string | null; error: string | null }> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${FUNCTIONS_BASE}/vesta-integration`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'createLoan',
        payload,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return { vestaLoanId: null, error: errorData.message || `Failed to create loan in Vesta (${response.status})` };
    }

    const data = await response.json();
    return { vestaLoanId: data.vestaLoanId || null, error: null };
  } catch (err: any) {
    return { vestaLoanId: null, error: err.message || 'Network error connecting to Vesta' };
  }
}

export async function updateLoanInVesta(vestaLoanId: string, payload: Partial<VestaLoanPayload>): Promise<{ success: boolean; error: string | null }> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${FUNCTIONS_BASE}/vesta-integration`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'updateLoan',
        vestaLoanId,
        payload,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return { success: false, error: errorData.message || `Failed to update loan in Vesta (${response.status})` };
    }

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error connecting to Vesta' };
  }
}

export async function fetchLoanConditions(
  loanId: string,
  statuses?: string[],
  categories: string[] = ['Borrower']
): Promise<{ conditions: any[] | null; error: string | null }> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${FUNCTIONS_BASE}/vesta-integration`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'fetchConditions',
        loanId,
        statuses,
        categories,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return { conditions: null, error: errorData.message || `Failed to fetch conditions (${response.status})` };
    }

    const data = await response.json();
    return { conditions: data.conditions || [], error: null };
  } catch (err: any) {
    return { conditions: null, error: err.message || 'Network error fetching conditions' };
  }
}

export async function sendConditionQuestion(payload: {
  borrowerName: string;
  borrowerEmail: string;
  loanOfficerName: string;
  loanOfficerEmail: string;
  loanNumber: string;
  propertyAddress: string;
  conditionName: string;
  conditionInstructions: string;
  conditionTiming: string;
  conditionStatus: string;
  question: string;
}): Promise<{ success: boolean; error: string | null }> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${FUNCTIONS_BASE}/send-condition-question`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return { success: false, error: errorData.message || 'Failed to send question' };
    }

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error sending question' };
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function enqueueVestaCreateJob(
  loanId: string,
  payload: Record<string, unknown>,
  mappingVersion: string
): Promise<{ ok: boolean; duplicate?: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('vesta_sync_jobs').insert({
      loan_id: loanId,
      operation: 'create_loan',
      idempotency_key: `create_loan:${loanId}`,
      payload_json: payload,
      mapping_version: mappingVersion,
      status: 'pending',
    });

    if (error) {
      if (error.code === '23505') {
        return { ok: true, duplicate: true };
      }
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to enqueue Vesta sync' };
  }
}

export interface LoanVestaSyncState {
  vesta_loan_id: string | null;
  vesta_loan_number: string | null;
  vesta_sync_status: string | null;
  temp_loan_number: string | null;
}

export async function fetchLoanVestaSyncState(
  loanId: string
): Promise<LoanVestaSyncState | null> {
  const { data, error } = await supabase
    .from('loans')
    .select('vesta_loan_id, vesta_loan_number, vesta_sync_status, temp_loan_number')
    .eq('id', loanId)
    .maybeSingle();

  if (error || !data) return null;
  return data as LoanVestaSyncState;
}

/** Poll until synced, failed, or timeout (ms). */
export async function pollLoanVestaSync(
  loanId: string,
  options: { timeoutMs?: number; intervalMs?: number } = {}
): Promise<LoanVestaSyncState | null> {
  const timeoutMs = options.timeoutMs ?? 60_000;
  const intervalMs = options.intervalMs ?? 2_000;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const state = await fetchLoanVestaSyncState(loanId);
    if (!state) return null;
    if (state.vesta_loan_id || state.vesta_sync_status === 'failed') {
      return state;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  return fetchLoanVestaSyncState(loanId);
}

export async function triggerVestaSyncForLoan(loanId: string): Promise<{
  success: boolean;
  vestaLoanId?: string | null;
  message?: string;
}> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${FUNCTIONS_BASE}/vesta-sync-worker`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ loanId }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { success: false, message: data.message || `Sync failed (${response.status})` };
    }
    const linked = Boolean(data.vestaLoanId);
    const workerOk = data.error !== true && (data.success !== false || linked || data.processed === 0);
    return {
      success: workerOk,
      vestaLoanId: data.vestaLoanId ?? null,
      message: data.message,
    };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Network error' };
  }
}

export interface UploadConditionDocumentOptions {
  documentTypeId?: string;
  documentRequiredTaskIds?: string[];
  objectiveConditionId?: string;
  objectiveTaskId?: string;
  conditionLabel?: string;
  note?: string;
  borrowerId?: string;
}

export async function createBorrowerLoanNote(
  loanId: string,
  note: string,
  options?: {
    objectiveConditionId?: string;
    objectiveTaskId?: string;
    documentId?: string;
    conditionLabel?: string;
  }
): Promise<{ success: boolean; error: string | null }> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${FUNCTIONS_BASE}/vesta-integration`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'createLoanNote',
        loanId,
        message: formatBorrowerNoteMessage(note, {
          conditionLabel: options?.conditionLabel,
        }),
        objectiveConditionId: options?.objectiveConditionId,
        objectiveTaskId: options?.objectiveTaskId,
        documentId: options?.documentId,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return {
        success: false,
        error: errorData.message || `Failed to add note (${response.status})`,
      };
    }

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error adding note' };
  }
}

export async function uploadDocumentToVesta(
  vestaLoanId: string,
  file: File,
  options: UploadConditionDocumentOptions = {}
): Promise<{ success: boolean; documentId: string | null; error: string | null }> {
  try {
    const headers = await getAuthHeaders();
    const base64Data = await fileToBase64(file);

    const response = await fetch(`${FUNCTIONS_BASE}/vesta-integration`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'uploadDocument',
        vestaLoanId,
        fileName: file.name,
        fileContentType: file.type || 'application/octet-stream',
        fileBase64: base64Data,
        documentTypeId: options.documentTypeId,
        documentRequiredTaskIds: options.documentRequiredTaskIds,
        objectiveConditionId: options.objectiveConditionId,
        objectiveTaskId: options.objectiveTaskId,
        conditionLabel: options.conditionLabel,
        note: options.note,
        borrowerId: options.borrowerId,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return { success: false, documentId: null, error: errorData.message || 'Failed to upload document to Vesta' };
    }

    const data = await response.json();
    return { success: true, documentId: data.documentId || null, error: null };
  } catch (err: any) {
    return { success: false, documentId: null, error: err.message || 'Network error uploading to Vesta' };
  }
}
