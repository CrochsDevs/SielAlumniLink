import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import AdminSidebar from '../../layout/sidebar/admin/adminSidebar';
import AdminTopbar from '../../layout/topbar/alumni/adminTopbar';
import SendSurveyDialog from './SendSurveyDialog';

export default function SendSurveyPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const surveyId = params.get('surveyId') || '';
  const authId = params.get('authId') || '';
  const back = () => navigate(params.get('from') === 'users' ? '/admin/users' : '/admin/surveys');

  return <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
    <AdminSidebar user={user} mobileOpen={sidebarOpen} setMobileOpen={setSidebarOpen} />
    <div className="lg:pl-64">
      <AdminTopbar user={user} title="Send tracer study" onMenuClick={() => setSidebarOpen(true)} />
      <main className="workspace-page mx-auto send-survey-page">
        <button type="button" className="send-survey-back" onClick={back}><ArrowLeft size={17} />Back to {params.get('from') === 'users' ? 'users' : 'tracer studies'}</button>
        <header className="send-survey-page-heading"><h1>Send tracer study</h1><p>Choose alumni from your user directory. Each receives a personal link; no login required.</p></header>
        <SendSurveyDialog key={surveyId + ':' + authId} survey={surveyId ? { _id: surveyId } : undefined} initialAuthId={authId} onClose={back} />
      </main>
    </div>
  </div>;
}
