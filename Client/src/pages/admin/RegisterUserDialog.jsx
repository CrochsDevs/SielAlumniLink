import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, LoaderCircle, Mail, UserPlus, X } from 'lucide-react';
import api from '../../utils/axios';
import { AdminButton } from '../../components/admin/AdminUI';

const initial = { first_name: '', middle_name: '', last_name: '', extension_name: '', email: '',
  graduation_academic_year: '', address: '', birthday: '', contact_no: '', student_number: '', alumni_id: '', sex: '', source_user_type: 'alumni', program: '', year_level: '', section: '', status: 'Graduated' };

export default function RegisterUserDialog({ initialRole = 'alumni', onClose, onRegistered }) {
  const dialog = useRef(null);
  const pending = useRef(false);
  const [form, setForm] = useState(() => ({ ...initial, source_user_type: initialRole,
    status: initialRole === 'student' ? 'Enrolled' : 'Graduated' }));
  const alumni = form.source_user_type === 'alumni';
  const fields = [
    [alumni ? 'alumni_id' : 'student_number', alumni ? 'ID number' : 'Student ID', false, 100],
    ['last_name', 'Last Name', true, 255], ['first_name', 'First Name', true, 255],
    ['middle_name', 'Middle Name', false, 255], ['extension_name', 'Extension Name', false, 255],
    ...(alumni ? [['sex', 'Sex', false, 50],
      ['graduation_academic_year', 'Graduation academic year', false, 9]] : []),
    ['program', 'Program/Course', false, 255],
    ...(!alumni ? [['year_level', 'Year Level', false, 255], ['section', 'Section', false, 255],
      ['status', 'Academic Status', false, 255]] : []),
    ['email', 'Email', true, 254], ['contact_no', 'Contact Number', false, 20],
    ['address', 'Address', true, 1000], ['birthday', 'Birthday', true, 10],
  ];
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => { element.close(); document.body.style.overflow = previousOverflow; };
  }, []);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const submit = async event => {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      const sendInvitation = event.nativeEvent.submitter?.value !== 'add-only';
      const details = Object.fromEntries(fields.map(([key]) => [key, form[key]]));
      const response = await api.post('/users/invitations', { ...details,
        source_user_type: form.source_user_type, status: alumni ? 'Graduated' : form.status, sendInvitation });
      setResult(response.data.data);
      setCooldown(sendInvitation ? 60 : 0);
      onRegistered();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to register the user. Please try again.');
    } finally { pending.current = false; setSaving(false); }
  };
  const resend = async () => {
    if (pending.current || cooldown) return;
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      const response = await api.post(`/users/${result.authId}/invitation`);
      setResult(previous => ({ ...previous, ...response.data.data }));
      setCooldown(60);
      onRegistered();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to resend the invitation.');
      if (err.response?.status === 429) setCooldown(60);
    } finally { pending.current = false; setSaving(false); }
  };

  return (
    <dialog ref={dialog} className="admin-register-dialog" aria-labelledby="register-user-title"
      aria-describedby="register-user-description" onCancel={event => { event.preventDefault(); if (!pending.current) onClose(); }}>
      <div className="admin-register-heading">
        <span className="admin-register-icon"><UserPlus size={21} /></span>
        <div>
          <h2 id="register-user-title">Add user</h2>
          <p id="register-user-description">Create their account. Let them choose their password.</p>
        </div>
        <button type="button" className="admin-register-close" aria-label="Close registration" disabled={saving} onClick={onClose}><X size={20} /></button>
      </div>
      {result ? (
        <div className="admin-register-result">
          {result.invitationDelivery !== 'failed' ? <CheckCircle2 size={36} className="text-emerald-600" /> : <AlertCircle size={36} className="text-amber-600" />}
          <h3>{result.invitationDelivery === 'not_sent' ? 'User added. No invitation sent.' : result.invitationDelivery === 'accepted' ? 'User registered. Invitation sent.' : 'User registered. Email needs a retry.'}</h3>
          <p><strong>{result.name}</strong> now has an account for <strong>{result.email}</strong>.</p>
          <p>External ID: <strong>{result.externalId}</strong></p>
          {result.invitationError && <p role="alert" className="admin-register-error">{result.invitationError}</p>}
          <p>{result.invitationDelivery === 'not_sent'
            ? 'The account is saved without a password. You can send an invitation later from the user list so they can set their password.'
            : result.invitationDelivery === 'accepted'
            ? 'The email provider accepted the invitation. They can open the link within 24 hours and set their own password. Ask them to check their spam folder too.'
            : 'The email provider could not send the invitation. Their account is saved. Check the email configuration, then resend the invitation here or from the user list.'}</p>
          {error && <p role="alert" className="admin-register-error">{error}</p>}
          <div className="admin-register-footer">
            {result.invitationDelivery === 'failed' && <AdminButton variant="secondary" disabled={saving || cooldown > 0} onClick={resend}>
              {saving ? <LoaderCircle size={16} className="animate-spin" /> : <Mail size={16} />}
              {saving ? 'Sending...' : cooldown > 0 ? `Retry in ${cooldown}s` : 'Resend invitation'}
            </AdminButton>}
            <AdminButton onClick={onClose} disabled={saving}>Done</AdminButton>
          </div>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="admin-register-body">
            <div className="admin-register-note"><Mail size={18} /><p>Choose Add user only to save without sending an email, or Register &amp; send invitation so the user can verify their email and set a password.</p></div>
            <p className="admin-register-required">Fields marked * are required. External ID is assigned automatically.</p>
            <div className="admin-register-grid">
              <label className="admin-register-field admin-register-wide">Role *
                <select name="source_user_type" required value={form.source_user_type} disabled={saving} onChange={event => {
                  const role = event.target.value;
                  setForm(previous => ({ ...previous, source_user_type: role,
                    status: ['Graduated', 'Enrolled'].includes(previous.status) ? role === 'alumni' ? 'Graduated' : 'Enrolled' : previous.status }));
                }}><option value="alumni">Alumni</option><option value="student">Student</option></select>
              </label>
              {fields.map(([key, label, required, maxLength]) => (
                <label key={key} className={`admin-register-field ${['email', 'program', 'address'].includes(key) ? 'admin-register-wide' : ''}`}>
                  {label}{required ? ' *' : ''}
                  {key === 'sex' ? (
                    <select name={key} value={form[key]} required={required} disabled={saving}
                      onChange={event => setForm(previous => ({ ...previous, [key]: event.target.value }))}>
                      <option value="">Select sex</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                    </select>
                  ) : <input name={key} type={key === 'email' ? 'email' : key === 'contact_no' ? 'tel' : key === 'birthday' ? 'date' : 'text'}
                    placeholder={key === 'graduation_academic_year' ? '2023-2024' : undefined}
                    pattern={key === 'graduation_academic_year' ? '[0-9]{4}-[0-9]{4}' : undefined}
                    max={key === 'birthday' ? new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) : undefined}
                    value={form[key]} required={required} maxLength={maxLength} disabled={saving}
                    autoComplete="off" onChange={event => setForm(previous => ({ ...previous, [key]: event.target.value }))} />}
                </label>
              ))}
            </div>
            {error && <p role="alert" className="admin-register-error">{error}</p>}
          </div>
          <div className="admin-register-footer">
            <AdminButton variant="secondary" onClick={onClose} disabled={saving}>Cancel</AdminButton>
            <AdminButton type="submit" value="add-only" variant="secondary" disabled={saving}><UserPlus size={16} />Add user only</AdminButton>
            <AdminButton type="submit" disabled={saving}>
              {saving ? <LoaderCircle size={16} className="animate-spin" /> : <Mail size={16} />}
              {saving ? 'Registering & sending...' : 'Register & send invitation'}
            </AdminButton>
          </div>
        </form>
      )}
    </dialog>
  );
}
