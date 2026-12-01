import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Download, FileSpreadsheet, Info, LoaderCircle, Upload, X } from 'lucide-react';
import { AdminButton } from '../../components/admin/AdminUI';
import api from '../../utils/axios';
import { workbookRows, downloadFile } from '../../utils/user-import';
import { createUserImportTemplate } from '../../utils/user-import-template';
import './ImportUsersDialog.css';

const excel = async () => (await import('exceljs')).default;

export default function ImportUsersDialog({ onClose, onImported, initialRole = 'alumni' }) {
  const dialog = useRef(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [results, setResults] = useState(null);
  const [progress, setProgress] = useState(0);
  const [filename, setFilename] = useState('');
  const [dragging, setDragging] = useState(false);
  const [accountType, setAccountType] = useState(initialRole);
  const fileInput = useRef(null);
  const body = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => { element.close(); document.body.style.overflow = overflow; };
  }, []);
  useEffect(() => {
    if (rows.length && body.current) body.current.scrollTop = 0;
  }, [rows, results]);

  const template = async () => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try {
      const Excel = await excel();
      const workbook = createUserImportTemplate(Excel);
      downloadFile(await workbook.xlsx.writeBuffer(), 'users-import-template.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    } catch { setError('Unable to download the template. Please try again.'); }
    finally { pending.current = false; setBusy(false); }
  };
  const selectFile = async file => {
    if (!file || pending.current) return;
    setRows([]); setResults(null); setError(''); setProgress(0); setFilename('');
    if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
      setError('Choose an .xlsx file up to 5 MB. Save older .xls files as .xlsx first.'); return;
    }
    pending.current = true; setBusy(true);
    try {
      const Excel = await excel();
      const workbook = new Excel.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const sheet = workbook.worksheets[0];
      if (!sheet) throw new Error('The workbook has no worksheets.');
      setRows(workbookRows(sheet, accountType));
      setFilename(file.name);
    } catch (err) { setError(err.message || 'Unable to read workbook.'); }
    finally { pending.current = false; setBusy(false); }
  };
  const runImport = async () => {
    if (pending.current || results) return;
    const valid = rows.filter(row => !row.error);
    if (!valid.length) return;
    pending.current = true; setBusy(true); setProgress(0); setError('');
    const outcome = rows.filter(row => row.error).map(row => ({ number: row.number, email: row.data.email, status: 'failed', reason: row.error }));
    try {
      for (let offset = 0; offset < valid.length; offset += 5) {
        const batch = valid.slice(offset, offset + 5);
        try {
          const response = await api.post('/users/import', { rows: batch.map(row => row.data) });
          outcome.push(...response.data.data.results.map(result => ({ ...result, number: batch[result.index].number })));
          setProgress(Math.min(offset + batch.length, valid.length));
        } catch (err) {
          // A lost response may follow a committed write. Never claim those rows failed.
          outcome.push(...batch.map(row => ({ number: row.number, email: row.data.email, status: 'unknown', reason: 'Result unconfirmed. Check the users list before retrying.' })));
          outcome.push(...valid.slice(offset + batch.length).map(row => ({ number: row.number, email: row.data.email, status: 'not_imported', reason: 'Import stopped before this row.' })));
          setError(err.response?.data?.message || 'Import interrupted. Some accounts may have been saved.');
          break;
        }
      }
      setResults(outcome.sort((a, b) => a.number - b.number));
      onImported();
    } finally { pending.current = false; setBusy(false); }
  };
  const ready = rows.filter(row => !row.error).length;
  return <dialog ref={dialog} className="admin-register-dialog users-import-dialog"
    aria-labelledby="import-users-title" aria-describedby="import-users-description"
    onCancel={event => { event.preventDefault(); if (!pending.current) onClose(); }}>
    <div className="admin-register-heading users-import-heading">
      <span className="users-import-icon"><FileSpreadsheet size={24} /></span>
      <div><h2 id="import-users-title">Import users</h2><p id="import-users-description">Bring your student and alumni records in from Excel.</p></div>
      <button type="button" className="admin-register-close" aria-label="Close import" disabled={busy} onClick={onClose}><X size={20} /></button>
    </div>
    <div ref={body} className={`admin-register-body users-import-body ${rows.length ? 'has-preview' : ''}`} aria-busy={busy}>
      {!results && <>
        <label className="users-import-account-type">Import as
          <select value={accountType} disabled={busy} onChange={event => {
            setAccountType(event.target.value); setRows([]); setFilename(''); setError('');
          }}><option value="alumni">Alumni</option><option value="student">Student</option></select>
          <span>Applies to all users in the template.</span>
        </label>
        {!rows.length && <div className="users-import-template">
          <span className="users-import-template-icon"><Download size={19} /></span>
          <div><h3>Start with the template</h3><p>Get the correct columns, then fill in your user records.</p></div>
          <AdminButton variant="secondary" disabled={busy} onClick={template}><Download size={15} /> Download template</AdminButton>
        </div>}
        <input ref={fileInput} type="file" accept=".xlsx" disabled={busy} className="users-import-file-input" aria-label="Choose Excel workbook" tabIndex={-1}
          onChange={event => { selectFile(event.target.files?.[0]); event.target.value = ''; }} />
        <button type="button" className={`users-import-dropzone ${dragging ? 'is-dragging' : ''} ${filename ? 'has-file' : ''}`}
          disabled={busy} onClick={() => fileInput.current?.click()}
          onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={event => { event.preventDefault(); setDragging(false); selectFile(event.dataTransfer.files?.[0]); }}>
          <span className="users-import-upload-icon">{busy ? <LoaderCircle size={25} className="animate-spin" /> : filename ? <CheckCircle2 size={25} /> : <Upload size={25} />}</span>
          <strong>{filename || 'Drop your Excel file here'}</strong>
          <span>{filename ? 'File ready for review. Click to choose a different workbook.' : <>or <span className="users-import-browse">browse files</span> on your device</>}</span>
          <small>.xlsx only <span aria-hidden="true">&middot;</span> Up to 5 MB <span aria-hidden="true">&middot;</span> 500 users per file</small>
        </button>
        <details className="users-import-requirements">
          <summary>Required columns &amp; formatting</summary>
          <div className="users-import-fields">{['First Name', 'Last Name', 'Email', 'Address', 'Birthday'].map(label => <span key={label}><Check size={12} />{label}</span>)}</div>
          <p>Use YYYY-MM-DD for birthdays. Keep ID numbers and contact numbers as Text to preserve leading zeros. Read from the first worksheet. Choose the account type above before uploading.</p>
        </details>
      </>}
      {error && <p role="alert" className="users-import-error"><Info size={17} /><span>{error}</span></p>}
      <div role="status" aria-live="polite" className="users-import-status">
        {busy && <span className="users-import-processing"><LoaderCircle size={15} className="animate-spin" />{progress ? `Importing users: ${progress} of ${ready} processed` : 'Processing workbook...'}</span>}
        {results && <h3>Import complete</h3>}
        {!results && rows.length > 0 && ready === 0 && <p className="users-import-error"><Info size={17} /><span>No users are ready to import. Check the errors below, correct your Excel file, then upload it again.</span></p>}
      </div>
      {!results && rows.some(row => row.error) && <ul className="users-import-row-errors" aria-label="Rows needing correction">
        {rows.filter(row => row.error).map(row => <li key={row.number}><strong>Row {row.number}:</strong> {row.error}</li>)}
      </ul>}
      <div className="users-import-note"><Info size={17} /><p>Existing emails are skipped. New accounts are saved without a password. Send a setup invitation from the users list when you're ready.</p></div>
    </div>
    <div className="admin-register-footer users-import-footer">
      <span className="users-import-footer-hint">{results ? '' : ready ? `${ready} users ready to add` : rows.length ? 'Fix the row errors, then upload the file again.' : 'Upload a workbook to get started.'}</span>
      <AdminButton variant="secondary" disabled={busy} onClick={onClose}>{results ? 'Done' : 'Cancel'}</AdminButton>
      {!results && <AdminButton disabled={busy || !ready} onClick={runImport}>{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />} {busy ? 'Processing...' : ready ? `Import ${ready} users` : 'Import users'}</AdminButton>}
    </div>
  </dialog>;
}
