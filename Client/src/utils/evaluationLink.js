export const evaluationIdFromSearch = search =>
  new URLSearchParams(search).get("evaluation")?.match(/^[a-f0-9]{24}$/i)?.[0] || null;

export const evaluationPath = eventId => `/student/certificate?evaluation=${encodeURIComponent(eventId)}`;
