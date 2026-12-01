import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Pencil, X } from 'lucide-react';
import { AdminButton } from '../../components/admin/AdminUI';
import api from '../../utils/axios';

export default function EditUserDialog({ member, onClose, onSaved }) {
  const dialog = useRef(null);
  const pending = useRef(false);
  const alumni = member.role !== 'student';
  const structured = Boolean(member.firstName || member.lastName);
  const fields = [
    ...(structured ? [['lastName', 'Last name', true, 255], ['firstName', 'First name', true, 255],
      ['middleName', 'Middle name', false, 255], ['extensionName', 'Extension name', false, 255]]
      : [['name', 'Full name', true, 1024]]),
    [alumni ? 'alumniId' : 'studentId', alumni ? 'Alumni ID number' : 'Student ID', false, 100],
    ...(alumni ? [['sex', 'Sex', false, 50]] : []),
    ['email', 'Email address', true, 254], ['program', 'Program / Course', false, 255],
    ...(!alumni ? [['yearLevel', 'Year level', false, 255], ['section', 'Section', false, 255], ['academicStatus', 'Academic status', false, 255]] : []),
    ['contactNumber', 'Contact number', false, 60], ['address', 'Address', false, 1000], ['birthday', 'Birthday', false, 10],
  ];
  const [form, setForm] = useState(() => Object.fromEntries(fields.map(([key]) =>
    [key, (key === 'alumniId' ? member.alumniId || member.studentId : member[key]) || ''])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const element = dialog.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => { element.close(); document.body.style.overflow = previous; };
  }, []);
  const submit = async event => {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true; setSaving(true); setError('');
    try {
      const response = await api.put(`/users/${member._id}`, form);
      onSaved(response.data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save changes. Please try again.');
    } finally { pending.current = false; setSaving(false); }
  };
  return <dialog ref={dialog} className="admin-register-dialog" aria-labelledby="edit-user-title"
    onCancel={event => { event.preventDefault(); if (!pending.current) onClose(); }}>
    <div className="admin-register-heading">
      <span className="admin-register-icon"><Pencil size={21} /></span>
      <div><h2 id="edit-user-title">Edit {alumni ? 'alumni' : 'student'}</h2><p>{member.name}</p></div>
      <button type="button" className="admin-register-close" aria-label="Close edit user" disabled={saving} onClick={onClose}><X size={20} /></button>
    </div>
    <form onSubmit={submit}>
      <div className="admin-register-body">
        {alumni && <div className="admin-register-note"><p>Graduation academic year: <strong>{member.graduationAcademicYear || 'Unassigned'}</strong>{member.batch ? ` ? Batch ${member.batch}` : ''}. Automatically loaded from the saved graduation batch.</p></div>}
        <div className="admin-register-grid">
          {fields.map(([key, label, required, maxLength]) => <label key={key} className={`admin-register-field ${['email', 'address', 'program', 'name'].includes(key) ? 'admin-register-wide' : ''}`}>
            {label}{required ? ' *' : ''}
            <input placeholder={key === "graduationAcademicYear" ? "2023-2024" : undefined} pattern={key === "graduationAcademicYear" ? "[0-9]{4}-[0-9]{4}" : undefined} name={key} value={form[key]} required={required} maxLength={maxLength} disabled={saving}
              type={key === 'email' ? 'email' : key === 'birthday' ? 'date' : key === 'contactNumber' ? 'tel' : 'text'}
              max={key === 'birthday' ? new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) : undefined}
              onChange={event => setForm(previous => ({ ...previous, [key]: event.target.value }))} />
          </label>)}
        </div>
        {error && <p role="alert" className="admin-register-error">{error}</p>}
      </div>
      <div className="admin-register-footer">
        <AdminButton variant="secondary" onClick={onClose} disabled={saving}>Cancel</AdminButton>
        <AdminButton type="submit" disabled={saving}>{saving && <LoaderCircle size={16} className="animate-spin" />}{saving ? 'Saving...' : 'Save changes'}</AdminButton>
      </div>
    </form>
  </dialog>;
}
