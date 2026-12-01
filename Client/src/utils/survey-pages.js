export function surveyPages(questions = []) {
  const pages = [];
  questions.forEach((question, index) => {
    if (!pages.length || question.pageBreakBefore === true) {
      pages.push({ title: question.sectionTitle || `Section ${pages.length + 1}`, questions: [] });
    }
    pages[pages.length - 1].questions.push({ question, index });
  });
  return pages;
}
