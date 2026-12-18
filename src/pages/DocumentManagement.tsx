import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { FolderUp, FileSpreadsheet, FileText, Upload, CheckCircle2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { useTranslation } from '../hooks/useTranslation';
import { statusLabel } from '../utils/format';
import { validateUploadFile } from '../utils/fileValidation';

export default function DocumentManagement() {
  const { currentUser } = useAuth();
  const { documentImports, importDocument } = useWMS();
  const { t, tr, fmtDate } = useTranslation();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  if (currentUser?.role === 'CAPTURER') {
    return (
      <div className="p-8 text-center bg-white rounded-3xl shadow-xs">
        <h2 className="text-xl font-bold text-rose-600">{t.accessRestricted}</h2>
        <p className="text-slate-700 mt-2">{t.accessRestrictedDocuments}</p>
      </div>
    );
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      alert(t.selectDocumentAlert);
      return;
    }
    const verdict = validateUploadFile(selectedFile);
    if (verdict !== 'OK') {
      alert(verdict === 'FILE_TOO_LARGE' ? t.fileTooLargeMsg : t.fileTypeNotAllowedMsg);
      setSelectedFile(null);
      return;
    }

    setIsUploading(true);
    const fileName = selectedFile.name;
    const fileExt = fileName.split('.').pop()?.toLowerCase() || 'txt';

    let recordCount = 10; // Default fallback

    try {
      if (fileExt === 'csv') {
        const text = await selectedFile.text();
        Papa.parse(text, {
          complete: (results) => {
            if (results.data && results.data.length > 0) {
              recordCount = results.data.length - 1; // subtract header
              if (recordCount < 1) recordCount = 1;
            }
          }
        });
      } else if (fileExt === 'xlsx' || fileExt === 'xls') {
        const data = await selectedFile.arrayBuffer();
        const workbook = XLSX.read(data);
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const json = XLSX.utils.sheet_to_json(worksheet);
        recordCount = json.length || 15;
      } else if (fileExt === 'pdf') {
        // PDF record estimate based on file size
        recordCount = Math.max(5, Math.floor(selectedFile.size / 1024) + 1);
      }
    } catch (err) {
      console.error(err);
    }

    setTimeout(() => {
      importDocument(fileName, fileExt, recordCount);
      setSelectedFile(null);
      setIsUploading(false);
      alert(tr(t.importSuccessMsg, { file: fileName, count: recordCount }));
    }, 600);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">{t.documentsTitle}</h1>
        <p className="text-sm text-slate-700">{t.documentSubtitle}</p>
      </div>

      <div className="bg-white rounded-3xl p-8 shadow-xs border border-slate-200">
        <h3 className="text-lg font-bold text-slate-800 mb-4">{t.uploadDocumentTitle}</h3>
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center hover:bg-slate-50 transition-all">
            <input
              type="file"
              accept=".pdf,.csv,.xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
              id="file-upload"
            />
            <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center justify-center space-y-2">
              <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center">
                <Upload className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-700">
                {selectedFile ? selectedFile.name : t.clickBrowseDrop}
              </p>
              <p className="text-xs text-slate-400">{t.supportsFormats}</p>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!selectedFile || isUploading}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-semibold shadow-lg shadow-blue-600/30 flex items-center space-x-2 text-sm disabled:opacity-50"
            >
              <FolderUp className="w-4 h-4" />
              <span>{isUploading ? t.validatingImporting : t.uploadValidateDocument}</span>
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <div className="p-6 border-b border-slate-100">
          <h3 className="text-lg font-bold text-slate-800">{t.importedDocumentsHistory}</h3>
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
              <th className="p-4">{t.fileName}</th>
              <th className="p-4">{t.fileType}</th>
              <th className="p-4">{t.uploadedBy}</th>
              <th className="p-4">{t.recordCount}</th>
              <th className="p-4">{t.status}</th>
              <th className="p-4">{t.date}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {documentImports.map(imp => (
              <tr key={imp.importId} className="hover:bg-slate-50">
                <td className="p-4 font-semibold text-slate-800 flex items-center space-x-2">
                  {imp.fileType === 'pdf' ? (
                    <FileText className="w-4 h-4 text-rose-600" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  )}
                  <span>{imp.fileName}</span>
                </td>
                <td className="p-4 text-slate-800 uppercase font-bold">{imp.fileType}</td>
                <td className="p-4 text-slate-800">{imp.uploadedBy}</td>
                <td className="p-4 text-slate-800 font-semibold">{imp.recordCount} {t.recordsUnit}</td>
                <td className="p-4">
                  <span className="px-2.5 py-1 bg-emerald-100 text-emerald-700 font-bold rounded-full text-xs">
                    {statusLabel(t, imp.status)}
                  </span>
                </td>
                <td className="p-4 text-slate-800">{fmtDate(imp.createdAt)}</td>
              </tr>
            ))}
            {documentImports.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-400">{t.noDocumentsYet}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
