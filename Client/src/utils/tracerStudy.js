export const JOB_ALIGNMENT_OPTIONS = [
  { value: "directly_related", label: "Directly related" },
  { value: "partly_related", label: "Partly related" },
  { value: "unrelated", label: "Unrelated" },
  { value: "unsure", label: "Not sure" },
];
export const jobAlignmentLabel = (value) =>
  JOB_ALIGNMENT_OPTIONS.find((option) => option.value === value)?.label ||
  "Not reported";

export const TRACER_STATUS_DETAILS = {
  Employed: {
    company: "Company",
    position: "Job Title",
    salaryRange: "Salary Range",
    employmentDate: "Employment Start Date",
    location: "Company Address",
    industry: "Employment Sector",
    jobAlignment: "Program–Job Alignment",
    alignmentExplanation: "Main Duties and Program Relationship",
  },
  "Self-employed": {
    company: "Business / Freelance Name",
    position: "Business Type / Line of Work",
    salaryRange: "Monthly Income Range",
    employmentDate: "Business / Freelance Start Date",
    location: "Company / Business Address",
    industry: "Employment Sector",
    jobAlignment: "Program–Job Alignment",
    alignmentExplanation: "Main Duties and Program Relationship",
  },
  Studying: {
    company: "School / University",
    position: "Current Course / Degree",
    location: "School Location",
    studyStartMonth: "Study Start",
    expectedCompletionMonth: "Expected Study Completion",
  },
  Unemployed: { unemployedSince: "Unemployed Since", jobPreference: "Job or Industry Sought" },
};

export const normalizeTracerDetails = (response) => ({
  ...response,
  ...(!["Employed", "Self-employed"].includes(response.status)
    ? { jobAlignment: "", alignmentExplanation: "" }
    : {}),
  ...Object.fromEntries(
    ["company", "position", "salaryRange", "employmentDate", "location", "industry", "studyStartMonth", "expectedCompletionMonth", "unemployedSince", "jobPreference"]
      .filter((key) => !TRACER_STATUS_DETAILS[response.status]?.[key])
      .map((key) => [key, ""]),
  ),
});

export const formatTracerStartMonth = (value) => {
  if (!value) return "";
  const match = String(value).match(/^(\d{4})-(\d{2})(?:$|-|T)/);
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) return "";
  return new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, 1),
  ).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};
