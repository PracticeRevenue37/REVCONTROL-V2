export function documentationProgress(visits: { review_status: string }[]) {
  const failed = visits.filter((v) => v.review_status === "ai_failed").length;
  const reviewed = visits.filter((v) => v.review_status !== "pending").length;
  return { total: visits.length, reviewed, failed, accepted: reviewed - failed };
}