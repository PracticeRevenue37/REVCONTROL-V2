// No checkout/import of pull-request code in the privileged PR-comment job.
function ciPassed(needs, promptRequired) {
  return ["checks", "database", "e2e", "changes"].every(k => needs[k]?.result === "success") &&
    (promptRequired ? needs["ai-regression"]?.result === "success" : needs["ai-regression"]?.result === "skipped");
}
module.exports = { ciPassed };