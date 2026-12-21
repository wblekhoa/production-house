export function hasValidSchedule(post) {
  if (!post.schedule) return false;
  return !Number.isNaN(Date.parse(post.schedule));
}

export function isQueueReady(post) {
  return post.approval === "approved" && hasValidSchedule(post);
}

export function queuedStateIssues(post) {
  if (post.publishStatus !== "queued") return [];
  const issues = [];
  if (post.approval !== "approved") {
    issues.push("publishStatus=queued requires approval=approved.");
  }
  if (!post.schedule) {
    issues.push("publishStatus=queued requires schedule.");
  } else if (!hasValidSchedule(post)) {
    issues.push("publishStatus=queued requires a parseable schedule.");
  }
  return issues;
}

export function reconcileQueuedState(post) {
  if (isQueueReady(post)) {
    if (!post.publishStatus || post.publishStatus === "draft") {
      post.publishStatus = "queued";
      return true;
    }
    return false;
  }
  if (post.publishStatus === "queued") {
    delete post.publishStatus;
    return true;
  }
  return false;
}
