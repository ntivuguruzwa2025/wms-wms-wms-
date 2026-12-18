import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { offlineSyncService } from './offlineSync';
import { validateUploadFile } from '../utils/fileValidation';

export interface ParsedDocumentResult {
  fileName: string;
  fileType: string;
  recordCount: number;
  records: any[];
}

export const documentService = {
  async parseAndIngest(file: File): Promise<ParsedDocumentResult> {
    const verdict = validateUploadFile(file);
    if (verdict !== 'OK') throw new Error(verdict);
    const fileName = file.name;
    const fileExt = fileName.split('.').pop()?.toLowerCase() || 'txt';
    let recordCount = 0;
    let records: any[] = [];

    if (fileExt === 'csv') {
      const text = await file.text();
      const parsed = Papa.parse(text, { header: true });
      records = parsed.data || [];
      recordCount = records.length;
    } else if (fileExt === 'xlsx' || fileExt === 'xls') {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      records = XLSX.utils.sheet_to_json(worksheet) || [];
      recordCount = records.length;
    } else if (fileExt === 'pdf') {
      recordCount = Math.max(5, Math.floor(file.size / 1024) + 1);
      records = [{ fileName, fileSize: file.size, type: 'pdf' }];
    }

    // Ingest into offline sync queue / IndexedDB
    offlineSyncService.addToQueue('CREATE_WORKER', {
      fileName,
      fileType: fileExt,
      recordCount,
      records,
      ingestedAt: new Date().toISOString()
    });

    return {
      fileName,
      fileType: fileExt,
      recordCount,
      records
    };
  }
};
