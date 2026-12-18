export interface BillPreview {
  registered: number;
  billed: number;
  skipped: number;
  alreadyBilled: number;
  noFee: number;
  eligible: { id: string; studentId: string; name: string; program: string | null; batch: string | null; lines: { item: string; amount: number }[]; total: number }[];
}
